# A prototype: is each promise true for any number of things? pip install z3-solver; python3 prove.py FILE.json (from `given core`)
# Unbounded: ids range over all whole numbers, and a set is whatever satisfies its sentence.
import json, sys, time, threading
from z3 import *
set_param('smt.random_seed', 1)

class No(Exception): pass  # something this can't put to the solver exactly
core = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else None
TL = int(sys.argv[2]) if len(sys.argv) > 2 else 5000
THINGS = {t['set']: t for t in core['things']}
VIEWS = {s['name']: s for s in core['sets']}
import os
FIXED = not os.environ.get('LOOSE')
count = [0]
def new(n): count[0] += 1; return f'{n}!{count[0]}'

# ---- values: whole numbers are Int; text, dates and choices are Real, as only their order and sameness matter
texts = {''}
def walk(x):
    if isinstance(x, dict):
        if x.get('op') == 'text': texts.add(x['value'])
        for k, v in x.items():
            if k in ('blank', 'options', 'start'):
                for y in (v if isinstance(v, list) else v.values() if isinstance(v, dict) else [v]):
                    if isinstance(y, str): texts.add(y)
            walk(v)
    elif isinstance(x, list): [walk(y) for y in x]
walk(core)
CODE = {t: RealVal(i) for i, t in enumerate(sorted(texts))}
def kind(set_, f):
    if f == 'id': return 'ref'
    return next(x for x in THINGS[set_]['fields'] if x['name'] == f)['type']
SORT = {'flag': BoolSort(), 'number': IntSort(), 'ref': IntSort(), 'text': RealSort(), 'date': RealSort(), 'choice': RealSort()}
def lit(v): return BoolVal(v) if isinstance(v, bool) else IntVal(v) if isinstance(v, int) else CODE[v]
def base(s):
    while s in VIEWS: s = VIEWS[s]['of']
    return s

# ---- a state: who is alive, and each field, as functions of an id
class State:
    def __init__(s, alive, fields): s.alive, s.fields = alive, fields
    def but(s, set_, alive=None, **k):
        a, f = dict(s.alive), {x: dict(y) for x, y in s.fields.items()}
        if alive: a[set_] = alive
        for n, g in k.get('fields', {}).items(): f[set_][n] = g
        return State(a, f)
def anything(tag):
    a, f = {}, {}
    for n, t in THINGS.items():
        a[n] = Function(new(f'{tag}.{n}'), IntSort(), BoolSort())
        f[n] = {x['name']: Function(new(f'{tag}.{n}.{x["name"]}'), IntSort(), SORT[x['type']]) for x in t['fields']}
    return State(a, f)
def typed(set_, field, v):
    t = next(x for x in THINGS[set_]['fields'] if x['name'] == field)
    return Or([v == CODE[o] for o in t['options']]) if t['type'] == 'choice' else v >= 0 if t['type'] in ('text', 'date') else BoolVal(True)

class Row:  # which set, which id, and the state it is seen in (the one a sentence is about is seen as it was)
    def __init__(s, set_, id_, st, there=None): s.set, s.id, s.st, s.there = set_, id_, st, there if there is not None else BoolVal(True)

T = BoolVal(True)
ME = Int('me')
def inside(st, name, id_, me=True):
    if name in THINGS: return st.alive[name](id_)
    v = VIEWS[name]
    return And(inside(st, v['of'], id_), truth(v['where'], st, {'row': Row(base(name), id_, st)}))
def truth(e, st, env):
    d, v = value(e, st, env)
    return And(d, v)
FLIP = {'eq': lambda a, b: a == b, 'ne': lambda a, b: a != b, 'gt': lambda a, b: a > b, 'lt': lambda a, b: a < b, 'ge': lambda a, b: a >= b, 'le': lambda a, b: a <= b}
def row_of(e, st, env):
    if e['op'] == 'var':
        if e['name'] == 'me' and 'me' not in env: return Row(core['me'], ME, st, st.alive[core['me']](ME))
        return env[e['name']]
    if e['op'] == 'find':
        d, i = value(e['id'], st, env)
        return Row(base(e['set']), i, st, And(d, inside(st, e['set'], i)))
    raise No(e['op'])
def atleast(n, e, st, env):
    if n <= 0: return T
    xs = [Int(new('c')) for _ in range(n)]
    each = [And(inside(st, e['set'], x), truth(e['where'], st, {**env, e['as']: Row(base(e['set']), x, st)})) for x in xs]
    return Exists(xs, And(*each, *([Distinct(*xs)] if n > 1 else [])))
def value(e, st, env):
    """(is it anything, what is it)"""
    op = e['op']
    if op in ('flag', 'number', 'text'): return T, lit(e['value'])
    if op == 'get':
        r = row_of(e['of'], st, env)
        return r.there, r.id if e['field'] == 'id' else r.st.fields[r.set][e['field']](r.id)
    if op in ('and', 'or'):
        xs = [truth(x, st, env) for x in e['of']]
        return T, And(*xs) if op == 'and' else Or(*xs)
    if op == 'not': return T, Not(truth(e['of'], st, env))
    if op == 'some':
        x = Int(new('s'))
        return T, Exists([x], And(inside(st, e['set'], x), truth(e['where'], st, {**env, e['as']: Row(base(e['set']), x, st)})))
    if op == 'count':
        # How many there are is not something the solver knows, so it may be any number. What is shown holds for all of them.
        free = [r.id for r in env.values()] + [ME]
        n = Function(new('count'), *[IntSort()] * len(free), IntSort())(*free)
        loose.append(1)
        return T, If(n >= 0, n, 0)
    if op == 'else':
        d, a = value(e['a'], st, env); d2, b = value(e['b'], st, env)
        return Or(d, d2), If(d, a, b)
    if op == 'divides':
        d, a = value(e['of'], st, env)
        return T, And(d, a % e['by'] == 0)
    if op in FLIP:
        a, b, o = e['a'], e['b'], op
        if b['op'] == 'count': a, b, o = b, a, {'gt': 'lt', 'lt': 'gt', 'ge': 'le', 'le': 'ge'}.get(o, o)
        if a['op'] == 'count' and b['op'] == 'number' and b['value'] < 8:
            k = b['value']; q = lambda n: atleast(n, a, st, env)
            return T, {'gt': lambda: q(k + 1), 'ge': lambda: q(k), 'lt': lambda: Not(q(k)), 'le': lambda: Not(q(k + 1)), 'eq': lambda: And(q(k), Not(q(k + 1))), 'ne': lambda: Not(And(q(k), Not(q(k + 1))))}[o]()
        (d, x), (d2, y) = value(e['a'], st, env), value(e['b'], st, env)
        return T, And(d, d2, FLIP[op](x, y))
    d, a = value(e['a'], st, env); d2, b = value(e['b'], st, env)
    return And(d, d2), a + b if op == 'plus' else a - b if op == 'minus' else a * b
loose = []

def holds(wrong, st):  # nobody is wrong
    x = Int(new('w'))
    return ForAll([x], Not(And(inside(st, wrong['set'], x), truth(wrong['where'], st, {'row': Row(base(wrong['set']), x, st)}))))

# ---- what sentences read and write, to know when the order of doing them can't matter
def reads(e, out):
    if isinstance(e, dict):
        if e.get('op') == 'get': out.add(e['field'])
        if e.get('op') in ('some', 'count', 'find'): out.add('#' + base(e['set'])); [reads(v['where'], out) for n, v in VIEWS.items() if e['set'] == n]
        [reads(v, out) for v in e.values()]
    elif isinstance(e, list): [reads(v, out) for v in e]
    return out
def own(e):  # only about the row itself, what is asked about, or who asks
    return not any(x.startswith('#') for x in reads(e, set()))

class Run:
    """One change and all it sets off. `know` is what is so along the way."""
    def __init__(s, st): s.st, s.know = st, []
    def guard(s, act, set_, id_, field, st, env):
        for g in core['guards']:
            if g['act'] == act and g['set'] == set_ and ('field' not in g or g['field'] == field):
                yield truth(g['when'], st, {'row': Row(set_, id_, st)})
    def add(s, set_, vals, many=None):
        """vals: field -> value. many = (who, d): one for each d for which who(d)."""
        st = s.st
        if many is None:
            i = Int(new('new')); s.know += [Not(st.alive[set_](i)), i > 0]
            s.st = st.but(set_, alive=lambda r: Or(st.alive[set_](r), r == i), fields={f: (lambda r, f=f, v=v: If(r == i, v, st.fields[set_][f](r))) for f, v in vals(None).items()})
            s.know += list(Run.guard(s, 'add', set_, i, None, State(st.alive, s.st.fields), {}))
            return i
        who = many
        src, isnew, made = Function(new('src'), IntSort(), IntSort()), Function(new('isnew'), IntSort(), BoolSort()), Function(new('made'), IntSort(), IntSort())
        d, r = Ints(f'{new("d")} {new("r")}')
        s.know += [ForAll([d], Implies(who(d), And(isnew(made(d)), src(made(d)) == d)), patterns=[made(d)]), ForAll([r], Implies(isnew(r), And(who(src(r)), made(src(r)) == r, Not(st.alive[set_](r)), r > 0)))]
        # every one of them gets one
        s.know += [ForAll([d], Implies(who(d), isnew(made(d))))]
        s.st = st.but(set_, alive=lambda x: Or(st.alive[set_](x), isnew(x)), fields={f: (lambda x, f=f: If(isnew(x), vals(src(x))[f], st.fields[set_][f](x))) for f in vals(r)})
        now = s.st
        for g in core['guards']:
            if g['act'] == 'add' and g['set'] == set_ and own(g['when']):
                s.know.append(ForAll([r], Implies(isnew(r), truth(g['when'], st, {'row': Row(set_, r, now)}))))
    def remove(s, set_, which, one=False):
        st = s.st; r = Int(new('r'))
        for g in core['guards']:
            if g['act'] == 'remove' and g['set'] == set_ and (one or own(g['when'])):
                s.know.append(ForAll([r], Implies(And(st.alive[set_](r), which(r)), truth(g['when'], st, {'row': Row(set_, r, st)}))))
        s.st = st.but(set_, alive=lambda x: And(st.alive[set_](x), Not(which(x))))
    def set(s, set_, field, which, val, one=False):
        st = s.st; r = Int(new('r')); old = st.fields[set_][field]
        for g in core['guards']:
            if g['act'] == 'change' and g['set'] == set_ and g.get('field', field) == field and (one or own(g['when'])):
                s.know.append(ForAll([r], Implies(And(st.alive[set_](r), which(r), val(r) != old(r)), truth(g['when'], st, {'row': Row(set_, r, st)}))))
        s.st = st.but(set_, fields={field: lambda x: If(which(x), val(x), old(x))})

    def effect(s, e, it, many=None):
        """`it` makes the row this is about, from a d when there are many of them; many(d) says for which."""
        st = s.st
        env = lambda d, **k: {**({'it': it(d)} if it else {}), **k}
        if e['do'] == 'add':
            T_ = THINGS[e['set']]
            if 'each' in e:
                if many: raise No('many times many')
                who = lambda d: inside(st, e['each'], d)
            else: who = many
            def vals(d):
                out = {}
                for f in T_['fields']:
                    w = next((x for x in e['with'] if x['field'] == f['name']), None)
                    if not w: out[f['name']] = lit(f['blank']); continue
                    k = env(None if 'each' in e else d)
                    if 'each' in e: k['row'] = Row(base(e['each']), d, st)
                    dd, v = value(w['value'], st, k)
                    out[f['name']] = If(dd, v, lit(f['blank']))
                return out
            return s.add(e['set'], vals, who)
        set_ = base(e['which']['set'])
        match = lambda r, d: And(inside(st, e['which']['set'], r), truth(e['which']['where'], st, env(d, row=Row(set_, r, st))))
        if e['do'] == 'remove':
            if not many: return s.remove(set_, lambda r: match(r, None))
            d = Int(new('d')); return s.remove(set_, lambda r: Exists([d], And(many(d), match(r, d))))
        calc = lambda r, d: value(e['value'], st, env(d, row=Row(set_, r, st)))
        if not many: return s.set(set_, e['field'], lambda r: And(match(r, None), calc(r, None)[0]), lambda r: calc(r, None)[1])
        own_field = {'op': 'get', 'field': e['field'], 'of': {'op': 'var', 'name': 'row'}}
        if json.dumps(own_field) in json.dumps(e['value']): raise No('several amounts added to one thing')
        # Whichever comes last decides, so it is what one of them says.
        got = Function(new('got'), IntSort(), SORT[kind(set_, e['field'])]); d, r = Ints(f'{new("d")} {new("r")}')
        hit = lambda r: Exists([d], And(many(d), match(r, d), calc(r, d)[0]))
        s.know.append(ForAll([r], Implies(hit(r), Exists([d], And(many(d), match(r, d), calc(r, d)[0], got(r) == calc(r, d)[1])))))
        s.set(set_, e['field'], hit, lambda r: got(r))

    def settle(s, before, known):
        prev = before
        for turn in range(8):
            at = s.st
            dues = []
            for rule in core['rules']:
                S = base(rule['which']['set'])
                member = lambda st, x, rule=rule, S=S: And(inside(st, rule['which']['set'], x), truth(rule['which']['where'], st, {'row': Row(S, x, st)}))
                a, b = (at, prev) if rule['on'] == 'added' else (prev, at)
                due = lambda x, member=member, a=a, b=b: And(member(a, x), Not(member(b, x)))
                x, y = Ints(f'{new("x")} {new("y")}')
                if ask(known + s.know + [due(x)]) == unsat: continue
                only = ask(known + s.know + [due(x), due(y), x != y]) == unsat
                dues.append((rule, S, due, a, only))
            if not dues: return turn
            for x in dues: s.happens(*x)
            prev = at
        raise No('it may never finish')
    def happens(s, rule, S, due, seen, only): # a call of its own, as what is written here is worked out later
        it = lambda d, S=S, seen=seen: Row(S, d, seen)
        if only:
            d, there = Int(new('one')), Bool(new('there')); x = Int(new('x'))
            s.know += [Implies(there, due(d)), Implies(Not(there), ForAll([x], Not(due(x)))), ForAll([x], Implies(due(x), x == d))]
            go = And(there, truth(rule['if'], s.st, {'it': it(d)}))
            s.when(go, lambda: [s.effect(e, lambda _: it(d)) for e in rule['do']])
        else:
            r = set(); [reads(x, r) for x in [rule['if']] + [e.get('which', {}).get('where', {}) for e in rule['do']] + [e.get('value', {}) for e in rule['do']] + [e.get('with', []) for e in rule['do']]]
            w = {e['field'] if e['do'] == 'set' else '#' + base(e['set'] if e['do'] == 'add' else e['which']['set']) for e in rule['do']}
            if r & w or len(rule['do']) > 1: raise No(f"the order statement {rule['n']} is done in could matter")
            st = s.st
            many = lambda d: And(due(d), truth(rule['if'], st, {'it': it(d)}))
            for e in rule['do']: s.effect(e, it, many)
    def when(s, go, body):
        old, know = s.st, s.know
        s.know = []; body(); did = s.know
        s.know = know + [Implies(go, k) for k in did]
        n = s.st
        s.st = State({k: (lambda x, k=k: If(go, n.alive[k](x), old.alive[k](x))) for k in old.alive}, {k: {f: (lambda x, k=k, f=f: If(go, n.fields[k][f](x), old.fields[k][f](x))) for f in old.fields[k]} for k in old.fields})

asked = [0, 0.0]
def ask(facts, ms=None):
    s = Solver(); s.set('timeout', ms or TL); s.add(*facts)
    t = time.time(); r = s.check(); asked[0] += 1; asked[1] += time.time() - t
    return r

# ---- every change there can be
def actions():
    for name, t in THINGS.items():
        def add(run, name=name, t=t):
            vals = {f['name']: Const(new(f['name']), SORT[f['type']]) for f in t['fields']}
            run.know += [typed(name, f, v) for f, v in vals.items()] + [run.st.alive[f['to']](vals[f['name']]) for f in t['fields'] if f['type'] == 'ref']
            run.add(name, lambda _: vals)
        def remove(run, name=name):
            i = Int(new('gone')); run.know.append(run.st.alive[name](i)); run.remove(name, lambda r: r == i, True)
        if 'start' not in t: yield f'add a {t["name"]}', add; yield f'remove a {t["name"]}', remove
        out = next((o for o in core['outsides'] if o['set'] == name), None)
        inside_only = {'answer', *out['gives']} if out else set()
        for f in t['fields']:
            if f['name'] in inside_only: continue
            if FIXED and (f['type'] == 'ref' or out): continue  # as the checker has it: these are settled when it is made
            def change(run, name=name, f=f):
                i, v = Int(new('it')), Const(new('v'), SORT[f['type']])
                run.know += [run.st.alive[name](i), typed(name, f['name'], v)] + ([run.st.alive[f['to']](v)] if f['type'] == 'ref' else [])
                run.set(name, f['name'], lambda r: r == i, lambda r: v, True)
            yield f'change a {t["name"]}\'s {f["name"]}', change
        if out:
            def answer(run, name=name, out=out):
                i = Int(new('it')); run.know.append(run.st.alive[name](i))
                for f in [*out['gives'], 'answer']:
                    v = Const(new('v'), SORT[kind(name, f)]); run.know.append(typed(name, f, v)); run.set(name, f, lambda r: r == i, lambda r, v=v: v, True)
            yield f'answer a {t["name"]}', answer
    for b in core['buttons']:
        def press(run, b=b):
            if 'set' in b:
                i = Int(new('it')); st = run.st; run.know.append(inside(st, b['set'], i)); it = lambda _: Row(base(b['set']), i, st)
            else: it = None
            for e in b['do']: run.effect(e, it)
        yield f'press "{b["label"]}"', press
    for e in core['everys']: yield f'statement {e["n"]} comes round', lambda run, e=e: [run.effect(x, None) for x in e['do']]
    if not all(t['kept'] for t in core['things']):
        yield 'restart', None

def restart(st):
    out = st
    for n, t in THINGS.items():
        if not t['kept']:
            s = t.get('start')
            out = out.but(n, alive=(lambda r: r == 1) if s else (lambda r: BoolVal(False)), fields={f: (lambda r, v=v: lit(v)) for f, v in (s or {}).items()})
    return out

goals = [{'n': p['n'], 'says': p['says'], 'wrong': p['wrong'], 'why': 'implied' if p.get('implied') else 'promise'} for p in core['promises']]
goals += [{'n': r['n'], 'says': r['says'], 'wrong': r['wrong'], 'why': 'refuse'} for r in core['refuses']]
# Guesses that may help the rest: that what a guard asks when something is added stays so. One that doesn't is thrown out.
for g in core['guards']:
    if g['act'] == 'add' and "'me'" not in str(g['when']):
        parts = g['when']['of'] if g['when']['op'] == 'and' else [g['when']]
        goals += [{'n': g['n'], 'says': 'always: ' + g['says'], 'wrong': {'set': g['set'], 'where': {'op': 'not', 'of': p}}, 'why': 'guess'} for p in parts]

def main():
    t0 = time.time()
    start = State({n: (lambda r, s='start' in t: r == 1 if s else BoolVal(False)) for n, t in THINGS.items()}, {n: {f['name']: (lambda r, v=t.get('start', {}).get(f['name'], f['blank']): lit(v)) for f in t['fields']} for n, t in THINGS.items()})
    live = []
    for g in goals:
        if ask([Not(holds(g['wrong'], start))]) == unsat: live.append(g)
        elif g['why'] != 'guess': print('NOT AT FIRST', g['says'])
    # What is assumed has to be shown as well, so whatever fails is dropped and the rest is shown again without it.
    whys = {}; vacuous = []
    while True:
        lost = []; vacuous = []
        x = Int(new('t'))
        for name, act in actions():
            st = anything('was')
            types = [ForAll([x], And(*([Implies(st.alive[n](x), And(x > 0, *[typed(n, f['name'], st.fields[n][f['name']](x)) for f in t['fields']], *([x == 1] if 'start' in t else [])))]))) for n, t in THINGS.items()]
            types += [st.alive[n](1) for n, t in THINGS.items() if 'start' in t]
            known = types + [holds(g['wrong'], st) for g in live]
            run = Run(st)
            try:
                if act: act(run); run.settle(st, known); after = run.st
                else: after = restart(st)
            except No as e:
                for g in live: whys.setdefault(id(g), f'{name}: {e}')
                lost = list(live); break
            if act and ask(known + run.know, 1000) == unsat: vacuous.append(name)
            refused = [holds(r['wrong'], after) for r in core['refuses']] if act and all(any(g['n'] == r['n'] and g['why'] == 'refuse' for g in live) for r in core['refuses']) else []
            for g in live:
                if g in lost or (g['why'] == 'refuse' and refused): continue
                r = ask(known + run.know + refused + [Not(holds(g['wrong'], after))])
                if r != unsat: lost.append(g); whys[id(g)] = f'{name} ({"could break it" if r == sat else "no answer"})'
        if not lost: break
        live = [g for g in live if g not in lost]
        if not live: break
    if 'found' in core:
        real = [g for g in goals if g['why'] != 'guess']
        for g, found in zip(real, core['found']):
            print(('BAD ' if g in live and found != 'holds' else 'both' if g in live else 'none' if found != 'holds' else 'less'), sys.argv[1].split('/')[-1], found, g['says'][:90], '' if g in live else whys.get(id(g), ''))
        if vacuous: print('BAD vacuous', sys.argv[1], vacuous)
        return
    for g in goals:
        if g['why'] != 'guess': print('PROVED' if g in live else 'not   ', g['why'].ljust(8), g['says'][:110], '' if g in live else '| ' + whys.get(id(g), ''))
    if vacuous: print('CAN NEVER HAPPEN', set(vacuous))
    print(f'{len([g for g in live if g["why"] == "guess"])} guesses helped, {asked[0]} questions, {time.time() - t0:.1f} s')
sys.setrecursionlimit(1000000); threading.stack_size(512 << 20); run_ = threading.Thread(target=main); run_.start(); run_.join()
