#!/usr/bin/env python3
"""Goes through what Given wants tried with the Python that the patterns made: blood/build.blood says what the message is."""
import importlib.util, itertools, json, os, sys

message = json.load(sys.stdin)
sys.path.insert(0, message["dir"])
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("app", os.path.join(message["dir"], "app.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
from given import Refused
app = module.Program()
app.next_id = lambda set, now: next(i for i in itertools.count(1) if i not in now.gone[set] and all(r["id"] != i for r in now.rows[set])) # as the message says

def done(c):
    if c["do"] == "tick": return app.EVERY[c["every"]][1]
    if c["do"] == "press":
        _, of, press = app.BUTTONS[c["button"]]
        if of is None: return press
        one = next((r for r in app.now.all(of) if r["id"] == c["id"]), None)
        return lambda now: press(now, one) if one else None
    def act(now):
        if c["do"] == "add": now.may("add", c["set"], c["row"]); now.rows[c["set"]] = sorted([*now.rows[c["set"]], c["row"]], key=lambda r: r["id"])
        elif c["do"] == "remove": now.remove(c["set"], c["id"])
        else: now.set(c["set"], c["id"], **c["with"])
    return act

results = []
for case in message["cases"]:
    app.now.rows, app.now.who = case["world"], case["me"]
    out = {}
    try: app.change(done(case["change"]))
    except Refused as e: out["refused"] = str(e)
    out["world"] = json.loads(json.dumps(app.now.rows))
    out["sets"] = {s: [r["id"] for r in app.now.all(s)] for s in app.SETS}
    out["numbers"] = {n: of(app.now) for n, of in app.NUMBERS.items()}
    results.append(out)
json.dump({"results": results}, sys.stdout)
