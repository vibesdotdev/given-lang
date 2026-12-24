// Reads a part that somebody drew and says what in it isn't allowed, before anything of it is run. It gets { "text": … } on its input and answers
// { "wrong": [{ "line": 3, "what": … }] }. design/parts says why each of these is so.
//
// It is a list of what may be there, not of what may not: anything that isn't known here is refused, however harmless it is. What a part can get hold
// of is what it is handed, which is plain data, and never an element, an event or a function of the page: everything else in a browser is reached
// from one of those.

import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const set = (words) => new Set(words.split(' '))

// ---- what may be there

/** What is imported from where. crossfade isn't there, as it calls what it is given with an element. */
const BRINGS = { './hands': set('thing place'), 'svelte/transition': set('fade blur fly slide scale draw'), 'svelte/easing': /^[a-z]+(In|Out|InOut)?$|^linear$/ }
/** What a browser has that only works something out: what may be asked of it, and whether it can be used as it is, as in .map(Number). */
const WORKS = {
  __proto__: null, // or `constructor` would seem to be one of them
  Math: set('abs ceil floor round trunc sign min max pow sqrt cbrt hypot sin cos tan asin acos atan atan2 log log2 log10 exp PI E SQRT2'),
  Number: set('isFinite isInteger isNaN parseFloat parseInt MAX_SAFE_INTEGER'), String: set(''), Boolean: set(''), Array: set('from isArray of'),
  Object: set('keys values entries fromEntries groupBy'), Intl: set('NumberFormat DateTimeFormat PluralRules ListFormat'), Date: set('UTC parse'),
  $state: set('raw snapshot'), $derived: set('by'), $props: set(''),
}
const PLAIN = set('undefined NaN Infinity')
const FREE = set('Number String Boolean isNaN isFinite parseInt parseFloat')
const CALLED = set('Number String Boolean isNaN isFinite parseInt parseFloat $state $derived $props')
/** From any of these, someone gets from a value to the code behind it. */
const BEHIND = set('constructor prototype __proto__ __defineGetter__ __defineSetter__ __lookupGetter__ __lookupSetter__ call apply bind caller callee arguments subscribe')
const TAGS = set('div span p ul ol li dl dt dd h3 h4 h5 h6 b strong i em small s u mark sub sup abbr code kbd time data br hr wbr table caption thead tbody tfoot tr th td colgroup col button section article header footer figure figcaption aside details summary output meter progress label svg g path circle ellipse rect line polyline polygon text tspan title desc defs linearGradient radialGradient stop clipPath mask pattern')
const SAYS = set('class id title role type tabindex lang dir hidden disabled datetime value min max low high optimum colspan rowspan span scope open start reversed xmlns viewBox preserveAspectRatio d x y x1 y1 x2 y2 cx cy r rx ry dx dy width height points transform pathLength offset fill stroke fill-rule clip-rule fill-opacity stroke-opacity stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stop-color stop-opacity opacity text-anchor dominant-baseline font-size font-weight letter-spacing gradientUnits gradientTransform patternUnits patternTransform clipPathUnits maskUnits clip-path mask vector-effect rotate textLength lengthAdjust')
/** Whatever is written after these, no browser gets anything from elsewhere for it. */
const STILL = set('left top right bottom inset width height min-width max-width min-height max-height transform translate rotate scale margin margin-left margin-right margin-top margin-bottom padding padding-left padding-right padding-top padding-bottom gap row-gap column-gap grid-column grid-row grid-area grid-column-start grid-column-end grid-row-start grid-row-end grid-template-columns grid-template-rows flex flex-basis flex-grow flex-shrink flex-direction order opacity z-index color background-color border-color font-size font-weight line-height letter-spacing text-align border-radius aspect-ratio visibility display transform-origin stroke-width stroke-dasharray stroke-dashoffset')
const REFS = set('fill stroke clip-path mask')
const ROLES = /\b(alert|alertdialog|status|log|marquee|timer|dialog|application)\b/i
/** What makes a browser get something, or reaches out of the part. */
const REACHES = /url|src\s*\(|image|import|element\s*\(|paint\s*\(|expression|behaviou?r|binding|\\|\/\//i

const FINE = set('ExpressionStatement ReturnStatement IfStatement ForStatement ForOfStatement ForInStatement BreakStatement ContinueStatement EmptyStatement SwitchStatement SwitchCase ThrowStatement ArrayExpression ObjectExpression BinaryExpression LogicalExpression ConditionalExpression SequenceExpression TemplateLiteral ChainExpression SpreadElement')
const NAMES = {
  WhileStatement: 'while', DoWhileStatement: 'do … while', NewExpression: 'new', ThisExpression: 'this', ClassDeclaration: 'a class', ClassExpression: 'a class', AwaitExpression: 'await', AwaitBlock: '{#await}', ImportExpression: 'import(…)',
  MetaProperty: 'import.meta', HtmlTag: '{@html}', DebugTag: '{@debug}', BindDirective: 'bind:', UseDirective: 'use:', OnDirective: 'on:', AnimateDirective: 'animate:', LetDirective: 'let:', SpreadAttribute: '{...spread} on an element', TaggedTemplateExpression: 'a text with a function before it',
  Component: 'another component', LabeledStatement: 'a label', TryStatement: 'try', DebuggerStatement: 'debugger', YieldExpression: 'yield', Super: 'super', TSEnumDeclaration: 'enum', TSModuleDeclaration: 'namespace', WithStatement: 'with', ExportNamedDeclaration: 'export', ExportDefaultDeclaration: 'export', ExportAllDeclaration: 'export',
}

/** Everything in this text that isn't allowed. `parse` is Svelte's own, so what is read here is what is made into a page. */
export function vet(text, parse) {
  const wrong = []
  const lineAt = (at) => text.slice(0, at ?? 0).split('\n').length
  const no = (n, what) => { const line = lineAt(n?.start); if (!wrong.some((w) => w.what === what && w.line === line)) wrong.push({ line, what }) }
  let ast
  try { ast = parse(text, { modern: true }) } catch (e) { return [{ line: e.start?.line ?? lineAt(e.position?.[0]), what: `It can't be read: ${e.message.split('\n')[0]}` }] }

  // ---- names: what each one is, where it is said
  const scope = (up) => ({ up, has: new Map() })
  const what = (s, name) => { for (let at = s; at; at = at.up) if (at.has.has(name)) return at.has.get(name) }
  const say = (s, name, is, n) => {
    // A name with a $ is something of Svelte's, or follows a store.
    if (name.startsWith('$')) no(n, `A name can't begin with $, as ${name} does.`)
    if (name in WORKS || FREE.has(name) || PLAIN.has(name)) no(n, `${name} is something else already, so nothing can be called that.`)
    s.has.set(name, is)
  }
  /** What a pattern on the left gives a name to. What it takes from is looked at too, as { constructor: c } takes that. */
  function names(p, s, is) {
    if (!p) return
    if (p.type === 'Identifier') return say(s, p.name, is, p)
    if (p.type === 'AssignmentPattern') { names(p.left, s, is); return }
    if (p.type === 'RestElement') return names(p.argument, s, is)
    if (p.type === 'ArrayPattern') return p.elements.forEach((x) => names(x, s, is))
    if (p.type === 'ObjectPattern') return p.properties.forEach((x) => (x.type === 'Property' ? names(x.value, s, is) : names(x, s, is)))
    no(p, 'A value can only be given to a plain name.')
  }
  /** What is worked out inside a pattern: the values something has when it isn't there. */
  function patterns(p, s) {
    if (!p) return
    if (p.type === 'AssignmentPattern') { patterns(p.left, s); return go(p.right, s) }
    if (p.type === 'RestElement') return patterns(p.argument, s)
    if (p.type === 'ArrayPattern') return p.elements.forEach((x) => patterns(x, s))
    if (p.type === 'ObjectPattern') for (const x of p.properties) { if (x.type === 'Property') { key(x); patterns(x.value, s) } else patterns(x, s) }
  }
  function key(p) {
    if (p.computed) return no(p, 'A name that is worked out, [like this], isn\'t allowed.')
    const name = String(p.key.name ?? p.key.value)
    if (BEHIND.has(name)) no(p, `"${name}" gets behind what it is handed.`)
  }
  /** What is declared straight in these statements is known in all of them. */
  function declared(all, s) {
    for (const n of all) {
      if (n.type === 'FunctionDeclaration') say(s, n.id.name, 'function', n)
      if (n.type === 'VariableDeclaration') for (const d of n.declarations) names(d.id, s, 'value')
    }
  }
  function run(all, up) { const s = scope(up); declared(all, s); for (const n of all) go(n, s); return s }

  // ---- code
  function go(n, s) {
    if (!n) return
    if (Array.isArray(n)) return n.forEach((x) => go(x, s))
    switch (n.type) {
      case 'Identifier': return name(n, s)
      case 'Literal': if (n.regex) no(n, 'A pattern between / / isn\'t allowed.'); return
      case 'BlockStatement': return void run(n.body, s)
      case 'VariableDeclaration':
        if (n.kind !== 'const' && n.kind !== 'let') no(n, 'Say const or let, and nothing else.')
        if (n.declare) no(n, 'declare only says that a name is there, and it isn\'t.') // it is gone when this runs, and the browser's own is used
        for (const d of n.declarations) { patterns(d.id, s); go(d.init, s) }
        return
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': {
        if (n.async || n.generator) no(n, 'A function that waits or goes on later isn\'t allowed.')
        const inner = scope(s)
        if (n.type === 'FunctionExpression' && n.id) say(inner, n.id.name, 'function', n)
        n.params.forEach((p) => names(p, inner, 'value'))
        n.params.forEach((p) => patterns(p, inner))
        return go(n.body, inner)
      }
      case 'ForStatement': case 'ForOfStatement': case 'ForInStatement': {
        if (n.await) no(n, 'for await isn\'t allowed.')
        const inner = scope(s)
        const first = n.type === 'ForStatement' ? n.init : n.left
        if (first?.type === 'VariableDeclaration') { declared([first], inner); go(first, inner) } else if (first) { if (n.type === 'ForStatement') go(first, inner); else no(first, 'Say const or let in a for.') }
        for (const x of [n.test, n.update, n.right, n.body]) go(x, inner)
        return
      }
      case 'SwitchStatement': { go(n.discriminant, s); const inner = scope(s); declared(n.cases.flatMap((c) => c.consequent), inner); for (const c of n.cases) { go(c.test, inner); go(c.consequent, inner) }; return }
      case 'Property': key(n); if (n.kind !== 'init') no(n, 'get and set aren\'t allowed.'); return go(n.value, s)
      case 'MemberExpression': return member(n, s)
      case 'CallExpression': return call(n, s)
      case 'AssignmentExpression': given(n.left, s); return go(n.right, s)
      case 'UpdateExpression': return given(n.argument, s)
      case 'UnaryExpression': if (n.operator === 'delete') no(n, 'delete isn\'t allowed.'); return go(n.argument, s)
      case 'TSAsExpression': case 'TSNonNullExpression': case 'TSSatisfiesExpression': return go(n.expression, s)
      case 'TSTypeAliasDeclaration': case 'TSInterfaceDeclaration': return // nothing of these is left when it runs
      case 'TemplateElement': return
      case 'ImportDeclaration': return no(n, 'An import can only be at the top.')
    }
    if (!FINE.has(n.type)) return no(n, `It uses ${NAMES[n.type] ?? n.type}, which isn't allowed.`)
    for (const [k, v] of Object.entries(n)) if (!NOT_CODE.has(k) && v && typeof v === 'object') go(v, s)
  }
  const NOT_CODE = set('start end loc type typeAnnotation typeArguments typeParameters metadata leadingComments trailingComments label')
  function name(n, s) {
    const is = what(s, n.name)
    if (is === 'hands') return no(n, `${n.name} is only used as {@attach ${n.name}(…)}.`)
    if (is === 'snippet') return no(n, `${n.name} is only used as {@render ${n.name}(…)}.`)
    if (is === 'transition') return no(n, `${n.name} is only used as transition:${n.name}, in:${n.name} or out:${n.name}.`)
    if (is || PLAIN.has(n.name) || FREE.has(n.name)) return
    no(n, n.name in WORKS ? `${n.name} can only be asked something, such as ${n.name}.${[...WORKS[n.name]][0] ?? '…'}.` : `It uses ${n.name}, which it isn't handed.`)
  }
  const outer = (n, s) => (n.type === 'Identifier' && !what(s, n.name) && n.name in WORKS ? n.name : undefined)
  function member(n, s) {
    const of = outer(n.object, s)
    if (n.computed) {
      if (!(n.property.type === 'Literal' && typeof n.property.value === 'number')) { no(n, 'Looking something up by a name that is worked out isn\'t allowed. Use .at(…) or .find(…).'); go(n.property, s) }
      else if (of) no(n, `${of} has nothing with a number.`)
    } else if (n.property.type !== 'Identifier') no(n, 'It uses something private.')
    else if (BEHIND.has(n.property.name)) no(n, `.${n.property.name} gets behind what it is handed.`)
    else if (of) { if (!WORKS[of].has(n.property.name)) no(n, `${of}.${n.property.name} isn't allowed.`); return }
    go(n.object, s)
  }
  function call(n, s) {
    const c = n.callee
    if (c.type === 'Super' || c.type === 'Import') no(n, 'It uses import(…), which isn\'t allowed.')
    else if (!(c.type === 'Identifier' && !what(s, c.name) && CALLED.has(c.name))) go(c, s)
    if (c.type === 'MemberExpression' && /^format(ToParts)?$/.test(c.property.name) && !n.arguments.length) no(n, 'It writes the time that it is now, which it isn\'t handed.')
    go(n.arguments, s)
  }
  /** Only a name of its own gets another value: Math.round = … would change that for the whole page, and so would a field of what it is handed. */
  function given(n, s) {
    if (n.type === 'Identifier') { if (what(s, n.name) !== 'value') no(n, `${n.name} can't be given another value.`); return }
    if (n.type === 'ArrayPattern' && n.elements.every((x) => x?.type === 'Identifier')) return n.elements.forEach((x) => given(x, s))
    no(n, 'Only a plain name can be given another value. Make a new list or a new { … } instead.')
  }

  // ---- what goes into a style
  /** Always a number, whatever it is handed. */
  function number(n, s) {
    switch (n.type) {
      case 'Literal': return typeof n.value === 'number'
      case 'UnaryExpression': return ['-', '+', '~'].includes(n.operator)
      case 'BinaryExpression': return ['-', '*', '/', '%', '**', '|', '&'].includes(n.operator) || (n.operator === '+' && number(n.left, s) && number(n.right, s))
      case 'ConditionalExpression': return number(n.consequent, s) && number(n.alternate, s)
      case 'CallExpression': return n.callee.type === 'Identifier' ? n.callee.name === 'Number' && !what(s, 'Number') : n.callee.type === 'MemberExpression' && ['Math', 'Number'].includes(outer(n.callee.object, s))
      case 'MemberExpression': return outer(n.object, s) === 'Math'
    }
    return false
  }
  /** A text that is written here, with nothing in it but numbers. */
  function still(n, s, may) {
    if (number(n, s)) return true
    if (n.type === 'Literal') return n.value === null || typeof n.value === 'boolean' || may(String(n.value))
    if (n.type === 'Identifier') return n.name === 'undefined' && !what(s, n.name)
    if (n.type === 'ConditionalExpression') return still(n.consequent, s, may) && still(n.alternate, s, may)
    return n.type === 'TemplateLiteral' && n.expressions.every((x) => number(x, s)) && may(n.quasis.map((q) => q.value.cooked).join('0'))
  }
  const quiet = (t) => !REACHES.test(t) && !/position\s*:\s*fixed|&/i.test(t)
  const quietRef = (t) => quiet(t.replace(/^\s*url\(#[\w-]+\)\s*$/, ''))
  /** The parts of an attribute: texts, and what is worked out. */
  const bits = (v) => (v === true ? [] : Array.isArray(v) ? v : [v])
  function styled(n, v, s, may, hint) {
    const all = bits(v)
    if (all.length === 1 && all[0].type === 'ExpressionTag') { if (!still(all[0].expression, s, may)) no(n, hint) }
    else {
      if (!all.every((b) => b.type === 'Text' || number(b.expression, s))) no(n, hint)
      if (!may(all.map((b) => (b.type === 'Text' ? b.data : '0')).join(''))) no(n, hint)
    }
  }
  const NUMBERS = 'What is worked out in a style has to be a number: write {Number(…)}, or use class: or style:left={…} and the like.'

  // ---- the page
  function markup(n, s) {
    if (!n) return
    if (n.type === 'Fragment') {
      const inner = scope(s)
      for (const x of n.nodes) { if (x.type === 'SnippetBlock') say(inner, x.expression.name, 'snippet', x); if (x.type === 'ConstTag') for (const d of x.declaration.declarations) names(d.id, inner, 'value') }
      return n.nodes.forEach((x) => markup(x, inner))
    }
    switch (n.type) {
      case 'Text': case 'Comment': return
      case 'ExpressionTag': return go(n.expression, s)
      case 'ConstTag': return go(n.declaration, s)
      case 'IfBlock': go(n.test, s); markup(n.consequent, s); return markup(n.alternate, s)
      case 'KeyBlock': go(n.expression, s); return markup(n.fragment, s)
      case 'EachBlock': {
        go(n.expression, s)
        const inner = scope(s)
        names(n.context, inner, 'value')
        if (n.index) say(inner, n.index, 'value', n)
        patterns(n.context, inner)
        go(n.key, inner)
        markup(n.body, inner)
        return markup(n.fallback, s)
      }
      case 'SnippetBlock': { const inner = scope(s); n.parameters.forEach((p) => names(p, inner, 'value')); n.parameters.forEach((p) => patterns(p, inner)); return markup(n.body, inner) }
      // Any other function would be called with an element of the page.
      case 'RenderTag': {
        const c = n.expression.type === 'ChainExpression' ? n.expression.expression : n.expression
        if (c.type !== 'CallExpression' || c.callee.type !== 'Identifier' || what(s, c.callee.name) !== 'snippet') return no(n, '{@render …} is only for a {#snippet} of this file.')
        return go(c.arguments, s)
      }
      case 'TitleElement': case 'RegularElement': return element(n, s)
    }
    no(n, n.type.startsWith('Svelte') || n.type === 'SlotElement' ? `<${n.name}> isn't allowed.` : `It uses ${NAMES[n.type] ?? n.type}, which isn't allowed.`)
  }
  function element(n, s) {
    if (!TAGS.has(n.name)) no(n, `<${n.name}> isn't allowed.`)
    for (const a of n.attributes) attribute(a, s)
    markup(n.fragment, s)
  }
  function attribute(a, s) {
    switch (a.type) {
      case 'AttachTag': {
        const c = a.expression
        if (c.type !== 'CallExpression' || c.callee.type !== 'Identifier' || what(s, c.callee.name) !== 'hands') return no(a, '{@attach …} is only for thing(…) and place(…).')
        return go(c.arguments, s)
      }
      case 'ClassDirective': return go(a.expression, s)
      case 'StyleDirective':
        if (a.value === true) return no(a, `Say what style:${a.name} should be.`)
        for (const b of bits(a.value)) if (b.type === 'ExpressionTag') go(b.expression, s)
        if (!STILL.has(a.name)) styled(a, a.value, s, quiet, `style:${a.name} can only be a number, or a text that is written here.`)
        return
      case 'TransitionDirective': {
        if (what(s, a.name) !== 'transition') no(a, `${a.intro && a.outro ? 'transition' : a.intro ? 'in' : 'out'}:${a.name} is not one of svelte/transition.`)
        // These become a style too.
        const e = a.expression
        if (!e) return
        if (e.type !== 'ObjectExpression') return no(a, 'How something comes and goes is said right there: { duration: 200 }.')
        for (const p of e.properties) if (p.type !== 'Property' || p.computed || !(number(p.value, s) || (p.key.name === 'easing' && p.value.type === 'Identifier' && what(s, p.value.name) === 'easing'))) no(a, 'How something comes and goes can only be said in numbers, with an easing of svelte/easing.')
        return go(e, s)
      }
      case 'Attribute': break
      default: return no(a, `It uses ${NAMES[a.type] ?? a.type}, which isn't allowed.`)
    }
    for (const b of bits(a.value)) if (b.type === 'ExpressionTag' && a.name !== 'onclick') go(b.expression, s)
    const all = bits(a.value)
    const plain = all.every((b) => b.type === 'Text') ? all.map((b) => b.data).join('') : undefined
    if (a.name === 'onclick') {
      const f = all.length === 1 && all[0].type === 'ExpressionTag' ? all[0].expression : undefined
      if (f?.type !== 'ArrowFunctionExpression' || f.params.length) return no(a, 'An onclick is written there, without anything between the brackets: onclick={() => …}.')
      return go(f, s)
    }
    if (a.name === 'style') return styled(a, a.value, s, quiet, plain === undefined ? NUMBERS : 'A style can\'t get anything from elsewhere, or be fixed to the screen.')
    if (REFS.has(a.name)) return styled(a, a.value, s, quietRef, `${a.name} can only be a number, or a text that is written here.`)
    if (a.name === 'role') { if (plain === undefined || ROLES.test(plain)) no(a, 'This role isn\'t for a part, as the page itself says when something is refused.'); return }
    if (a.name.startsWith('data-given') || a.name === 'aria-live' || a.name === 'aria-pressed') return no(a, `${a.name} is not for a part to say.`)
    if (!SAYS.has(a.name) && !/^(aria|data)-[a-z-]+$/.test(a.name)) no(a, `The attribute ${a.name} isn't allowed.`)
  }

  // ---- all of it
  if (ast.options) no(ast.options, '<svelte:options> isn\'t allowed.')
  if (ast.module) no(ast.module, 'A <script module> isn\'t allowed.')
  const top = scope()
  const code = ast.instance?.content.body ?? []
  for (const a of ast.instance?.attributes ?? []) if (a.name !== 'lang' || bits(a.value).some((b) => b.data !== 'ts')) no(ast.instance, `<script ${a.name}> isn't allowed.`)
  for (const n of code) if (n.type === 'ImportDeclaration') {
    const from = n.source.value
    const known = Object.hasOwn(BRINGS, from) ? BRINGS[from] : undefined
    if (!known || !n.specifiers.length || n.importKind === 'type' || n.attributes?.length) { no(n, `It brings in "${from}". Only thing and place from './hands', svelte/transition and svelte/easing are there.`); continue }
    for (const x of n.specifiers) {
      const name = x.imported?.name
      if (x.type !== 'ImportSpecifier' || !name || !(known instanceof RegExp ? known.test(name) : known.has(name))) { no(n, `It brings in ${name ?? 'all'} from "${from}", which isn't allowed.`); continue }
      say(top, x.local.name, from === './hands' ? 'hands' : from === 'svelte/easing' ? 'easing' : 'transition', x)
    }
  }
  const rest = code.filter((n) => n.type !== 'ImportDeclaration')
  declared(rest, top)
  for (const n of ast.fragment.nodes) if (n.type === 'SnippetBlock') say(top, n.expression.name, 'snippet', n)
  for (const n of rest) go(n, top)
  markup(ast.fragment, top)
  if (ast.css) {
    if (ast.css.attributes?.length) no(ast.css, '<style> can\'t have anything else in its tag.')
    const css = ast.css.content.styles.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    const bad = [[/url|src\s*\(|image|@import|element\s*\(|paint\s*\(|expression|behaviou?r\s*:|binding/i, 'A style can\'t get anything from elsewhere.'], [/\\/, 'A \\ in a style isn\'t allowed.'], [/:global|:root|:host|::view-transition|-global-/i, 'A style is only for this part.'], [/@(?!media\b|container\b|supports\b|keyframes\b|starting-style\b)[\w-]+/i, 'This @ rule isn\'t allowed.'],
      [/position\s*:[^;}]*fixed/i, 'Nothing is fixed to the screen.'], [/(?<![-\w])content\s*:(?!\s*((["'])\2|none|normal)\s*([;}!]|$))/i, 'What is written in a style is read by nobody but who sees it, so content can only be \'\'.'], [/-security|user-modify/i, 'This style isn\'t allowed.']]
    for (const [r, why] of bad) { const at = css.search(r); if (at >= 0) no({ start: ast.css.content.start + at }, why) }
  }
  return wrong.sort((a, b) => a.line - b.line)
}

// ---- run by itself

/** Svelte's compiler, where this was started or else among what is installed for everyone. */
function compiler() {
  const near = []
  for (const from of [process.cwd(), dirname(fileURLToPath(import.meta.url))]) for (let at = from; ; at = dirname(at)) { near.push(join(at, 'node_modules')); if (at === dirname(at)) break }
  const all = [...near, ...(process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p), join(dirname(process.execPath), '../lib/node_modules')]
  const at = all.map((p) => join(p, 'svelte')).find((p) => existsSync(join(p, 'package.json')))
  if (!at) throw new Error('Reading a part in Svelte needs Svelte: npm install svelte')
  return createRequire(join(at, 'package.json'))(join(at, 'compiler/index.js'))
}
export const read = (text) => vet(text, compiler().parse)
if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) process.stdout.write(JSON.stringify({ wrong: read(JSON.parse(readFileSync(0, 'utf8')).text) }))
