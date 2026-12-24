"""What a program does, worked out a second time, from what DESIGN.md says about the published form and nothing else. Nothing here is
shared with what is in blood/, so a mistake has to be made twice to go unseen. It knows nothing of finding every situation: it wanders.

It reads {"program", "seed", "steps", "most", "strict"} and answers {"cases": [{"world", "me", "change", "came"}], "broken": {says: how it
got there}}. A walk starts again now and then, and never goes on from more than `most` of anything. A program refuses what would leave
something that belongs to nothing. If not `strict` it is let through, and the program may stop and start again: that is how a check
finds out that nothing in the sentences sees to it."""
import calendar, copy, datetime, itertools, json, random, sys

class Refused(Exception): pass
class Endless(Exception): pass

ask = json.load(sys.stdin)
P, MOST = ask["program"], ask["most"]
assert P["given"] in (3, 4, 5)
dice = random.Random(ask["seed"])
THINGS = {t["set"]: t for t in P["things"]}
SETS = {s["name"]: s for s in P["sets"]}

def table(name):
    while name in SETS: name = SETS[name]["of"]
    return name

def work(e, world, names):
    """What this comes to. None is nothing."""
    op, go = e["op"], lambda x: work(x, world, names)
    if op in ("flag", "number", "text"): return e["value"]
    if op == "var": return names.get(e["name"])
    if op == "get":
        row = go(e["of"])
        return None if row is None else row[e["field"]]
    if op == "find":
        wanted = go(e["id"])
        for row in members(e["set"], world, names):
            if row["id"] == wanted: return row
        return None
    if op == "not": return not go(e["of"])
    if op == "and": return all(go(x) for x in e["of"])
    if op == "or": return any(go(x) for x in e["of"])
    if op == "some": return any(work(e["where"], world, {**names, e["as"]: r}) for r in members(e["set"], world, names))
    if op == "count": return len([r for r in members(e["set"], world, names) if work(e["where"], world, {**names, e["as"]: r})])
    if op == "divides":
        x = go(e["of"])
        return x is not None and x % e["by"] == 0
    if op in ("later", "first"):
        d = day(go(e["of"]))
        return None if d is None else (later if op == "later" else first)(d, e["unit"], e.get("by"))
    if op == "days":
        a, b = day(go(e["from"])), day(go(e["to"]))
        return None if a is None or b is None else (b - a).days
    a, b = go(e["a"]), go(e["b"])
    if op == "else": return b if a is None else a
    if a is None or b is None: return None if op in ("plus", "minus", "times") else False
    return {"eq": lambda: a == b, "ne": lambda: a != b, "gt": lambda: a > b, "lt": lambda: a < b, "ge": lambda: a >= b, "le": lambda: a <= b,
            "plus": lambda: a + b, "minus": lambda: a - b, "times": lambda: a * b}[op]()

def later(d, unit, by):
    try:
        if unit == "day": return str(d + datetime.timedelta(by))
        y, m = divmod(d.year * 12 + d.month - 1 + by, 12)
        return str(datetime.date(y, m + 1, min(d.day, calendar.monthrange(y, m + 1)[1])))
    except (ValueError, OverflowError, calendar.IllegalMonthError): return None
def first(d, unit, _): return str(d - datetime.timedelta(d.weekday()) if unit == "week" else d.replace(day=1) if unit == "month" else d.replace(month=1, day=1))

def members(name, world, names):
    if name in THINGS: return world[name]
    s = SETS[name]
    return [r for r in members(s["of"], world, names) if work(s["where"], world, {"me": names.get("me"), "row": r})]

def among(which, world, names): return [r for r in members(which["set"], world, names) if work(which["where"], world, {**names, "row": r})]

class Moment:
    """A situation that is being changed, and who is asking."""
    def __init__(self, world, me): self.world, self.who, self.gone = copy.deepcopy(world), me, {s: set() for s in world}
    def names(self, **more): return {"me": next((r for r in self.world[P["me"]] if r["id"] == self.who), None) if P.get("me") and self.who else None, **more}
    def guard(self, act, set, row, field=None):
        for g in P["guards"]:
            if g["act"] == act and g["set"] == set and g.get("field") in (None, field) and not work(g["when"], self.world, self.names(row=row)): raise Refused(g["tells"])
    def add(self, set, row):
        self.guard("add", set, row)
        self.world[set] = sorted(self.world[set] + [row], key=lambda r: r["id"])
    def free(self, set): return next(i for i in itertools.count(1) if i not in self.gone[set] and all(r["id"] != i for r in self.world[set]))
    def remove(self, set, id):
        for row in self.world[set]:
            if row["id"] == id:
                self.guard("remove", set, row)
                self.world[set] = [r for r in self.world[set] if r["id"] != id]
                self.gone[set].add(id)
    def set(self, set, id, values):
        for row in self.world[set]:
            if row["id"] == id:
                new = {f: v for f, v in values.items() if v is not None and v != row[f]}
                if "id" in new: raise Refused("An id never changes.")
                for f in new: self.guard("change", set, row, f)
                row.update(new)
    def do(self, deed, it):
        """All of it is worked out before any of it happens."""
        names = self.names(it=it)
        if deed["do"] == "add":
            blanks = {f["name"]: f["blank"] for f in THINGS[deed["set"]]["fields"]}
            rows = [{f: v for f, v in ((w["field"], work(w["value"], self.world, {**names, "row": r})) for w in deed["with"]) if v is not None}
                    for r in (members(deed["each"], self.world, names) if "each" in deed else [None])]
            for r in rows: self.add(deed["set"], {"id": self.free(deed["set"]), **blanks, **r})
        elif deed["do"] == "remove":
            for id in [r["id"] for r in among(deed["which"], self.world, names)]: self.remove(table(deed["which"]["set"]), id)
        else:
            for id, v in [(r["id"], work(deed["value"], self.world, {**names, "row": r})) for r in among(deed["which"], self.world, names)]: self.set(table(deed["which"]["set"]), id, {deed["field"]: v})

def seen(world, me):
    """What there is of it for one person. What decides that goes by all there is, and who may not see their own row is still signed in."""
    all_ = Moment(world, me)
    def may(set, row, field): return all(work(s["when"], world, all_.names(row=row)) for s in P.get("sees", []) if s["set"] == set and s.get("field") == field)
    full = {s: {r["id"] for r in rows if may(s, r, None)} for s, rows in world.items()}
    there = {s: ids | ({me} & {r["id"] for r in world[s]} if s == P.get("me") else set()) for s, ids in full.items()}
    def cell(set, row, f):
        x = row[f["name"]]
        if row["id"] not in full[set] or not may(set, row, f["name"]): return None
        return None if "to" in f and x not in there[f["to"]] and any(r["id"] == x for r in world[f["to"]]) else x
    mine = {s: [{"id": r["id"], **{f["name"]: cell(s, r, f) for f in THINGS[s]["fields"]}} for r in rows if r["id"] in there[s]] for s, rows in world.items()}
    # What everyone may know is worked out from all there is, also where another set is made from it.
    told = {k["name"] for k in P.get("known", []) if k["what"] == "named"}
    def has(name): return {r["id"] for r in members(name, world, {"me": None})}
    was = {s: SETS[s] for s in SETS if s in told}
    now = {s: {"name": s, "of": table(s), "where": {"op": "or", "of": [{"op": "eq", "a": {"op": "get", "of": {"op": "var", "name": "row"}, "field": "id"}, "b": {"op": "number", "value": i}} for i in has(s)]}} for s in was}
    totals = {x["name"]: total(x, world, {"me": None}) for x in P["numbers"] if x["name"] in told}
    # Where only people who are signed in are told anything, what everyone may know is nothing to anyone else. Who was removed is nobody.
    if P.get("signing", {}).get("only") and not any(r["id"] == me for r in world[P["me"]]): totals = {n: 0 for n in totals}
    SETS.update(now)
    try: return {"world": mine, "sets": {s: [r["id"] for r in members(s, mine, {"me": None})] for s in SETS}, "numbers": {x["name"]: total(x, mine, {"me": None}) for x in P["numbers"]} | totals}
    finally: SETS.update(was)

def total(x, world, names): return sum(work(x["sum"], world, {**names, "row": r}) or 0 for r in among(x, world, names)) if "sum" in x else len(among(x, world, names))

def wrong(limit, world): return {r["id"] for r in among(limit["wrong"], world, {"me": None})}

def shut_out(world, me, change):
    """Where only people who are signed in may use it, nobody else asks for anything, but to be the first. The clock and what answers don't ask."""
    s = P.get("signing", {})
    if not s.get("only") or change["do"] in ("tick", "answer") or change.get("set") == "today" or any(r["id"] == me for r in world[s["set"]]): return False
    return not (change["do"] == "add" and change["set"] == s["set"] and (s.get("open") or not world[s["set"]] and all(change["row"][f] == v for f, v in s.get("first", {}).items())))

def after(world, me, change):
    """This change and all that follows from it, or what refuses it."""
    if shut_out(world, me, change): raise Refused(P["signing"]["only"]["tells"])
    now, it = Moment(world, me), None
    if change["do"] == "add": now.add(change["set"], dict(change["row"]))
    elif change["do"] == "remove": now.remove(change["set"], change["id"])
    elif change["do"] in ("set", "answer"): now.set(change["set"], change["id"], change["with"])
    else:
        source = P["buttons"][change["button"]] if change["do"] == "press" else P["everys"][change["every"]]
        if "id" in change:
            it = next((copy.deepcopy(r) for r in members(source["set"], now.world, now.names()) if r["id"] == change["id"]), None)
            if it is None: return now.world, now.who
        for deed in source["do"]: now.do(deed, it)
    last = Moment(world, me)
    for _ in range(40):
        seen = Moment(now.world, now.who)
        due = []
        for rule in P["rules"]:
            was, is_ = among(rule["which"], last.world, last.names()), among(rule["which"], seen.world, seen.names())
            if rule["on"] == "removed": was, is_ = is_, was
            due += [(rule, r) for r in is_ if r["id"] not in {x["id"] for x in was}]
        if not due: break
        for rule, r in due:
            if work(rule["if"], now.world, now.names(it=r)):
                for deed in rule["do"]: now.do(deed, r)
        if sum(map(len, now.world.values())) > 60: raise Endless
        last = seen
    else: raise Endless
    for limit in P["refuses"] + [x for x in P["promises"] if x.get("implied") and ask["strict"]]:
        if wrong(limit, now.world) - wrong(limit, world): raise Refused(limit["tells"])
    return now.world, now.who if now.names()["me"] else 0

# ---- wandering

said = {"number": {0, 1, 2}, "text": {"", "a", "b"}, "date": {"2026-01-01", "2026-01-02"}}
def day(x):
    try: return datetime.date.fromisoformat(x) if x and len(x) == 10 else None
    except ValueError: return None
def look(x):
    """Every value the sentences say, and the ones just beside it, because that is where things turn."""
    if isinstance(x, list): [look(y) for y in x]
    elif isinstance(x, dict):
        if x.get("op") == "number": said["number"] |= {n for n in (x["value"] - 1, x["value"], x["value"] + 1) if abs(n) < 10**9}
        elif x.get("op") == "text" and day(x["value"]): said["date"] |= {str(day(x["value"]) + datetime.timedelta(d)) for d in (-1, 0, 1)}
        elif x.get("op") == "text": said["text"].add(x["value"])
        for y in x.values(): look(y)
if "today" in P: said["date"] = {"", "2028-02-27", "2028-02-28", "2028-02-29", "2028-03-01", "2028-03-07"}
look([P[k] for k in ("sets", "numbers", "guards", "refuses", "rules", "everys", "buttons", "promises")] + [P.get("sees", [])])
said = {k: sorted(v) for k, v in said.items()}

def value(f, world):
    """Nobody asks for something that belongs to nothing, but when it has to be refused."""
    if f["type"] == "ref" or "to" in f: return dice.choice([0] * ask["strict"] + [r["id"] for r in world[table(f["to"])]] * 4)
    if f.get("options"): return dice.choice(f["options"])
    if f["type"] == "flag": return dice.random() < .5
    return dice.choice(said[f["type"]])

def some_change(world):
    ones = {s for s, t in THINGS.items() if "start" in t}
    if "today" in P and (dice.random() < .2 or not world["today"][0]["day"]): # days only ever go on
        now = day(world["today"][0]["day"])
        return {"do": "set", "set": "today", "id": 1, "with": {"day": str(now + datetime.timedelta(dice.choice([1, 1, 1, 7]))) if now else "2028-02-26"}}
    can = [("tick", i) for i in range(len(P["everys"]))] + [("press", i) for i in range(len(P["buttons"]))] * 2
    for s in THINGS: can += ([("add", s)] * 3 if s not in ones and len(world[s]) < MOST else []) + ([("remove", s)] if s not in ones and world[s] else []) + ([("set", s)] * 3 if world[s] and THINGS[s]["fields"] and s != "today" else [])
    waiting = [(o, r) for o in P["outsides"] for r in world[o["set"]] if r["answer"] == "waiting"] if P["outsides"] and all("answer" in {f["name"] for f in THINGS[o["set"]]["fields"]} for o in P["outsides"]) else []
    can += [("answer", x) for x in waiting] * 3
    if not can: return None
    do, x = dice.choice(can)
    if do == "tick": return {"do": do, "every": x}
    if do == "press":
        b = P["buttons"][x]
        if "set" not in b: return {"do": do, "button": x}
        there = members(b["set"], world, {"me": None})
        return {"do": do, "button": x, "id": dice.choice(there)["id"]} if there else None
    if do == "add": return {"do": do, "set": x, "row": {"id": Moment(world, 0).free(x), **{f["name"]: f["blank"] if (ask["strict"] or "to" not in f) and dice.random() < .3 else value(f, world) for f in THINGS[x]["fields"]}}}
    if do == "answer":
        o, r = x
        return {"do": do, "set": o["set"], "id": r["id"], "with": {"answer": dice.choice(o["answers"]), **{g: value(next(f for f in THINGS[o["set"]]["fields"] if f["name"] == g), world) for g in o["gives"]}}}
    id = dice.choice(world[x])["id"]
    if do == "remove": return {"do": do, "set": x, "id": id}
    some = dice.sample(THINGS[x]["fields"], dice.choice([1, 1, 1, min(2, len(THINGS[x]["fields"]))]))
    return {"do": do, "set": x, "id": id, "with": {f["name"]: value(f, world) for f in some}}

def anything():
    """A situation that nothing led to. What was wrong before a change may stay so, and that is only seen from one that is."""
    world = {s: [{"id": i + 1} for i in range(1 if "start" in t else dice.randrange(MOST + 1))] for s, t in THINGS.items()}
    return {s: [{**r, **{f["name"]: value(f, world) for f in THINGS[s]["fields"]}} for r in rows] for s, rows in world.items()}

start = {s: [{"id": 1, **{f["name"]: f["blank"] for f in t["fields"]}, **t["start"]}] if "start" in t else [] for s, t in THINGS.items()}
cases, broken, world, way = [], {}, start, []
for n in range(ask["steps"]):
    if n % 25 == 0: world, way = anything() if ask["strict"] and n % 50 else start, []
    if not ask["strict"] and dice.random() < .1:
        world, way = {s: rows if THINGS[s]["kept"] else start[s] for s, rows in world.items()}, way + ["starts again"]
        change = None
    else:
        try: change = some_change(world)
        except IndexError: continue # there is nothing for it to belong to
    for p in P["promises"]:
        if p["says"] not in broken and wrong(p, world): broken[p["says"]] = way
    if not change: continue
    me = dice.choice([0] + [r["id"] for r in world[P["me"]]] * 3) if P.get("me") else 0
    case = {"world": world, "me": me, "change": change}
    try: new, who = after(world, me, change)
    except Endless: continue
    except Refused as e: cases.append({**case, "came": {"world": world, "refused": str(e)}}); continue
    names = Moment(new, who).names()
    cases.append({**case, "came": {"world": new, "sets": {s: [r["id"] for r in members(s, new, names)] for s in SETS},
        "numbers": {x["name"]: total(x, new, names) for x in P["numbers"]}, **({"seen": seen(new, me)} if P.get("sees") else {})}})
    if any(len(rows) > MOST for rows in new.values()): continue
    world, way = new, way + [{"me": me, **change}]
json.dump({"cases": cases, "broken": broken}, sys.stdout)
