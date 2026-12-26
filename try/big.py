#!/usr/bin/env python3
"""Stands in for an AI that builds something large: a command with as many pieces as you like, in nested folders.
  try/big.py make FOLDER 100     writes the Given files of it
  try/big.py                     reads a question and writes the answer
It only knows what the question says, and gives up when that is too much, too little, or when its answer would be too long, as an AI does."""
import json, os, posixpath, re, sys, time
if os.name == "nt":
    for f in (sys.stdin, sys.stdout): f.reconfigure(encoding="utf-8")

MOST_READ, MOST_WRITTEN = int(os.environ.get("BIG_READS", 400_000)), int(os.environ.get("BIG_WRITES", 120_000))

def make(root, n):
    areas = max(1, (n + 9) // 10)
    names = [(a, i) for a in range(areas) for i in range(10)][:n]
    def put(path, text):
        os.makedirs(os.path.dirname(os.path.join(root, path)) or root, exist_ok=True)
        with open(os.path.join(root, path), "w", newline="\n") as f: f.write(text)
    put("main.given", "# Works\n\nA command `works`, for everything that is done in the workshop.\nEverything it says is plain text.\n\n" + "".join(f"- ./area-{a}/area.given\n" for a in range(areas)))
    for a in range(areas):
        put(f"area-{a}/area.given", f"# area {a}\n\nEverything about area {a} is here.\n\n" + "".join(f"- ./part/topic-{i}.given\n" for b, i in names if b == a))
    for a, i in names:
        put(f"area-{a}/part/topic-{i}.given", f'# topic {i}\n\n`works area-{a} topic-{i} NAME` prints "area {a} topic {i}: NAME".\nWithout a name it prints "Who?" and ends with 2.\nA name of more than 20 letters is refused with "Too long", and it ends with 3.\n' + (f"Before that it prints what ./topic-{i - 1}.given prints for the same name.\n" if i % 3 == 2 else "") + f'\nFor example, `works area-{a} topic-{i} Ana` prints "area {a} topic {i}: Ana".\n')

if sys.argv[1:2] == ["make"]: make(sys.argv[2], int(sys.argv[3])); sys.exit()

asked = sys.stdin.read()
kind = "?"
def note(what, wrote):
    log = os.environ.get("TRY_LOG")
    if not log: return
    # Two that write at the same moment lose a line on Windows. A lock, because that is gone with whoever is killed while having it.
    if os.name == "nt":
        import msvcrt
        turn = open(log + ".busy", "a")
        while True:
            try: msvcrt.locking(turn.fileno(), msvcrt.LK_NBLCK, 1); break
            except OSError: time.sleep(0.01)
    with open(log, "a", newline="\n") as f: f.write(f"{what}\t{len(asked)}\t{wrote}\n")
def out(what, v):
    s = v if isinstance(v, str) else json.dumps(v)
    note(what, len(s))
    if len(asked) > MOST_READ: sys.exit(f"This question is too long: {len(asked)} letters, about {what}")
    if len(s) > MOST_WRITTEN: sys.exit(f"This answer would be too long: {len(s)} letters, about {what}")
    time.sleep(float(os.environ.get("BIG_SLOW", 0)))
    print(s); sys.exit()
def once(env, what):
    """Something that goes wrong only the first time."""
    to = os.environ.get(env)
    if not to or what not in to.split(","): return False
    mark = os.path.join(os.environ["BIG_MARKS"], env + what.replace("/", "_"))
    if os.path.exists(mark): return False
    open(mark, "w"); return True
def json_after(head):
    """The first JSON after these words."""
    at = asked.find(head)
    return json.JSONDecoder().raw_decode(asked, asked.index("{", at))[0] if at >= 0 else {}
FILES = {p: [(int(l.split(": ", 1)[0]), l.split(": ", 1)[1]) for l in t.splitlines() if ": " in l and l.split(": ", 1)[1].strip()] for p, t in reversed(re.findall(r"^FILE (\S+)\n((?:\d+: .*\n?)+)", asked, re.M))}
def links(path):
    return [posixpath.normpath(posixpath.join(posixpath.dirname(path), x))[:-6] for _, l in FILES[path] for x in re.findall(r"\.\.?/[\w/.-]*\.given", l) if "/plugins/" not in x]
def frame(path):
    return {"id": path[:-6], "kind": "command" if "/part/" in path else "group" if "/" in path else "app", "does": FILES[path][0][1].lstrip("# "), "made_with": "sh", "uses": links(path)}
def rest(path):
    said = [(n, l) for n, l in FILES[path] if not l.startswith("#")]
    return {"id": path[:-6], "has_to": [{"says": l, "from": [f"{path}:{n}"]} for n, l in said if not l.startswith("For example")],
            "outside": " ".join(l for _, l in said) + " Nothing else is printed, and nothing is saved. " * 8,
            "examples": [{"says": l, "from": [f"{path}:{n}"]} for n, l in said if l.startswith("For example")], "to_look_at": []}
RUNS = {"development": [], "production": [], "checking": [], "code": [], "secrets": []}

if "the pieces below them rest on those" in asked: out("what rests on it", {"pieces": []})
if "Turn these files into one spec" in asked:
    if "Now make only the frame" in asked:
        out("frame", {"app": "Works", "pieces": [frame(p) for p in FILES if not p.startswith("plugins/")], "remembers": [], "always": [{"says": "everything is plain text", "for": [p[:-6] for p in FILES], "from": ["main.given:4"]}], "runs": RUNS, "programs": ["sh", "python3"], "chosen": ["what is printed goes to the ordinary output"]})
    if "made in parts" in asked:
        mine = [p for p in re.search(r"^YOUR FILES: (.*)$", asked, re.M)[1].split(", ")]
        what = "part " + " ".join(p[:-6] for p in mine)
        # What rests on a sentence that changed can be wrong now, and nobody can tell who doesn't see it.
        if "The spec was made when these files said this" in asked:
            changed = {p[:-6] for p in re.findall(r'^FILE (\S+)', asked.split("The spec was made when these files said this")[1], re.M)}
            below = [json.loads(l) for l in asked.splitlines() if l.startswith('{"id":')]
            for p in json_after("The spec as far as it is:")["pieces"]:
                if p["id"] + ".given" not in mine and set(p.get("uses", [])) & changed and not any(b["id"] == p["id"] and b.get("has_to") for b in [p] + below) and f'- {p["id"]} is looked at after this' not in asked: sys.exit(f"The question doesn't show what {p['id']} says, and it rests on what changed")
        # What came from somebody else is no piece, but counts for the whole app.
        always = [{"says": l, "for": ["main"], "from": [f"{p}:{n}"]} for p in mine if p.startswith("plugins/") for n, l in FILES[p] if not l.startswith("#")]
        mine = [p for p in mine if not p.startswith("plugins/")]
        if once("BIG_GARBAGE", "part"): out(what, "Sorry, here is half of it: {\"pieces\": [")
        if once("BIG_FORGETS", "part"): out(what, {"pieces": [{**frame(p), **rest(p), "has_to": rest(p)["has_to"][1:], "examples": []} for p in mine]})
        out(what, {"pieces": [{**frame(p), **rest(p)} for p in mine], "always": always})
    pieces = [{**frame(p), **{k: v for k, v in rest(p).items() if k in ("has_to", "outside")}} for p in FILES]
    out("spec", {"app": "Works", "pieces": pieces, "remembers": [], "always": [], "runs": RUNS, "programs": ["sh"], "examples": [{**e, "piece": p[:-6]} for p in FILES for e in rest(p)["examples"]], "to_look_at": [], "chosen": []})

spec = json_after("The spec:\n") or json_after("The spec of the whole app:\n")
whole = {p["id"]: p for p in spec.get("pieces", []) if p.get("has_to")}
known = {p["id"]: p for p in spec.get("pieces", [])}
def words(id):
    """What it prints before the name, how it asks for one and refuses one, and what it prints before all that, from what the question says."""
    p = whole.get(id) or sys.exit(f"The question doesn't say what {id} has to do")
    said = " ".join(h["says"] for h in p["has_to"])
    return re.search(r'NAME` prints "(.*?): NAME"', said)[1], re.search(r'Without a name it prints "(.*?)"', said)[1], re.search(r'refused with "(.*?)"', said)[1], next((posixpath.normpath(posixpath.join(posixpath.dirname(id), re.search(r"what (\S+)\.given", h["says"])[1])) for h in p["has_to"] if h["says"].startswith("Before that")), None)
def code(id, right=True):
    say, who, long, before = words(id)
    if before and "outside" not in known.get(before, {}): out("asks for more", {"need": [before]})
    return f'=== FILE src/{id}.sh\n[ -n "$1" ] || {{ echo "{who}"; exit 2; }}\n[ ${{#1}} -le 20 ] || {{ echo "{long}"; exit 3; }}\n' + (f'sh "$(dirname "$0")/{os.path.basename(before)}.sh" "$1"\n' if before else "") + f'echo "{say}{":" if right else ""} $1"\n'

WORKS = '=== FILE works\n#!/bin/sh\nexec sh "$(dirname "$0")/src/$1/part/$2.sh" "$3"\n'
if "You lay out the project" in asked and "The app was built and tried" not in asked:
    ids = list(known) + re.findall(r"^(\S+), command: ", asked, re.M)
    owns = [{"piece": i, "files": [{"path": f"src/{i}.sh", "has": f"what `works {i}` does, with the name as its only argument"}]} for i in ids if "/part/" in i]
    if "answer with only what is different" in asked: out("layout, what is different", '=== FILE plan.json\n' + json.dumps({"owns": [o for o in owns if f'src/{o["piece"]}.sh' not in asked.split("The project is there already")[1]]}) + "\n=== END")
    out("layout", '=== FILE plan.json\n' + json.dumps({"setup": ["chmod +x works"], "rests_on": ["works"], "ports": [], "start": [], "clean": "", "passes": [], "places": [{"name": "works", "at": "$GIVEN_ROOT/works", "is": "a command"}], "opens": "works", "owns": owns}) + "\n" + (WORKS.replace("/part/", "/parts/") if once("BIG_WRONG", "works") else WORKS) + "=== END")
STEPS = '{"run": ["area-1", "topic-1", "Ana"], "prints": "all that it prints", "ends": 0}'
if "You design the tester" in asked: out("tester", {"take": 1} if "TESTER 1" in asked else {"take": 0, "setup": [], "run": "python3 tester.py", "steps": STEPS, "files": [{"path": "tester.py", "has": "all of it"}]})
if "You write one file of a tester" in asked:
    out("tester.py", '''=== FILE tester.py
import json, os, subprocess
from concurrent.futures import ThreadPoolExecutor
run = json.load(open(os.environ["GIVEN_CHECKS"])); at = run["places"][0]["at"]
def check(c):
    for s in c["steps"]:
        if os.environ.get("GIVEN_NOTHING"): got, ends = "yes " + c["id"], 0
        else: r = subprocess.run(["sh", at] + s["run"], capture_output=True, text=True); got, ends = r.stdout.strip(), r.returncode
        if got != s["prints"] or ends != s["ends"]: return {"id": c["id"], "ok": False, "step": s, "why": f"it said {got} and ended with {ends}"}
    return {"id": c["id"], "ok": True}
json.dump({"results": list(ThreadPoolExecutor(6).map(check, run["checks"]))}, open(os.environ["GIVEN_RESULTS"], "w"))
=== END''')
if "Write the checks for the piece" in asked:
    id = re.search(r'Write the checks for the piece "([^"]+)"', asked)[1]
    if "/part/" not in id: out("checks " + id, {"checks": [], "cannot": [{"says": "that it is all there", "from": [f"{id}.given:3"]}]})
    def prints(id, name):
        if id not in whole and "outside" not in known.get(id, {}): out("asks for more", {"need": [id]})
        text = known[id]["outside"]; say = re.search(r'NAME` prints "(.*?): NAME"', text)[1]; b = re.search(r"Before that it prints what (\S+)\.given", text)
        return (prints(posixpath.normpath(posixpath.join(posixpath.dirname(id), b[1])), name) + "\n" if b else "") + f"{say}: {name}"
    area, _, topic = id.split("/")
    _, who, long, _ = words(id); src = f"{id}.given"
    old = " as before" if once("BIG_OLD", id) else ""
    out("checks " + id, {"checks": [{"id": n, "says": s, "from": [f"{src}:{l}"], "steps": [{"run": [area, topic] + a, "prints": p, "ends": e}]} for n, s, l, a, p, e in [
        ("prints", "It prints the name.", 3, ["Ben"], prints(id, "Ben") + old, 0), ("no-name", "Without a name it asks.", 4, [], who, 2), ("long", "A long name is refused.", 5, ["x" * 21], long, 3), ("longest", "20 letters are fine.", 5, ["x" * 20], prints(id, "x" * 20), 0)]], "cannot": []})
if "The app was built and tried" in asked:
    ids = sorted(set(re.findall(r"^CHECK (\S+)/[\w-]+:", asked, re.M)))
    note("fix " + " ".join(ids), 0)
    if "/parts/$2" in asked: out("fixed works", WORKS + "=== END")
    old = re.findall(r'^CHECK (\S+): .*\n.* as before"', asked, re.M)
    # It says that all of them are wrong, but only in the reason for the first one.
    if old: out("fixed nothing", '=== FILE wrong-checks.json\n' + json.dumps({"wrong": [{"id": old[0], "why": "Nothing is printed after the name. That is the only thing wrong with these too: " + ", ".join(old[1:]) + "."}]}) + "\n=== END")
    for i in ids:
        if f"=== FILE src/{i}.sh" not in asked and not known.get(i): sys.exit(f"The question doesn't show the code of {i}")
    out("fixed", "".join(code(i) for i in ids if i in whole) + "=== END")
if "Somebody says that these checks are wrong" in asked:
    said = [json.loads(l) for l in asked.split("what is said against them:")[1].splitlines() if l.startswith('{"id":')]
    out("judged", {"answers": [{"id": c["id"], "right": False, "why": "nothing comes after the name", "check": json.loads(json.dumps(c).replace(" as before", ""))} for c in said], "tester": ""})
if "You write the piece" in asked:
    id = re.search(r'You write the piece "([^"]+)"', asked)[1]
    if once("BIG_GARBAGE", id): out("code " + id, "Sorry, I can't.")
    if once("BIG_CUT", id): out("code " + id, code(id)[:-20])
    out("code " + id, code(id, not once("BIG_WRONG", id)) + "=== END")
sys.exit("I don't know this question")
