// Code back to sentences. It reads two kinds of code: what Given generates, which comes back
// exactly, and ordinary TypeScript and Svelte, which comes back as a draft for a person to accept.
//
// Ordinary code says what one function does, not what should always happen. A "whenever" is only
// drafted when every function that makes the same change also does the same follow-up. When they
// differ, that is reported, and nothing is guessed. Code that fits no sentence is listed as such.

import { posix } from 'node:path'
import ts from 'typescript'
import { parse as parseSvelte } from 'svelte/compiler'
import { HEADS, answerFields, answerGuards, canonical, plural, singular, wholeAddress, type Column, type Effect, type Expr, type Field, type Limit, type Lit, type Meaning, type Order, type Pred, type Some, type Value } from './ir'
import { ReadError, read } from './read'
import { Sayer } from './say'

type Source = { path: string; text: string }
type Shape = { name: string; plural: string; fields: Field[]; codeNames: Map<string, string> }
type Env = Map<string, { e: Expr; shape: Shape }>
const SIGNS: Record<string, 'eq' | 'ne' | 'gt' | 'lt' | 'ge' | 'le'> = { '===': 'eq', '!==': 'ne', '>': 'gt', '<': 'lt', '>=': 'ge', '<=': 'le' }
type Scope = Map<string, { value?: Value; row?: Shape; by?: ts.Expression }>
type Op = { effect: Effect; line: number }
type Doing = { name: string; line: number; path: string; params: string[]; ops: Op[]; guards: Pred[]; unknown: { line: number; code: string }[] }

export type Lifted = { text: string; sentences: string[]; meanings: Meaning[]; unsure: string[]; unknown: string[] }

/** activeUsers -> "active users", userA -> "user A" */
const words = (id: string) => id.replace(/([a-z0-9])([A-Z])(?=$|[^a-zA-Z])/g, '$1 $2').replace(/([a-z0-9])([A-Z])(?=[a-z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`)
const unwrap = (e: ts.Expression): ts.Expression => (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) ? unwrap(e.expression) : e)
/** A whole number. Nothing in a sentence is kept in parts. */
const whole = (e: ts.Node | undefined): number | undefined => {
  if (e && ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(e.operand)) { const n = whole(e.operand); return n === undefined ? undefined : -n }
  return e && ts.isNumericLiteral(e) && Number.isSafeInteger(Number(e.text)) ? Number(e.text) : undefined
}
const dashed = (id: string) => words(id).replace(/ /g, '-')
const isId = (e: ts.Node | undefined, name?: string): e is ts.Identifier => !!e && ts.isIdentifier(e) && (name === undefined || e.text === name)

class Lifter {
  shapes = new Map<string, Shape>() // by type name
  tables = new Map<string, Shape>() // by variable name
  views = new Map<string, { shape: Shape; name: string; of: Some }>()
  ones = new Map<string, Extract<Meaning, { kind: 'one' }>>()
  numbers = new Map<string, string>() // variable name -> what it is called
  buttons = new Map<string, Extract<Meaning, { kind: 'button' }>>()
  singles = new Set<string>()
  asker?: Shape // who "me" is one of
  meanings: Meaning[] = []
  doings: Doing[] = []
  unknown: string[] = []
  unsure: string[] = []
  page: Meaning[] = []
  private file!: ts.SourceFile
  private path = ''
  private offset = 0

  private line(n: ts.Node) { return this.file.getLineAndCharacterOfPosition(n.getStart(this.file)).line + 1 + this.offset }
  private code(n: ts.Node) { return n.getText(this.file).replace(/\s+/g, ' ').slice(0, 90) }

  // ---- expressions

  /** `users`, `$users`, `activeUsers`, `activeUsers()` */
  set(e: ts.Expression | undefined): { name: string; shape: Shape } | undefined {
    if (!e) return
    e = unwrap(e)
    if (ts.isCallExpression(e) && !e.arguments.length) e = e.expression
    if (!isId(e)) return
    const id = e.text.replace(/^\$/, '')
    const t = this.tables.get(id)
    if (t) return { name: t.plural, shape: t }
    const v = this.views.get(id)
    return v && { name: v.name, shape: v.shape }
  }

  value(e: ts.Expression, scope: Scope): Value | undefined {
    e = unwrap(e)
    if (ts.isStringLiteralLike(e)) return { lit: e.text }
    const n = whole(e)
    if (n !== undefined) return { lit: n }
    if (e.kind === ts.SyntaxKind.TrueKeyword) return { lit: true }
    if (e.kind === ts.SyntaxKind.FalseKeyword) return { lit: false }
    if (isId(e)) {
      const one = this.ones.get(e.text)
      return scope.get(e.text)?.value ?? (one && { named: one.name })
    }
    if (this.asker && ts.isPropertyAccessExpression(e) && isId(e.expression, 'me') && e.name.text === 'id') return { named: 'me' }
    if (ts.isPropertyAccessExpression(e) && isId(e.expression) && e.name.text === 'id' && canonical(scope.get(e.expression.text)?.value) === canonical({ named: 'me' })) return { named: 'me' }
    if (ts.isPropertyAccessExpression(e) && isId(e.expression)) {
      const at = scope.get(e.expression.text)
      if (at?.value && 'its' in at.value && at.value.its === 'id' && at.row) return { its: at.row.codeNames.get(e.name.text) ?? e.name.text }
    }
  }

  /** What each name in the code stands for: the one a test is about, and the one the sentence is about. */
  private names(scope: Scope, row?: string, shape?: Shape): Env {
    const env: Env = new Map()
    for (const [name, at] of scope) if (at.row && at.value && 'its' in at.value && at.value.its === 'id') env.set(name, { e: { var: 'it' }, shape: at.row })
    if (row && shape) env.set(row, { e: { var: 'row' }, shape })
    return env
  }
  /** Anything that is worked out. Only what a sentence can say, so there is nothing here that needs brackets. */
  expr(e: ts.Expression, env: Env): { e: Expr; shape?: Shape } | undefined {
    e = unwrap(e)
    const sub = (x: ts.Expression) => this.expr(x, env)?.e
    if (ts.isStringLiteralLike(e)) return { e: { lit: e.text } }
    const n = whole(e)
    if (n !== undefined) return { e: { lit: n } }
    if (e.kind === ts.SyntaxKind.TrueKeyword || e.kind === ts.SyntaxKind.FalseKeyword) return { e: { lit: e.kind === ts.SyntaxKind.TrueKeyword } }
    if (isId(e)) { const one = this.ones.get(e.text); return env.get(e.text) ?? (one && { e: { lit: one.id } }) }
    if (this.asker && ts.isPropertyAccessExpression(e) && isId(e.expression, 'me') && e.name.text === 'one') return { e: { var: 'me' }, shape: this.asker }
    if (ts.isPropertyAccessExpression(e)) {
      const rows = unwrap(e.expression)
      if (e.name.text === 'length') { // orders.rows.length, orders.rows.filter(…).length
        const kept = ts.isCallExpression(rows) && ts.isPropertyAccessExpression(rows.expression) && rows.expression.name.text === 'filter' ? this.where(rows.expression.expression, rows.arguments[0], env) : this.where(rows, undefined, env)
        return kept && { e: { count: kept.set, as: kept.as, where: kept.where } }
      }
      const of = this.expr(rows, env)
      const field = e.name.text === 'id' ? 'id' : of?.shape?.codeNames.get(e.name.text)
      return of && field ? { e: { get: field, of: of.e } } : undefined
    }
    if (ts.isCallExpression(e) && isId(e.expression, 'holds') && e.arguments.length === 3) {
      const [a, how, b] = [sub(e.arguments[0]!), e.arguments[1]!, sub(e.arguments[2]!)]
      const op = ts.isStringLiteralLike(how) ? SIGNS[how.text] : undefined
      return a && b && op && { e: { op, of: [a, b] } }
    }
    if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.arguments.length === 1) {
      const how = e.expression.name.text
      if (how === 'some') { const kept = this.where(e.expression.expression, e.arguments[0], env); return kept && { e: { some: kept.set, as: kept.as, where: kept.where } } }
      const set = how === 'get' ? this.set(e.expression.expression) : undefined
      const id = set && sub(e.arguments[0]!)
      return set && id && { e: { find: set.name, id }, shape: set.shape }
    }
    if (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.ExclamationToken) { const x = sub(e.operand); return x && 'some' in x ? { e: { op: 'not', of: [x] } } : undefined }
    if (!ts.isBinaryExpression(e)) return
    const sign = e.operatorToken.getText(this.file)
    if (sign === '??') return this.expr(e.left, env) // what to use when there is nothing
    const left = unwrap(e.left)
    if (sign === '===' && ts.isBinaryExpression(left) && left.operatorToken.kind === ts.SyntaxKind.PercentToken) { // every so many
      const [of, by] = [sub(left.left), whole(unwrap(left.right))]
      return of && by !== undefined && whole(unwrap(e.right)) === 0 ? { e: { op: 'divides', by, of: [of] } } : undefined
    }
    const [a, b] = [sub(e.left), sub(e.right)]
    if (!a || !b) return
    const op = (x: Expr) => ('op' in x ? (x.op as string) : '')
    if (sign === '&&') return { e: { op: 'and', of: [a, b].flatMap((x) => ('op' in x && x.op === 'and' ? x.of : [x])) } }
    const sum = ({ '+': 'plus', '-': 'minus', '*': 'times' } as const)[sign as '+']
    if (sum as string) return ['plus', 'minus'].includes(op(b)) || ((sum as string) === 'times' && (['plus', 'minus'].includes(op(a)) || op(b) === 'times')) ? undefined : { e: { op: sum, of: [a, b] } }
    return SIGNS[sign] && { e: { op: SIGNS[sign]!, of: [a, b] } }
  }
  private where(rows: ts.Expression, fn: ts.Expression | undefined, env: Env): { set: string; as: string; where: Expr } | undefined {
    rows = unwrap(rows)
    const set = this.set(rows) ?? (ts.isPropertyAccessExpression(rows) && rows.name.text === 'rows' ? this.set(rows.expression) : undefined)
    const as = 'abcdefgh'[[...env.values()].filter((v) => 'var' in v.e && v.e.var.length === 1).length]
    if (!set || !as) return
    fn = fn && unwrap(fn)
    if (!fn) return { set: set.name, as, where: { op: 'and', of: [] } }
    if (!ts.isArrowFunction(fn) || ts.isBlock(fn.body)) return
    if (unwrap(fn.body).kind === ts.SyntaxKind.TrueKeyword) return { set: set.name, as, where: { op: 'and', of: [] } }
    const where = this.expr(fn.body, new Map(env).set(fn.parameters[0]?.name.getText(this.file) ?? '', { e: { var: as }, shape: set.shape }))?.e
    return where && { set: set.name, as, where }
  }
  /** The short way to write a worked out value, where there is one. */
  private worked(e: ts.Expression, env: Env, self = [...env.values()].some((v) => 'var' in v.e && v.e.var === 'it') ? 'it' : 'row'): Value | undefined {
    const x = this.expr(e, env)?.e
    if (!x || 'var' in x || 'find' in x) return
    return 'lit' in x ? x : 'get' in x && 'var' in x.of && x.of.var === self ? { its: x.get } : 'get' in x && x.get === 'id' && 'var' in x.of && x.of.var === 'me' ? { named: 'me' } : { calc: x }
  }

  private fieldOf(e: ts.Expression | undefined, row: string, shape: Shape): Field | { name: 'id'; type: 'id' } | undefined {
    if (!e) return
    e = unwrap(e)
    if (!ts.isPropertyAccessExpression(e) || !isId(e.expression, row)) return
    if (e.name.text === 'id') return { name: 'id', type: 'id' }
    const name = shape.codeNames.get(e.name.text)
    return shape.fields.find((f) => f.name === name)
  }

  /** A row test, such as `(u) => u.active && u.team === id`. */
  preds(fn: ts.Expression | undefined, shape: Shape, scope: Scope): Pred[] | undefined {
    fn = fn && unwrap(fn)
    if (!fn || !ts.isArrowFunction(fn) || ts.isBlock(fn.body)) return
    const row = fn.parameters[0]?.name
    if (row && !ts.isIdentifier(row)) return
    return this.test(fn.body, row?.text ?? '', shape, scope)
  }

  test(e: ts.Expression, row: string, shape: Shape, scope: Scope): Pred[] | undefined {
    const short = this.simple(e, row, shape, scope)
    if (short) return short
    const x = this.expr(e, this.names(scope, row, shape))?.e
    return x && ('some' in x || ('op' in x && !['and', 'plus', 'minus', 'times'].includes(x.op))) ? [{ op: 'is', test: x }] : undefined
  }
  /** A test that has a short way to say it. */
  private simple(e: ts.Expression, row: string, shape: Shape, scope: Scope): Pred[] | undefined {
    e = unwrap(e)
    if (ts.isCallExpression(e) && isId(e.expression, 'holds') && e.arguments.length === 3) { // holds(order.total, '>', …)
      const f = this.fieldOf(e.arguments[0], row, shape)
      const how = e.arguments[1]!
      const value = this.worked(e.arguments[2]!, this.names(scope, row, shape))
      const op = ts.isStringLiteralLike(how) ? SIGNS[how.text] : undefined
      return f && op && value && [{ field: f.name, op, value }]
    }
    if (e.kind === ts.SyntaxKind.TrueKeyword) return []
    if (ts.isBinaryExpression(e)) {
      const k = e.operatorToken.kind
      if (k === ts.SyntaxKind.AmpersandAmpersandToken) {
        const [a, b] = [this.test(e.left, row, shape, scope), this.test(e.right, row, shape, scope)]
        return a && b && [...a, ...b]
      }
      if (k === ts.SyntaxKind.BarBarToken) {
        const [a, b] = [this.test(e.left, row, shape, scope), this.test(e.right, row, shape, scope)]
        if (a?.length !== 1 || b?.length !== 1) return // "and" inside "or" has no sentence
        return [{ op: 'any', of: [a[0]!, b[0]!].flatMap((p) => (p.op === 'any' ? p.of : [p])) }]
      }
      const op = ({ [ts.SyntaxKind.EqualsEqualsEqualsToken]: 'eq', [ts.SyntaxKind.ExclamationEqualsEqualsToken]: 'ne', [ts.SyntaxKind.GreaterThanToken]: 'gt', [ts.SyntaxKind.LessThanToken]: 'lt', [ts.SyntaxKind.GreaterThanEqualsToken]: 'ge', [ts.SyntaxKind.LessThanEqualsToken]: 'le' } as const)[k as ts.SyntaxKind.EqualsEqualsEqualsToken]
      const f = this.fieldOf(e.left, row, shape)
      const value = f && (this.value(e.right, scope) ?? this.worked(e.right, this.names(scope, row, shape)))
      return op && f && value && [{ field: f.name, op, value }]
    }
    if (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.ExclamationToken) {
      const rows = unwrap(e.operand as ts.Expression) // !admins.rows.length
      if (ts.isPropertyAccessExpression(rows) && rows.name.text === 'length' && ts.isPropertyAccessExpression(rows.expression) && rows.expression.name.text === 'rows') {
        const set = this.set(rows.expression.expression)
        return set && [{ op: 'none', set: set.name }]
      }
      const p = this.test(e.operand as ts.Expression, row, shape, scope)
      const not = p?.length === 1 ? negate(p[0]!) : undefined
      return not && [not]
    }
    if (this.asker && ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && isId(e.expression.expression, 'me') && e.expression.name.text === 'is') {
      const fn = e.arguments[0] && unwrap(e.arguments[0])
      if (!fn) return [{ op: 'me' }]
      if (!ts.isArrowFunction(fn) || ts.isBlock(fn.body)) return
      const my = fn.parameters[0]?.name.getText(this.file) ?? '' // me.is((my) => note.author === my.id) is about the note
      const about = this.test(fn.body, row, shape, new Map(scope).set(my, { value: { named: 'me' } }))
      if (about?.length === 1 && 'value' in about[0]! && 'named' in about[0].value && about[0].value.named === 'me') return about
      return this.preds(e.arguments[0], this.asker, scope)?.map((is) => ({ op: 'me' as const, is }))
    }
    if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === 'has') {
      const set = this.set(e.expression.expression)
      const f = this.fieldOf(e.arguments[0], row, shape)
      const link = e.arguments[1] && ts.isStringLiteralLike(e.arguments[1]) ? e.arguments[1].text : undefined // loans.has(book.id, 'book')
      if (e.arguments[1] && !set?.shape.fields.some((x) => x.type === 'ref' && x.name === link)) return
      const by = link === undefined ? {} : { by: link }
      return set && f && [{ field: f.name, op: 'in', set: set.name, ...by }]
    }
    const f = this.fieldOf(e, row, shape)
    return f?.type === 'flag' ? [{ field: f.name, op: 'eq', value: { lit: true } }] : undefined
  }

  private values(o: ts.Expression | undefined, shape: Shape, scope: Scope, row?: { name: string; shape: Shape }): Record<string, Value> | undefined {
    o = o && unwrap(o)
    if (!o || !ts.isObjectLiteralExpression(o)) return
    const out: Record<string, Value> = {}
    for (const p of o.properties) {
      if (ts.isSpreadAssignment(p)) continue
      if (!p.name || !(ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) return
      if (p.name.text === 'id') continue // new things get their own id
      const f = shape.codeNames.get(p.name.text)
      const v = ts.isShorthandPropertyAssignment(p) ? this.value(p.name, scope) : ts.isPropertyAssignment(p) ? this.value(p.initializer, scope) ?? this.worked(p.initializer, this.names(scope, row?.name, row?.shape), 'it') : undefined
      if (!f || !v) return
      out[f] = v
    }
    return out
  }

  // ---- statements that change something

  op(e: ts.Expression, scope: Scope): Effect | undefined {
    e = unwrap(e)
    if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) {
      const set = this.set(e.expression.expression)
      if (!set) return
      const from = set.shape.plural
      const [a, b] = e.arguments
      const how = e.expression.name.text
      if (how === 'add' && a && ts.isSpreadElement(a) && e.arguments.length === 1) { // readings.add(...cities.rows.map((city) => ({ city: city.id })))
        const map = unwrap(a.expression)
        if (!ts.isCallExpression(map) || !ts.isPropertyAccessExpression(map.expression) || map.expression.name.text !== 'map') return
        const rows = unwrap(map.expression.expression)
        const each = ts.isPropertyAccessExpression(rows) && rows.name.text === 'rows' ? this.set(rows.expression) : undefined
        const fn = map.arguments[0]
        if (!each || !fn || !ts.isArrowFunction(fn) || ts.isBlock(fn.body)) return
        const withs = this.values(unwrap(fn.body), set.shape, scope, { name: fn.parameters[0]!.name.getText(this.file), shape: each.shape })
        return withs && { do: 'add', thing: set.shape.name, with: withs, each: each.name }
      }
      if (how === 'push' || how === 'add') {
        const withs = this.values(a, set.shape, scope)
        return withs && { do: 'add', thing: set.shape.name, with: withs }
      }
      if (how !== 'remove' && how !== 'set') return
      let where = this.preds(a, set.shape, scope)
      if (!where) return
      const [first] = where // `activeUsers.has(user.id)` is how generated code says "of the active users"
      const which: Some = first?.op === 'in' && first.field === 'id' ? { from: first.set, where: where.slice(1) } : { from, where }
      if (how === 'remove') return { do: 'remove', which }
      if (b && ts.isArrowFunction(b) && !ts.isBlock(b.body)) { // (account) => ({ balance: account.balance - transfer.amount })
        const o = unwrap(b.body)
        const [p] = ts.isObjectLiteralExpression(o) && o.properties.length === 1 ? o.properties : []
        if (!p || !ts.isPropertyAssignment(p)) return
        const row = b.parameters[0]!.name.getText(this.file)
        const field = set.shape.codeNames.get(p.name.getText(this.file).replace(/['"]/g, ''))
        const counts = this.counting(p.initializer, row, set.shape, scope, which)
        if (counts?.do === 'set' && counts.field === field) return counts
        const value = this.worked(p.initializer, this.names(scope, row, set.shape), 'it')
        return field && value ? { do: 'set', which, field, value } : undefined
      }
      const change = Object.entries(this.values(b, set.shape, scope) ?? {})
      return change.length === 1 ? { do: 'set', which, field: change[0]![0], value: change[0]![1] } : undefined
    }
    const step = (ts.isPrefixUnaryExpression(e) || ts.isPostfixUnaryExpression(e)) ? ({ [ts.SyntaxKind.PlusPlusToken]: 'up', [ts.SyntaxKind.MinusMinusToken]: 'down' } as const)[e.operator as ts.SyntaxKind.PlusPlusToken]
      : ts.isBinaryExpression(e) ? ({ [ts.SyntaxKind.PlusEqualsToken]: 'up', [ts.SyntaxKind.MinusEqualsToken]: 'down' } as const)[e.operatorToken.kind as ts.SyntaxKind.PlusEqualsToken] : undefined
    if (step) { // item.quantity += 1, item.quantity++
      const target = unwrap(ts.isBinaryExpression(e) ? e.left : (e as ts.PrefixUnaryExpression).operand)
      const value: Value | undefined = ts.isBinaryExpression(e) ? this.value(e.right, scope) : { lit: 1 }
      const at = ts.isPropertyAccessExpression(target) && isId(target.expression) ? scope.get(target.expression.text) : undefined
      const field = at?.row?.codeNames.get((target as ts.PropertyAccessExpression).name.text)
      const id = at?.by && this.value(at.by, scope)
      const number = at?.row?.fields.find((f) => f.name === field)?.type === 'number'
      return field && value && id && number ? { do: 'set', which: { from: at!.row!.plural, where: [{ field: 'id', op: 'eq', value: id }] }, field, value, how: step } : undefined
    }
    if (!ts.isBinaryExpression(e) || e.operatorToken.kind !== ts.SyntaxKind.EqualsToken) return
    const [left, right] = [unwrap(e.left), unwrap(e.right)]
    if (ts.isPropertyAccessExpression(left) && isId(left.expression)) { // user.active = false
      const at = scope.get(left.expression.text)
      const field = at?.row?.codeNames.get(left.name.text)
      const value = this.value(right, scope)
      const id = at?.by && this.value(at.by, scope)
      return field && value && id ? { do: 'set', which: { from: at!.row!.plural, where: [{ field: 'id', op: 'eq', value: id }] }, field, value } : undefined
    }
    const set = this.set(left)
    if (!set) return
    const from = set.shape.plural
    if (ts.isArrayLiteralExpression(right) && right.elements.length === 2 && ts.isSpreadElement(right.elements[0]!)) { // [...sessions, { … }]
      const withs = this.values(right.elements[1], set.shape, scope)
      return withs && { do: 'add', thing: set.shape.name, with: withs }
    }
    if (!ts.isCallExpression(right) || !ts.isPropertyAccessExpression(right.expression) || this.set(right.expression.expression)?.name !== set.name) return
    if (right.expression.name.text === 'filter') { // keeps what matches, so removes the rest
      const keep = this.preds(right.arguments[0], set.shape, scope)
      const gone = keep?.length === 1 ? negate(keep[0]!) : undefined
      return gone && { do: 'remove', which: { from, where: [gone] } }
    }
    if (right.expression.name.text === 'map') { // u.id === id ? { ...u, active: false } : u
      const fn = right.arguments[0]
      if (!fn || !ts.isArrowFunction(fn) || ts.isBlock(fn.body)) return
      const body = unwrap(fn.body)
      const row = fn.parameters[0]?.name.getText(this.file) ?? ''
      if (!ts.isConditionalExpression(body) || !isId(unwrap(body.whenFalse), row)) return
      const where = this.test(body.condition, row, set.shape, scope)
      const change = Object.entries(this.values(unwrap(body.whenTrue), set.shape, scope) ?? {})
      return where && change.length === 1 ? { do: 'set', which: { from, where }, field: change[0]![0], value: change[0]![1] } : undefined
    }
  }

  /** `row.count + 1`, for a field of the row itself. */
  private counting(e: ts.Expression, row: string, shape: Shape, scope: Scope, which: Some): Effect | undefined {
    e = unwrap(e)
    const how = ts.isBinaryExpression(e) && ({ [ts.SyntaxKind.PlusToken]: 'up', [ts.SyntaxKind.MinusToken]: 'down' } as const)[e.operatorToken.kind as ts.SyntaxKind.PlusToken]
    if (!how || !ts.isBinaryExpression(e)) return
    const f = this.fieldOf(e.left, row, shape)
    const value = this.value(e.right, scope) ?? this.worked(e.right, this.names(scope, row, shape), 'it')
    return f?.type === 'number' && value ? { do: 'set', which, field: f.name, value, how } : undefined
  }

  /** What must be true to get past `if (…) return`, about the thing being added. */
  private guard(cond: ts.Expression, scope: Scope): Pred[] | undefined {
    cond = unwrap(cond)
    if (ts.isBinaryExpression(cond) && cond.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
      const [a, b] = [this.guard(cond.left, scope), this.guard(cond.right, scope)]
      return a && b && [...a, ...b].filter((p, i, all) => all.findIndex((q) => canonical(q) === canonical(p)) === i)
    }
    if (!ts.isPrefixUnaryExpression(cond) || cond.operator !== ts.SyntaxKind.ExclamationToken) return
    const e = unwrap(cond.operand as ts.Expression)
    if (isId(e)) { // if (!user) return
      const at = scope.get(e.text)
      return at?.row && at.by ? [{ field: canonical(this.value(at.by, scope)), op: 'in', set: at.row.plural }] : undefined
    }
    if (ts.isPropertyAccessExpression(e) && isId(e.expression)) { // if (!user?.active) return
      const at = scope.get(e.expression.text)
      const field = at?.row?.codeNames.get(e.name.text)
      if (!at?.row || !at.by || at.row.fields.find((f) => f.name === field)?.type !== 'flag') return
      return [{ field: canonical(this.value(at.by, scope)), op: 'in', set: this.flagged(at.row, field!) }]
    }
    if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === 'some') {
      const set = this.set(e.expression.expression)
      const p = set && this.preds(e.arguments[0], set.shape, scope)
      if (p?.length === 1 && p[0]!.op === 'eq' && p[0]!.field === 'id') return [{ field: canonical((p[0] as { value: Value }).value), op: 'in', set: set!.name }]
    }
  }

  /** The name for "users that are active", made up if the code has none. */
  private flagged(shape: Shape, field: string): string {
    const of: Some = { from: shape.plural, where: [{ field, op: 'eq', value: { lit: true } }] }
    for (const v of this.views.values()) if (canonical(v.of) === canonical(of)) return v.name
    const name = `${field} ${shape.plural}`
    this.views.set(name, { shape, name, of })
    this.meanings.push({ kind: 'view', name, of })
    return name
  }

  body(name: string, at: ts.Node, params: readonly ts.ParameterDeclaration[], block: ts.ConciseBody, scope: Scope = new Map()): Doing {
    const d: Doing = { name, line: this.line(at), path: this.path, params: params.map((p) => (ts.isIdentifier(p.name) ? p.name.text : '')), ops: [], guards: [], unknown: [] }
    scope = new Map(scope)
    for (const p of params) if (ts.isIdentifier(p.name) && !p.dotDotDotToken && !scope.has(p.name.text)) scope.set(p.name.text, { value: { its: `param:${p.name.text}` } })
    const visit = (s: ts.Node) => {
      if (ts.isBlock(s)) return s.statements.forEach(visit)
      if (ts.isVariableStatement(s)) { // const user = users.find((u) => u.id === id)
        for (const v of s.declarationList.declarations) {
          const init = v.initializer && unwrap(v.initializer)
          if (init && isId(v.name) && ts.isCallExpression(init) && ts.isPropertyAccessExpression(init.expression) && ['find', 'get'].includes(init.expression.name.text)) {
            const set = this.set(init.expression.expression)
            const fn = init.arguments[0]
            const same = fn && ts.isArrowFunction(fn) && !ts.isBlock(fn.body) ? unwrap(fn.body) : undefined
            const byId = set && same && ts.isBinaryExpression(same) && same.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken && this.fieldOf(same.left, (fn as ts.ArrowFunction).parameters[0]?.name.getText(this.file) ?? '', set.shape)?.name === 'id'
            const by = init.expression.name.text === 'get' ? fn : byId ? same.right : undefined
            if (set && by) { scope.set(v.name.text, { row: set.shape, by }); continue }
          }
          d.unknown.push({ line: this.line(s), code: this.code(s) })
        }
        return
      }
      if (ts.isIfStatement(s) && !s.elseStatement) {
        const then = ts.isBlock(s.thenStatement) ? s.thenStatement.statements[0] : s.thenStatement
        if (then && (ts.isReturnStatement(then) || ts.isThrowStatement(then))) {
          const g = this.guard(s.expression, scope)
          if (g) { d.guards.push(...g); return }
        } else if (isId(unwrap(s.expression)) && scope.get((unwrap(s.expression) as ts.Identifier).text)?.row) return visit(s.thenStatement) // if (user) …
      }
      if (ts.isExpressionStatement(s) || ts.isExpression(s)) {
        const e = ts.isExpressionStatement(s) ? s.expression : (s as ts.Expression)
        const effect = this.op(e, scope)
        if (effect) { d.ops.push({ effect, line: this.line(s) }); return }
        if (ts.isCallExpression(e) && isId(e.expression, 'change') && e.arguments[0] && ts.isArrowFunction(e.arguments[0])) return visit(e.arguments[0].body)
      }
      d.unknown.push({ line: this.line(s), code: this.code(s) })
    }
    visit(block)
    return d
  }

  // ---- files

  /** The handler generated forms have: `function add(event) { … change(() => todos.add({ ...values })) … }` */
  private isForm(s: ts.FunctionDeclaration) { return s.name?.text === 'add' && /\.add\(\{ \.\.\.values \}\)/.test(this.file.text.slice(s.pos, s.end)) }

  private each(sources: { path: string; file: ts.SourceFile; offset: number }[], go: (s: ts.Statement) => void) {
    for (const s of sources) {
      this.file = s.file
      this.path = s.path
      this.offset = s.offset
      s.file.statements.forEach(go)
    }
  }

  scripts(sources: { path: string; file: ts.SourceFile; offset: number }[]) {
    const understood = new Set<ts.Statement>()
    const vars = (s: ts.Statement, go: (name: string, v: ts.VariableDeclaration, init: ts.Expression) => boolean | void) => {
      if (ts.isVariableStatement(s)) for (const v of s.declarationList.declarations) if (ts.isIdentifier(v.name) && v.initializer && go(v.name.text, v, unwrap(v.initializer))) understood.add(s)
    }
    const members = (s: ts.Statement) =>
      ts.isInterfaceDeclaration(s) ? { name: s.name.text, members: s.members } : ts.isTypeAliasDeclaration(s) && ts.isTypeLiteralNode(s.type) ? { name: s.name.text, members: s.type.members } : undefined

    // Shapes first, then their fields, because a field may point at a later shape.
    this.each(sources, (s) => {
      const t = members(s)
      if (!t?.members.some((m) => m.name?.getText(this.file) === 'id')) return
      const name = dashed(t.name.replace(/^./, (c) => c.toLowerCase()))
      this.shapes.set(t.name, { name, plural: plural(name), fields: [], codeNames: new Map() })
      understood.add(s)
    })
    this.each(sources, (s) => {
      const t = members(s)
      const shape = t && this.shapes.get(t.name)
      if (!shape) return
      for (const m of t!.members) {
        const code = m.name!.getText(this.file)
        if (code === 'id' || !ts.isPropertySignature(m) || !m.type) continue
        const note = /^\s*\/\* an? ([\w-]+) \*\//.exec(this.file.text.slice(m.type.end).split('\n', 1)[0]!)?.[1] // number /* a user */
        const owner = [...this.shapes.values()].find((x) => x.name === (note ?? dashed(code.replace(/Id$/, ''))) && (note || /Id$/.test(code)))
        const kind = m.type.kind
        const name = dashed(owner && !note ? code.replace(/Id$/, '') : code).toLowerCase()
        const field: Field | undefined =
          owner && kind === ts.SyntaxKind.NumberKeyword ? { name, type: 'ref', to: owner.name }
          : kind === ts.SyntaxKind.BooleanKeyword ? { name, type: 'flag' }
          : kind === ts.SyntaxKind.NumberKeyword ? { name, type: 'number' }
          : ts.isTypeReferenceNode(m.type) && m.type.getText(this.file) === 'Day' ? { name, type: 'date' }
          : kind === ts.SyntaxKind.StringKeyword ? { name, type: 'text' }
          : ts.isUnionTypeNode(m.type) && m.type.types.every((x) => ts.isLiteralTypeNode(x) && ts.isStringLiteral(x.literal)) ? { name, type: 'choice', options: m.type.types.map((x) => ((x as ts.LiteralTypeNode).literal as ts.StringLiteral).text) }
          : undefined
        if (!field) { this.unknown.push(`${this.path}:${this.line(m)}  ${this.code(m)}`); continue }
        shape.fields.push(field)
        shape.codeNames.set(code, field.name)
      }
      this.meanings.push({ kind: 'thing', name: shape.name, fields: shape.fields })
    })

    this.each(sources, (s) => vars(s, (name, v, init) => {
      const types = [v.type, ...(ts.isCallExpression(init) ? init.typeArguments ?? [] : [])].filter((t) => !!t)
      for (const t of types) {
        const of = ts.isArrayTypeNode(t) ? t.elementType : ts.isCallExpression(init) && (isId(init.expression, 'table') || isId(init.expression, 'single')) ? t : undefined
        const shape = of && ts.isTypeReferenceNode(of) && this.shapes.get(of.typeName.getText(this.file))
        if (shape && !(ts.isCallExpression(init) && init.expression.getText(this.file).startsWith('$derived'))) {
          if (ts.isCallExpression(init) && isId(init.expression, 'single')) {
            const start = init.arguments[2] ? this.values(init.arguments[2], shape, new Map()) : {}
            if (!start || Object.values(start).some((v) => !('lit' in v))) return false
            this.singles.add(shape.plural)
            this.meanings.push({ kind: 'single', thing: shape.name, with: Object.fromEntries(Object.entries(start).map(([k, v]) => [k, (v as { lit: Lit }).lit])) })
          }
          return this.tables.set(name, shape), true
        }
      }
      if (ts.isNumericLiteral(init) && whole(init) !== undefined && [...this.shapes.values()].some((x) => words(name).split(' ')[0] === x.name)) {
        const one = { kind: 'one' as const, name: words(name), thing: words(name).split(' ')[0]!, id: Number(init.text) }
        this.ones.set(name, one)
        this.meanings.push(one)
        return true
      }
    }))
    this.each(sources, (s) => vars(s, (name, _v, init) => { // export const me = signedIn(users)
      const of = name === 'me' && ts.isCallExpression(init) && isId(init.expression, 'signedIn') ? this.set(init.arguments[0]) : undefined
      if (!of) return
      this.asker = of.shape
      this.meanings.push({ kind: 'me', thing: of.shape.name })
      return true
    }))
    this.each(sources, (s) => vars(s, (name, _v, init) => {
      let e: ts.Expression = init
      if (ts.isArrowFunction(e) && !e.parameters.length && !ts.isBlock(e.body)) e = unwrap(e.body)
      if (ts.isCallExpression(e) && e.expression.getText(this.file).startsWith('$derived') && e.arguments[0]) e = unwrap(e.arguments[0])
      if (!ts.isCallExpression(e)) return
      const filter = ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === 'filter' ? e.expression.expression : isId(e.expression, 'view') ? e.arguments[0] : undefined
      const base = filter && this.set(filter)
      const where = base && this.preds(e.arguments.at(-1), base.shape, new Map())
      if (!base || !where) return
      const view = { shape: base.shape, name: words(name), of: { from: base.name, where } }
      this.views.set(name, view)
      this.meanings.push({ kind: 'view', name: view.name, of: view.of })
      return true
    }))
    this.each(sources, (s) => vars(s, (name, _v, init) => this.exported(name, init)))

    this.each(sources, (s) => {
      if (ts.isImportDeclaration(s) || ts.isExportDeclaration(s) || understood.has(s)) return
      if (ts.isFunctionDeclaration(s) && s.body && !this.isForm(s)) return void this.doings.push(this.body(s.name?.text ?? 'function', s, s.parameters, s.body))
      if (ts.isVariableStatement(s)) {
        const [v] = s.declarationList.declarations
        const fn = v?.initializer && unwrap(v.initializer)
        if (this.path.endsWith('.svelte') && fn && ts.isArrowFunction(fn) && isId(v!.name, 'blank') && ts.isObjectLiteralExpression(unwrap(fn.body as ts.Expression))) return // what an empty form holds
        if (fn && ts.isArrowFunction(fn)) return void this.doings.push(this.body(v!.name.getText(this.file), s, fn.parameters, fn.body))
      }
      if (ts.isExpressionStatement(s) && this.declared(s.expression)) return
      if (ts.isExpressionStatement(s) && /^(\$effect|console\.log)\(/.test(this.code(s))) { // a page's own text is read from its markup
        const [a] = (s.expression as ts.CallExpression).arguments
        if (a && ts.isStringLiteralLike(a)) this.page.push({ kind: 'text', text: a.text })
        return
      }
      if (this.path.endsWith('.svelte') && (ts.isVariableStatement(s) || ts.isFunctionDeclaration(s)) && /^(const blank|let values|function add\(event)/.test(this.code(s))) return
      this.unknown.push(`${this.path}:${this.line(s)}  ${this.code(s)}`)
    })
  }

  /** A set, or part of one written in place: `users`, `view(users, (user) => user.active)`. */
  private someOf(e: ts.Expression | undefined): (Some & { shape: Shape }) | undefined {
    if (!e) return
    e = unwrap(e)
    const inline = ts.isCallExpression(e) && isId(e.expression, 'view') ? e : undefined
    const base = this.set(inline ? inline.arguments[0] : e)
    const where = inline && base ? this.preds(inline.arguments[1], base.shape, new Map()) : []
    return base && where ? { from: base.name, where, shape: base.shape } : undefined
  }

  private does(fn: ts.Expression | undefined, row?: Shape): Effect[] | undefined {
    if (!fn || !ts.isArrowFunction(fn) || !ts.isBlock(fn.body)) return
    const scope: Scope = row ? new Map([[fn.parameters[0]?.name.getText(this.file) ?? '', { value: { its: 'id' }, row }]]) : new Map()
    const effects = fn.body.statements.map((s) => (ts.isExpressionStatement(s) ? this.op(s.expression, scope) : undefined))
    return effects.length && effects.every((x) => !!x) ? effects : undefined
  }

  /** Counts, totals and buttons, as generated code names them. */
  private exported(name: string, e: ts.Expression): boolean {
    if (!ts.isCallExpression(e) || !isId(e.expression)) return false
    const [a, b, c] = e.arguments
    const how = e.expression.text
    if (how === 'count' || how === 'total') {
      const found = a && this.someOf(a)
      if (!found) return false
      const { shape, ...of } = found
      const factors = (x: ts.Expression): (string | undefined)[] => {
        x = unwrap(x)
        if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.AsteriskToken) return [...factors(x.left), ...factors(x.right)]
        return [ts.isPropertyAccessExpression(x) ? shape.codeNames.get(x.name.text) : undefined]
      }
      const sum = how === 'total' && b && ts.isArrowFunction(b) && !ts.isBlock(b.body) ? factors(b.body) : []
      if (sum.includes(undefined) || (how === 'total' && !sum.length)) return false
      this.numbers.set(name, words(name))
      this.meanings.push({ kind: 'number', name: words(name), of, ...(sum.length ? { sum: sum as string[] } : {}) })
      return true
    }
    if (how === 'outside' && a && b && c && ts.isStringLiteralLike(a) && ts.isArrayLiteralExpression(c)) {
      const set = this.set(b)
      if (!set) return false
      const texts = (x: ts.Expression | undefined) => (x && ts.isArrayLiteralExpression(x) ? x.elements.flatMap((y) => (ts.isStringLiteralLike(y) ? [y.text] : [])) : [])
      const after = e.arguments[4] && ts.isNumericLiteral(e.arguments[4]) ? { after: Number(e.arguments[4].text) } : {}
      const gives = texts(e.arguments[3]).flatMap((code) => set.shape.fields.filter((f) => f.name === (set.shape.codeNames.get(code) ?? code)))
      this.meanings.push({ kind: 'outside', thing: set.shape.name, by: a.text, answers: texts(c), gives, ...after })
      return true
    }
    if ((how !== 'button' && how !== 'alone') || !a || !ts.isStringLiteralLike(a)) return false
    const set = how === 'button' && b ? this.set(b) : undefined
    const does = this.does(how === 'button' ? c : b, set?.shape)
    if (!does || (how === 'button' && !set)) return false
    const m = { kind: 'button' as const, label: a.text, ...(set ? { set: set.name } : {}), do: does }
    this.buttons.set(name, m)
    if (set) this.meanings.push(m) // one that stands alone has a place on the page, so it waits to be found there
    return true
  }

  /** The sentences generated code writes down by calling something: `whenever(set).loses((it) => …)`, `never(set)` and so on. */
  private declared(e: ts.Expression): boolean {
    if (ts.isCallExpression(e) && isId(e.expression)) {
      const [a, b, c] = e.arguments
      const how = e.expression.text
      if (how === 'connect') return true // where things are kept is settled when it runs, and not by a sentence
      if (how === 'settled' || how === 'belongs') return true // goes without saying
      if (how === 'keep' && a && b && c && ts.isStringLiteralLike(a) && ts.isStringLiteralLike(c)) {
        const set = this.set(b)
        if (set) this.meanings.push({ kind: 'source', thing: set.shape.name, name: set.shape.plural, from: `@${a.text}.${c.text}` })
        return !!set
      }
      if (how === 'never' || how === 'atMost') {
        const found = this.someOf(how === 'never' ? a : b)
        if (!found || (how === 'atMost' && whole(a) === undefined)) return false
        const { shape: _s, ...of } = found
        const what: Limit = how === 'never' ? { kind: 'never', which: of } : { kind: 'atmost', max: whole(a)!, of, ...(c && ts.isStringLiteralLike(c) ? { per: c.text } : {}) }
        this.meanings.push({ kind: 'refuse', what })
        return true
      }
      if (how === 'every' && whole(a) !== undefined) {
        const does = this.does(b)
        if (does) this.meanings.push({ kind: 'every', seconds: whole(a)!, do: does })
        return !!does
      }
    }
    if (!ts.isCallExpression(e) || !ts.isPropertyAccessExpression(e.expression)) return false
    const head = e.expression.expression
    if (!ts.isCallExpression(head) || !isId(head.expression)) return false
    const how = e.expression.name.text
    const fn = e.arguments[0]
    if (!fn || !ts.isArrowFunction(fn)) return false
    if (head.expression.text === 'only') {
      const set = this.set(head.arguments[0])
      const when = set && ['add', 'remove', 'change'].includes(how) ? this.preds(fn, set.shape, new Map()) : undefined
      if (!when) return false
      const field = e.arguments[2] && ts.isStringLiteralLike(e.arguments[2]) ? { field: e.arguments[2].text } : {}
      this.meanings.push({ kind: 'guard', act: how as 'add' | 'remove' | 'change', thing: set!.shape.name, ...field, when })
      return true
    }
    if (head.expression.text !== 'whenever' || !['gains', 'loses'].includes(how)) return false
    const on = head.arguments[0]
    if (!on) return false
    const inline = ts.isCallExpression(on) && isId(on.expression, 'view')
    const base = this.set(inline ? on.arguments[0] : on)
    const where = inline && base ? this.preds(on.arguments[1], base.shape, new Map()) : []
    if (!base || !where) return false
    const it = fn.parameters[0]?.name.getText(this.file) ?? ''
    const scope: Scope = new Map([[it, { value: { its: 'id' }, row: base.shape }]])
    let iff: Pred[] = []
    let statements = ts.isBlock(fn.body) ? [...fn.body.statements] : []
    const [first] = statements
    if (first && ts.isIfStatement(first) && ts.isReturnStatement(first.thenStatement)) { // if (!(…)) return
      const not = unwrap(first.expression)
      const p = ts.isPrefixUnaryExpression(not) && not.operator === ts.SyntaxKind.ExclamationToken ? this.test(not.operand as ts.Expression, it, base.shape, scope) : undefined
      if (!p) return false
      iff = p
      statements = statements.slice(1)
    }
    const effects = statements.map((s) => (ts.isExpressionStatement(s) ? this.op(s.expression, scope) : undefined))
    if (!effects.length || effects.some((x) => !x)) return false
    this.meanings.push({ kind: 'rule', on: how === 'gains' ? 'added' : 'removed', set: { from: base.name, where }, if: iff, do: effects as Effect[] })
    return true
  }

  /** Says things with the names this code uses. */
  sayer(): Sayer {
    const shapes = [...this.shapes.values()], views = [...this.views.values()]
    const shapeOf = (set: string) => views.find((v) => v.name === set)?.shape ?? shapes.find((x) => x.plural === set)
    const sayer = new Sayer({ thing: (set) => shapeOf(set)?.name ?? singular(set), single: (set) => this.singles.has(set) })
    const types = shapes.flatMap((s) => s.fields)
    sayer.isDate = (field) => types.some((f) => f.name === field && f.type === 'date') && !types.some((f) => f.name === field && f.type !== 'date')
    sayer.isText = (set, field) => shapeOf(set)?.fields.find((f) => f.name === field)?.type === 'text'
    sayer.box = (set, field) => (shapeOf(set)?.fields.find((f) => f.name === field)?.type === 'flag' ? 'a checkbox' : 'an input')
    return sayer
  }

  // ---- what ordinary functions add up to

  /** The change a function is about, and that change as an event. */
  private event(d: Doing): { key: string; on: 'added' | 'removed'; set: Some; thing: string } | undefined {
    const main = d.ops[0]?.effect
    if (!main) return
    if (main.do === 'add') return { key: `add ${main.thing}`, on: 'added', set: { from: plural(main.thing), where: [] }, thing: main.thing }
    const thing = singular(main.which.from)
    if (main.do === 'remove') return { key: `remove ${main.which.from}`, on: 'removed', set: { from: main.which.from, where: [] }, thing }
    if (!('lit' in main.value) || typeof main.value.lit !== 'boolean') return
    const set = main.value.lit ? { from: main.which.from, where: [{ field: main.field, op: 'eq' as const, value: main.value }] } : { from: this.flagged([...this.shapes.values()].find((s) => s.plural === main.which.from)!, main.field), where: [] }
    return { key: `${main.do} ${main.which.from} ${main.field} ${main.value.lit}`, on: main.value.lit ? 'added' : 'removed', set, thing }
  }

  conclude() {
    const groups = new Map<string, { d: Doing; e: NonNullable<ReturnType<Lifter['event']>>; follow: Effect[]; limits: Pred[] }[]>()
    for (const d of this.doings) {
      d.unknown.forEach((u) => this.unknown.push(`${d.path}:${u.line}  ${u.code}  (in ${d.name})`))
      const e = this.event(d)
      if (!e) { if (!d.unknown.length) this.unknown.push(`${d.path}:${d.line}  ${d.name}`); continue }
      const its = idOf(d.ops[0]!.effect)
      const mine = its && canonical(its)
      const follow = d.ops.slice(1).map((o) => (mine ? JSON.parse(JSON.stringify(o.effect).replaceAll(mine, canonical({ its: 'id' }))) as Effect : o.effect))
      const told = follow.filter((f) => !canonical(f).includes('{"its":"param:')) // the rest is about something a sentence would not know
      if (told.length < follow.length) this.unknown.push(`${d.path}:${d.line}  what else ${d.name} does`)
      const main = d.ops[0]!.effect
      const limits = d.guards.flatMap((p): Pred[] => {
        if (!('field' in p) || p.op !== 'in') return []
        const field = main.do === 'add' ? Object.entries(main.with).find(([, v]) => canonical(v) === p.field)?.[0] : undefined
        if (field) return [{ ...p, field }]
        const itself = main.do !== 'add' && p.field === mine && p.set === plural(e.thing)
        if (!itself) this.unknown.push(`${d.path}:${d.line}  when ${d.name} refuses`)
        return []
      })
      groups.set(e.key, [...(groups.get(e.key) ?? []), { d, e, follow: told, limits }])
    }
    const sayer = this.sayer()
    for (const group of groups.values()) {
      const { e } = group[0]!
      const who = { thing: e.thing }
      const all = new Map(group.flatMap((g) => g.follow.map((f) => [canonical(f), f] as const)))
      const always: Effect[] = []
      for (const [k, f] of all) {
        const [yes, no] = [group.filter((g) => g.follow.some((x) => canonical(x) === k)), group.filter((g) => !g.follow.some((x) => canonical(x) === k))]
        if (!no.length) always.push(f)
        else {
          const rule = sayer.say({ kind: 'rule', on: e.on, set: e.set, if: [], do: [f] })
          this.unsure.push(`${yes.map((g) => g.d.name).join(' and ')} will ${sayer.effect(f, who)}, but ${no.map((g) => `${g.d.name} (${g.d.path}:${g.d.line})`).join(' and ')} makes the same change without it.\nIf it should always happen:\n  ${rule}`)
        }
      }
      if (always.length) this.meanings.push({ kind: 'rule', on: e.on, set: e.set, if: [], do: always })

      const limits = group.map((g) => g.limits)
      const shared = limits[0]!.filter((p) => limits.every((l) => l.some((q) => canonical(q) === canonical(p))))
      if (shared.length) this.meanings.push({ kind: 'guard', act: 'add', thing: e.thing, when: shared })
      group.forEach((g, i) => limits[i]!.filter((p) => !shared.some((q) => canonical(q) === canonical(p))).forEach((p) =>
        this.unsure.push(`${g.d.name} (${g.d.path}:${g.d.line}) refuses in some cases where other code that does the same does not.\nIf it should always be refused:\n  ${sayer.say({ kind: 'guard', act: 'add', thing: e.thing, when: [p] })}`)))
    }
  }

  // ---- markup

  private pages = new Map<string, { path: string; text: string; fragment: any }>()
  private walked = new Set<string>()

  /** What a page says about itself. The tags for one place often say again what those for another do. */
  private head(n: { fragment: { nodes: any[] } }, unknown: (x: any) => void) {
    const said = new Map<string, string>()
    const plain = (xs: any) => (Array.isArray(xs) && xs.every((x: any) => x.type === 'Text') ? xs.map((x: any) => x.data).join('').trim() : undefined)
    for (const x of n.fragment.nodes) {
      if (x.type === 'Text' || x.type === 'Comment') continue
      const has = (name: string) => plain(x.attributes?.find((a: any) => a.name === name)?.value)
      const tag = x.name === 'title' ? 'title' : x.name === 'meta' ? has('name') ?? has('property') : x.name === 'link' ? has('rel') : undefined
      const text = x.name === 'title' ? plain(x.fragment.nodes) : x.name === 'link' ? has('href') : has('content')
      const what = { title: 'called', description: 'about', canonical: 'at', url: 'at', image: 'picture', 'image:alt': 'of', type: '', card: '' }[tag?.replace(/^(og|twitter):/, '') ?? 'none']
      const usable = text && !text.includes('"') && (!['at', 'picture'].includes(what ?? '') || wholeAddress(text))
      if (what === undefined || (what && (!usable || (said.get(what) ?? text) !== text))) unknown(x)
      else if (what) said.set(what, text!)
    }
    for (const what of HEADS) if (said.has(what)) this.meanings.push({ kind: 'head', what, text: said.get(what)!, ...(what === 'picture' && said.has('of') ? { of: said.get('of')! } : {}) })
  }

  /** The page a component is on decides the order things are shown in, so components are read where they are used. */
  markup(pages: { path: string; text: string; fragment: any }[]) {
    for (const p of pages) this.pages.set(p.path.replace(/^.*\/|\.svelte$/g, ''), p)
    const used = new Set(pages.flatMap((p) => [...p.text.matchAll(/<([A-Z]\w*)/g)].map((m) => m[1]!)))
    for (const name of [...this.pages.keys()].sort((a, b) => Number(used.has(a)) - Number(used.has(b)))) this.component(name)
    this.meanings.push(...this.page.filter((m) => !pages.length || m.kind !== 'text'))
    for (const b of this.buttons.values()) if (!b.set) this.meanings.push(b)
    // A box that all of them have is also there in a list of only some, which says nothing more.
    const view = (set: string) => [...this.views.values()].find((v) => v.name === set)
    const all = new Set(this.meanings.flatMap((m) => (m.kind === 'input' && !view(m.set) ? [`${m.set} ${m.field}`] : [])))
    this.meanings = this.meanings.filter((m) => { const some = m.kind === 'input' && view(m.set); return !some || !all.has(`${some.shape.plural} ${(m as { field: string }).field}`) })
  }

  private component(name: string) {
    const page = this.pages.get(name)
    if (!page || this.walked.has(name)) return
    this.walked.add(name)
    const outer = this.path
    this.path = page.path
    this.elements(page.path, page.text, page.fragment)
    this.path = outer
  }

  private elements(path: string, text: string, fragment: any) {
    type Row = { name: string; set: { name: string; shape: Shape }; within: string; fields: Column[] }
    const expr = (x: { start: number; end: number }) => {
      this.file = ts.createSourceFile('x.ts', `(${text.slice(x.start, x.end)})`, ts.ScriptTarget.Latest, true)
      return unwrap((this.file.statements[0] as ts.ExpressionStatement).expression)
    }
    const attribute = (n: any, name: string) => {
      const value = n.attributes.find((a: any) => a.name === name)?.value
      return (Array.isArray(value) ? value[0] : value)?.expression
    }
    const walk = (n: any, row?: Row): void => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) return n.forEach((x) => walk(x, row))
      const source = () => text.slice(n.start, n.end)
      const line = () => text.slice(0, n.start).split('\n').length
      if (n.type === 'SvelteHead') return this.head(n, (x) => this.unknown.push(`${path}:${text.slice(0, x.start).split('\n').length}  ${text.slice(x.start, x.end)}`))
      if (n.type === 'Component' && this.pages.has(n.name)) return this.component(n.name)
      if (n.type === 'EachBlock' && n.context?.type === 'Identifier') {
        const [rows, compare] = sortedBy(expr(n.expression))
        const set = this.set(rows)
        const order = compare && set && this.order(compare, set.shape)
        if (compare && set && !order) this.unknown.push(`${path}:${line()}  the order of ${set.name}`)
        if (set) {
          const inner: Row = { name: n.context.name as string, set, within: set.name, fields: [] }
          const at = this.meanings.length
          walk(n.body, inner)
          this.meanings.splice(at, 0, { kind: 'show', set: set.name, fields: inner.fields, ...(order ? { order } : {}) })
          return
        }
      }
      // What is only there some of the time is not said by a sentence that has it there always.
      const only = (what: string, x: { start: number; end: number }) => void this.unknown.push(`${path}:${line()}  {#${what} ${text.slice(x.start, x.end).replace(/\s+/g, ' ').slice(0, 80)}}`)
      if (n.type === 'EachBlock') return only('each', n.expression)
      if (n.type === 'AwaitBlock') return only('await', n.expression)
      if (n.type === 'IfBlock') {
        if (!row && text.slice(n.test.start, n.test.end) === '$refusal') return
        const set = row && !n.alternate ? this.isIn(expr(n.test), row.name) : undefined
        return set ? walk(n.consequent, { ...row!, within: set.name }) : only('if', n.test)
      }
      if (n.type === 'ExpressionTag') {
        const code = source()
        if (!row) {
          // {$itemsLeft}, {$timers[0]?.minutes}, {$timers[0]?.running ? 'yes' : 'no'} or {$users.find((x) => x.id === $teams[0]?.leader)?.name}
          const live = /^\{(?:\$\w+\.find\(\(\w+\) => \w+\.id === )?\$(\w+)(?:\[0\]\??\.(\w+)(?: \? 'yes' : 'no'|\)\?\.\w+)?)?\}$/.exec(code)
          const table = live && this.tables.get(live[1]!)
          if (live?.[2] && table && this.singles.has(table.plural)) this.meanings.push({ kind: 'value', field: table.codeNames.get(live[2]) ?? live[2], set: table.plural })
          else if (live && this.numbers.has(live[1]!)) this.meanings.push({ kind: 'tell', number: this.numbers.get(live[1]!)! })
          return
        }
        const many = new RegExp(`^\\{\\$?(\\w+)\\.filter\\(\\((\\w+)\\) => \\2\\.(\\w+) === ${row.name}\\.id\\)\\.length\\}$`).exec(code)
        if (many) {
          const [id, by] = [many[1]!, many[3]!]
          const [count, shape] = this.views.has(id) ? [this.views.get(id)!.name, this.views.get(id)!.shape] : [this.tables.get(id)?.plural, this.tables.get(id)]
          if (count) return void row.fields.push({ count, by: shape!.codeNames.get(by) ?? by })
        }
        for (const [c, f] of row.set.shape.codeNames) if (new RegExp(`\\b${row.name}\\.${c}\\b`).test(code) && !row.fields.includes(f)) row.fields.push(f)
        return
      }
      if (n.type === 'RegularElement') {
        if (n.name === 'form') {
          const added = this.tables.get(/\b(\w+)\.add\(\{ \.\.\.values \}\)/.exec(text)?.[1] ?? '')
          const fields = [...source().matchAll(/bind:(?:value|checked)=\{values\.(\w+)\}/g)].map((m) => added?.codeNames.get(m[1]!) ?? m[1]!)
          if (added) this.meanings.push({ kind: 'form', thing: added.name, fields })
          else this.unknown.push(`${path}:${line()}  a form`)
          return
        }
        if (n.name === 'p' && n.fragment.nodes.length && n.fragment.nodes.every((x: any) => x.type === 'Text')) return void this.meanings.push({ kind: 'text', text: n.fragment.nodes.map((x: any) => x.data).join('').trim() })
        if (row && (n.name === 'input' || n.name === 'select')) {
          const change = attribute(n, 'onchange')
          const field = change && /\.set\(\(\w+\) => \w+\.id === \w+\.id, \{ (\w+): /.exec(text.slice(change.start, change.end))?.[1]
          if (field) this.meanings.push({ kind: 'input', set: row.within, field: row.set.shape.codeNames.get(field) ?? field })
          else this.unknown.push(`${path}:${line()}  ${source().replace(/\s+/g, ' ').slice(0, 80)}`)
          return
        }
        if (n.name === 'button') {
          const label = n.fragment.nodes.map((x: any) => (x.type === 'Text' ? x.data : '')).join('').trim()
          const value = attribute(n, 'onclick')
          const fn = value && expr(value)
          const call = fn && ts.isArrowFunction(fn) && !ts.isBlock(fn.body) ? unwrap(fn.body) : undefined
          const known = call && ts.isCallExpression(call) && isId(call.expression) ? this.buttons.get(call.expression.text) : undefined
          if (known) return known.set ? undefined : void this.meanings.push(known)
          if (!row) return void this.unknown.push(`${path}:${line()}  the "${label}" button`)
          const effects = fn && ts.isArrowFunction(fn) ? this.click(fn, row) : undefined
          if (label && effects?.length) this.meanings.push({ kind: 'button', label, set: row.within, do: effects })
          else this.unknown.push(`${path}:${line()}  the "${label}" button`)
          return
        }
      }
      // What only names or points at something is not shown.
      if (n.type === 'Attribute' && /^(id|class|for|aria-.*|data-.*)$/.test(n.name)) return
      for (const [k, v] of Object.entries(n)) if (k !== 'metadata' && k !== 'loc') walk(v, row)
    }
    walk(fragment)
  }

  /** `$activeUsers.some((x) => x.id === user.id)` */
  private isIn(e: ts.Expression, row: string): { name: string; shape: Shape } | undefined {
    if (!ts.isCallExpression(e) || !ts.isPropertyAccessExpression(e.expression) || e.expression.name.text !== 'some') return
    const set = this.set(e.expression.expression)
    const p = set && this.preds(e.arguments[0], set.shape, new Map([[row, { value: { its: 'id' }, row: set.shape }]]))
    return p?.length === 1 && canonical(p[0]) === canonical({ op: 'eq', field: 'id', value: { its: 'id' } }) ? set : undefined
  }

  /** (a, b) => b.id - a.id, or a.title.localeCompare(b.title) */
  private order(fn: ts.Expression, shape: Shape): Order | undefined {
    if (!ts.isArrowFunction(fn) || fn.parameters.length !== 2) return
    const [a, b] = fn.parameters.map((p) => p.name.getText(this.file))
    const body = ts.isBlock(fn.body) ? undefined : unwrap(fn.body)
    if (!body) return
    const part = (e: ts.Expression | undefined) => { const p = e && unwrap(e); return p && ts.isPropertyAccessExpression(p) && ts.isIdentifier(p.expression) ? [p.expression.text, p.name.text] : [] }
    const text = ts.isCallExpression(body) && ts.isPropertyAccessExpression(body.expression) && body.expression.name.text === 'localeCompare'
    const [x, f] = part(text ? ((body as ts.CallExpression).expression as ts.PropertyAccessExpression).expression : ts.isBinaryExpression(body) && body.operatorToken.kind === ts.SyntaxKind.MinusToken ? body.left : undefined)
    const [y, g] = part(text ? (body as ts.CallExpression).arguments[0] : ts.isBinaryExpression(body) ? body.right : undefined)
    if (!x) return
    if (f !== g || !((x === a && y === b) || (x === b && y === a))) return
    const by = f === 'id' ? 'id' : shape.codeNames.get(f!)
    const type = by === 'id' ? 'number' : shape.fields.find((q) => q.name === by)?.type
    if (!by || type !== (text ? 'text' : 'number') || (text && x === b)) return // z to a has no sentence
    return x === b ? { by, down: true } : { by }
  }

  private click(fn: ts.ArrowFunction, row: { name: string; set: { shape: Shape } }): Effect[] | undefined {
    const scope: Scope = new Map([[row.name, { value: { its: 'id' }, row: row.set.shape }]])
    const call = ts.isBlock(fn.body) ? undefined : unwrap(fn.body)
    if (call && ts.isCallExpression(call) && isId(call.expression)) { // removeUser(user.id)
      const d = this.doings.find((x) => x.name === (call.expression as ts.Identifier).text)
      if (d && d.ops.length && !d.unknown.length) {
        const given = new Map(d.params.map((name, i) => [name, call.arguments[i] && this.value(call.arguments[i], scope)]))
        let all = JSON.stringify(d.ops.map((o) => o.effect))
        for (const [name, value] of given) if (value) all = all.replaceAll(canonical({ its: `param:${name}` }), canonical(value))
        if (all.includes('{"its":"param:')) return
        // Follow-ups that became a "whenever" happen by themselves, so the button only starts it.
        const [main, ...rest] = JSON.parse(all) as Effect[]
        const covered = this.meanings.flatMap((m) => (m.kind === 'rule' ? m.do.map(canonical) : []))
        return [main!, ...rest.filter((e) => !covered.includes(canonical(e)))]
      }
    }
    const d = this.body('button', fn, [], fn.body, scope)
    return d.unknown.length ? undefined : d.ops.map((o) => o.effect)
  }
}

/** What a list is made from, and how it is sorted: users.toSorted(...) or [...users].sort(...) */
function sortedBy(e: ts.Expression): [ts.Expression, ts.Expression?] {
  if (!ts.isCallExpression(e) || !ts.isPropertyAccessExpression(e.expression) || !['toSorted', 'sort'].includes(e.expression.name.text) || !e.arguments[0]) return [e]
  const of = unwrap(e.expression.expression)
  const [only] = ts.isArrayLiteralExpression(of) && of.elements.length === 1 ? of.elements : []
  return [only && ts.isSpreadElement(only) ? only.expression : of, e.arguments[0]]
}

/** The opposite condition. "Not more than" has no sentence yet, so it comes back as not understood. */
const negate = (p: Pred): Pred | undefined =>
  p.op === 'in' || p.op === 'notin' ? { ...p, op: p.op === 'in' ? 'notin' : 'in' }
  : p.op === 'eq' && 'lit' in p.value && typeof p.value.lit === 'boolean' ? { ...p, value: { lit: !p.value.lit } }
  : p.op === 'eq' ? { ...p, op: 'ne' }
  : p.op === 'ne' ? { ...p, op: 'eq' }
  : undefined

/** The value that says which one a change is about, when a function is given it. */
function idOf(e: Effect): Value | undefined {
  if (e.do === 'add') return undefined
  const p = e.which.where.find((x) => x.op === 'eq' && x.field === 'id')
  return p && 'value' in p && 'its' in p.value ? p.value : undefined
}

/** Each file after the ones it uses, so that a set is known before another is made from it. */
function inOrder<T extends { path: string; file: ts.SourceFile }>(files: T[]): T[] {
  const bare = (path: string) => posix.normalize(path.replaceAll('\\', '/')).replace(/\.(ts|js|svelte)$/, '')
  const byPath = new Map(files.map((f) => [bare(f.path), f]))
  const out = new Set<T>()
  const seen = new Set<T>()
  const put = (f: T) => {
    if (seen.has(f)) return
    seen.add(f)
    for (const s of f.file.statements) if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier)) { const used = byPath.get(bare(posix.join(posix.dirname(f.path), s.moduleSpecifier.text))); if (used) put(used) }
    out.add(f)
  }
  files.forEach(put)
  return [...out]
}

function parsed(path: string, text: string, above: number): ts.SourceFile {
  const file = ts.createSourceFile(path.endsWith('.svelte') ? `${path}.ts` : path, text, ts.ScriptTarget.Latest, true)
  const [bad] = (file as unknown as { parseDiagnostics: ts.DiagnosticWithLocation[] }).parseDiagnostics
  if (bad) throw new Error(`${path}:${file.getLineAndCharacterOfPosition(bad.start).line + 1 + above} can't be read as code: ${ts.flattenDiagnosticMessageText(bad.messageText, ' ')}`)
  return file
}

function parsedPage(path: string, text: string): any {
  try { return parseSvelte(text, { modern: true }) } catch (e) {
    const { message, start } = e as Error & { start?: { line: number } }
    throw new Error(`${path}:${start?.line ?? 1} can't be read as code: ${message.split('\n')[0]}`)
  }
}

export function liftAll(sources: Source[]): Lifted {
  const l = new Lifter()
  const pages: { path: string; text: string; fragment: any }[] = []
  const scripts = sources.flatMap(({ path, text }) => {
    if (!path.endsWith('.svelte')) return [{ path, file: parsed(path, text, 0), offset: 0 }]
    const ast = parsedPage(path, text)
    pages.push({ path, text, fragment: ast.fragment })
    if (ast.module) l.unknown.push(`${path}:${text.slice(0, ast.module.start).split('\n').length}  <script module>`)
    const { start, end } = ast.instance?.content ?? { start: 0, end: 0 }
    return [{ path, file: parsed(path, text.slice(start, end), text.slice(0, start).split('\n').length - 1), offset: text.slice(0, start).split('\n').length - 1 }]
  })
  l.scripts(inOrder(scripts))
  l.conclude()
  l.markup(pages)

  const rank = ['thing', 'outside', 'single', 'source', 'one', 'me', 'view', 'number', 'rule', 'every', 'guard', 'refuse', 'never', 'atmost', 'page', 'input', 'button', 'forget']
  const place = (m: Meaning) => rank.indexOf(['head', 'show', 'text', 'tell', 'value', 'form'].includes(m.kind) || (m.kind === 'button' && !m.set) ? 'page' : m.kind)
  // Being answered from outside brings fields and limits of its own, which that one sentence says.
  const outsides = l.meanings.flatMap((m) => (m.kind === 'outside' ? [m] : []))
  const said = new Set(outsides.flatMap((o) => answerGuards(o).map(canonical)))
  l.meanings = l.meanings.filter((m) => !said.has(canonical(m))).map((m) => { const o = m.kind === 'thing' && outsides.find((x) => x.thing === m.name); return o ? { ...m, fields: m.fields.filter((f) => !answerFields(o).some((x) => x.name === f.name)) } : m })
  let meanings = l.meanings.filter((m, i) => l.meanings.findIndex((x) => canonical(x) === canonical(m)) === i).sort((a, b) => place(a) - place(b))
  const sayer = l.sayer()
  const sentences = meanings.map((m) => sayer.say(m))
  for (;;) { // a draft that can't be read back would be useless, so what can't be is only told
    try { read(sentences.join('\n')); break } catch (e) {
      if (!(e instanceof ReadError) || !e.n || e.n > sentences.length) throw e
      l.unknown.push(`${sentences[e.n - 1]}  (${e.message})`)
      sentences.splice(e.n - 1, 1)
      meanings = meanings.filter((_, i) => i !== e.n - 1)
    }
  }
  const note = (title: string, xs: string[]) => (xs.length ? `\n# ${title}\n${xs.map((x) => x.replace(/^/gm, '#   ')).join('\n#\n')}\n` : '')
  const text = `# Drafted from ${sources.map((s) => s.path).join(', ')}. This is what the code does, which may not be what was meant.\n\n${sentences.join('\n')}\n${note('The code disagrees with itself:', l.unsure)}${note('Not understood, so not included:', l.unknown)}`
  return { text, sentences, meanings, unsure: l.unsure, unknown: l.unknown }
}

export const lift = (text: string, path: string) => liftAll([{ path, text }])
