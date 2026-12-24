#!/usr/bin/env python3
"""A target for Given that is not part of Given: it makes Python.

    given build app.given --to examples/targets/python

It reads one message from its input and writes one answer. blood/build.blood says what they are, and DESIGN.md
what is in a program. Everything it knows about a program is in the message."""
import importlib.util, itertools, json, os, re, sys

RUNTIME = '''"""How things change. The same for every program; what this one does is in app.py."""
import copy

class Refused(Exception):
    """What to tell whoever asked, and the number of the statement that said no."""
    def __init__(self, why, statement=None): super().__init__(why); self.statement = statement

def get(x, field): return None if x is None else x[field]
def known(*xs): return None not in xs
def eq(a, b): return known(a, b) and a == b
def ne(a, b): return known(a, b) and a != b
def gt(a, b): return known(a, b) and a > b
def lt(a, b): return known(a, b) and a < b
def ge(a, b): return known(a, b) and a >= b
def le(a, b): return known(a, b) and a <= b
def plus(a, b): return a + b if known(a, b) else None
def minus(a, b): return a - b if known(a, b) else None
def times(a, b): return a * b if known(a, b) else None
def divides(by, a): return a is not None and a % by == 0
def first(a, b): return b if a is None else a


class Now:
    """Everything there is, at one moment."""
    def __init__(self, app, rows, me=0): self.app, self.rows, self.who, self.gone = app, rows, me, {s: [] for s in rows}
    def copy(self):
        now = Now(self.app, copy.deepcopy(self.rows), self.who)
        now.gone = {s: [*ids] for s, ids in self.gone.items()}
        return now
    def find(self, set, id): return next((r for r in self.all(set) if r["id"] == id), None)
    @property
    def me(self): return self.find(self.app.ME, self.who) if self.app.ME and self.who else None
    def all(self, set):
        if set in self.rows: return self.rows[set]
        of, where = self.app.SETS[set]
        return [r for r in self.all(of) if where(self, r)]

    # Every change goes through one of these three, judged by how things are just before it.
    def may(self, act, set, row, field=None):
        for a, s, f, when, n, tells in self.app.GUARDS:
            if a == act and s == set and f in (None, field) and not when(self, row): raise Refused(tells, n)
    def add(self, set, /, **values):
        row = {"id": self.app.next_id(set, self), **self.app.BLANK[set], **{k: v for k, v in values.items() if v is not None}}
        self.may("add", set, row)
        self.rows[set] = sorted([*self.rows[set], row], key=lambda r: r["id"])
    def remove(self, set, id):
        row = self.find(set, id)
        if row:
            self.may("remove", set, row)
            self.rows[set] = [r for r in self.rows[set] if r["id"] != id]
            self.gone[set].append(id)
    def set(self, set, id, /, **values):
        """One field, or several at once. Each is judged by how the row was before any of them changed."""
        row = self.find(set, id)
        new = {k: v for k, v in values.items() if row and v is not None and row[k] != v}
        if "id" in new: raise Refused("An id never changes.")
        for field in new: self.may("change", set, row, field)
        if new: row.update(new)


class App:
    """What app.py fills in: BLANK, ONE, SETS, GUARDS, WRONG, RULES and ME."""
    def __init__(self):
        self.now = Now(self, {s: [{"id": 1, **self.ONE[s]}] if s in self.ONE else [] for s in self.BLANK})
        self.last = {}
    def next_id(self, set, now): # no id is ever used again, or something new would look like what it takes the place of
        self.last[set] = max([self.last.get(set, 0), *(r["id"] for r in now.rows[set]), *now.gone[set]]) + 1
        return self.last[set]
    def sign_in(self, id): self.now.who = id

    def change(self, act):
        """Do this and everything that follows from it, or none of it."""
        before, prev, now = self.now, self.now, self.now.copy()
        act(now)
        while True:
            base = now
            due = [(rule, it) for rule in self.RULES for it in self.joined(rule, prev, base)]
            if not due: break
            now = base.copy()
            for rule, it in due: rule["do"](now, it)
            prev = base
        for wrong, n, tells in self.WRONG:
            old = [r["id"] for r in wrong(before)]
            if any(r["id"] not in old for r in wrong(now)): raise Refused(tells, n)
        if not now.me: now.who = 0
        now.gone = {s: [] for s in now.rows}
        self.now = now

    def joined(self, rule, prev, base):
        was, now = rule["which"](prev), rule["which"](base)
        if rule["on"] == "removed": was, now = now, was
        old = [r["id"] for r in was]
        return [r for r in now if r["id"] not in old]
'''

py = json.JSONEncoder(ensure_ascii=False).encode
def lit(v): return repr(v) if isinstance(v, (bool, int)) else py(v)
def ident(name): return re.sub(r"\W+", "_", name).strip("_")

def expr(e, names):
    op, go = e["op"], lambda x: expr(x, names)
    if op in ("flag", "number", "text"): return lit(e["value"])
    if op == "var": return "now.me" if e["name"] == "me" else names.get(e["name"], e["name"])
    if op == "get": return f'get({go(e["of"])}, {py(e["field"])})'
    if op == "find": return f'now.find({py(e["set"])}, {go(e["id"])})'
    if op == "divides": return f'divides({e["by"]}, {go(e["of"])})'
    if op == "not": return f'(not {go(e["of"])})'
    if op in ("and", "or"): return "(" + f" {op} ".join(map(go, e["of"])) + ")" if e["of"] else str(op == "and")
    if op == "some": return f'any({go(e["where"])} for {e["as"]} in now.all({py(e["set"])}))'
    if op == "count": return f'sum(1 for {e["as"]} in now.all({py(e["set"])}) if {go(e["where"])})'
    if op == "else": return f'first({go(e["a"])}, {go(e["b"])})'
    return f'{op}({go(e["a"])}, {go(e["b"])})'

def each(which, names, what="row"):
    return f'[{what} for row in now.all({py(which["set"])}) if {expr(which["where"], names)}]'

def effect(e, names, base):
    """An effect as lines of Python. Every amount is worked out before anything changes."""
    if e["do"] == "add":
        values = "{" + ", ".join(f'{py(w["field"])}: {expr(w["value"], names)}' for w in e["with"]) + "}"
        if "each" not in e: return [f'now.add({py(e["set"])}, **{values})']
        return [f'for values in [{values} for row in now.all({py(e["each"])})]: now.add({py(e["set"])}, **values)']
    of = py(base(e["which"]["set"]))
    if e["do"] == "remove": return [f'for id in {each(e["which"], names, 'row["id"]')}: now.remove({of}, id)']
    pair = f'(row["id"], {expr(e["value"], names)})'
    return [f'for id, value in {each(e["which"], names, pair)}: now.set({of}, id, **{{{py(e["field"])}: value}})']

def generate(p):
    made_from = {s["name"]: s["of"] for s in p["sets"]}
    def base(s):
        while s in made_from: s = made_from[s]
        return s
    out = ['"""Made from sentences, so change those instead."""', "from given import *", ""]
    def fn(name, args, says, lines):
        out.extend(["", f"def {name}({args}):", *([f"    {json.dumps(says, ensure_ascii=False)}"] if says else []), *[f"    {l}" for l in lines]])
        return name
    guards = [(g, fn(f'may_{i + 1}', "now, row", g["says"], [f'return {expr(g["when"], {})}'])) for i, g in enumerate(p["guards"])]
    refuses = p["refuses"] + [x for x in p["promises"] if x.get("implied")] # a link is always to something
    wrong = [(r, fn(f'wrong_{i + 1}', "now", r["says"], [f'return {each(r["wrong"], {})}'])) for i, r in enumerate(refuses)]
    rules = [(r, fn(f'when_{i + 1}', "now, it", r["says"], [*([f'if not {expr(r["if"], {})}: return'] if r["if"] != {"op": "and", "of": []} else []), *(l for e in r["do"] for l in effect(e, {}, base))])) for i, r in enumerate(p["rules"])]
    out += ["", "class Program(App):", f'    ME = {py(p["me"]) if "me" in p else None}', "    BLANK = {"]
    out += [f'        {py(t["set"])}: {{{", ".join(f"{py(f["name"])}: {lit(f["blank"])}" for f in t["fields"])}}},' for t in p["things"]] + ["    }", "    ONE = {"]
    out += [f'        {py(t["set"])}: {{{", ".join(f"{py(k)}: {lit(v)}" for k, v in t["start"].items())}}},' for t in p["things"] if "start" in t] + ["    }", "    SETS = {"]
    out += [f'        {py(s["name"])}: ({py(s["of"])}, lambda now, row: {expr(s["where"], {})}),' for s in p["sets"]] + ["    }", "    GUARDS = ["]
    out += [f'        ({py(g["act"])}, {py(g["set"])}, {py(g["field"]) if "field" in g else None}, {f}, {py(g["n"])}, {py(g["tells"])}),' for g, f in guards] + ["    ]"]
    out += ["    WRONG = [" + ", ".join(f'({f}, {py(r["n"])}, {py(r["tells"])})' for r, f in wrong) + "]", "    RULES = ["]
    out += [f'        {{"on": {py(r["on"])}, "which": lambda now: {each(r["which"], {})}, "do": {f}}},' for r, f in rules] + ["    ]"]
    for i, n in enumerate(p["numbers"]):
        out += ["", "    @property", f'    def {ident(n["name"])}(self):', "        now = self.now", f'        return sum({each(n, {}, expr(n["sum"], {}) if "sum" in n else "1")})']
    for i, b in enumerate(p["buttons"]):
        out += ["", f'    def press_{i}(self{", which" if "set" in b else ""}):', f'        """{b["label"]}"""', "        def act(now):"]
        if "set" in b: out += [f'            it = next((r for r in self.now.all({py(b["set"])}) if r["id"] == which), None)', "            if not it: return"]
        out += [f"            {l}" for e in b["do"] for l in effect(e, {}, base)] + ["        self.change(act)"]
    for i, x in enumerate(p["everys"]):
        out += ["", f"    def tick_{i}(self):", f'        """{x["says"]}"""', "        def act(now):", *[f"            {l}" for e in x["do"] for l in effect(e, {}, base)], "        self.change(act)"]
    texts = [x["text"] for x in p["page"] if x["kind"] == "text"]
    out += ["", 'if __name__ == "__main__":', *[f"    print({py(t)})" for t in texts], *(["    pass"] if not texts else [])]
    return [{"path": "given.py", "text": RUNTIME}, {"path": "app.py", "text": "\n".join(out) + "\n"}]

def attempt(p, folder, cases):
    sys.path.insert(0, folder)
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("app", os.path.join(folder, "app.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    app = module.Program()
    app.next_id = lambda set, now: next(i for i in itertools.count(1) if i not in now.gone[set] and all(r["id"] != i for r in now.rows[set])) # as the message says
    results = []
    for case in cases:
        app.now.rows, app.now.who = case["world"], case["me"]
        c, out = case["change"], {}
        def act(now):
            if c["do"] == "add": now.may("add", c["set"], c["row"]); now.rows[c["set"]] = sorted([*now.rows[c["set"]], c["row"]], key=lambda r: r["id"])
            elif c["do"] == "remove": now.remove(c["set"], c["id"])
            else: now.set(c["set"], c["id"], **c["with"]) # an answer changes things like anything else does
        try:
            if c["do"] == "press": getattr(app, f'press_{c["button"]}')(*([c["id"]] if "id" in c else []))
            elif c["do"] == "tick": getattr(app, f'tick_{c["every"]}')()
            else: app.change(act)
        except module.Refused as e: out["refused"] = str(e)
        out["world"] = json.loads(json.dumps(app.now.rows))
        out["sets"] = {s: [r["id"] for r in app.now.all(s)] for s in module.Program.SETS}
        out["numbers"] = {n["name"]: getattr(app, ident(n["name"])) for n in p["numbers"]}
        results.append(out)
    return results

message = json.load(sys.stdin)
if message["program"]["given"] != 3: sys.exit("This target knows version 3 of the published form.")
json.dump({"files": generate(message["program"])} if message["ask"] == "generate" else {"results": attempt(message["program"], message["dir"], message["cases"])}, sys.stdout)
