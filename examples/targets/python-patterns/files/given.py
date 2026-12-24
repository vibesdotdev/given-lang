"""How things change. The same for every program; what this one does is in app.py."""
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
def divides(a, by): return a is not None and a % by == 0


class Now:
    """Everything there is, at one moment."""
    def __init__(self, app, rows, me=0): self.app, self.rows, self.who, self.gone = app, rows, me, {s: [] for s in rows}
    def copy(self):
        now = Now(self.app, copy.deepcopy(self.rows), self.who)
        now.gone = {s: [*ids] for s, ids in self.gone.items()}
        return now
    def has(self, set, value, by="id"): return any(r[by] == value for r in self.all(set))
    def find(self, set, id): return next((r for r in self.all(set) if r["id"] == id), None)
    @property
    def me(self): return self.find(self.app.ME, self.who) if self.app.ME and self.who else None
    def all(self, set):
        if set in self.rows: return self.rows[set]
        of, where = self.app.SETS[set]
        return where(self, self.all(of))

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
        self.now = Now(self, {s: [{"id": 1, **self.BLANK[s], **self.ONE[s]}] if s in self.ONE else [] for s in self.BLANK})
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
