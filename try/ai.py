#!/usr/bin/env python3
"""Stands in for an AI, so that all of Given can be tried in seconds and for nothing: it reads a question and writes the answer
that somebody would give who builds a command that greets. It makes the mistakes that Given has to deal with."""
import json, os, re, sys, time
if os.name == "nt":
    for f in (sys.stdin, sys.stdout): f.reconfigure(encoding="utf-8")

asked = sys.stdin.read()
log = os.environ.get("TRY_LOG")
def note(what):
    if log:
        # Two that write at the same moment lose a line on Windows.
        while os.name == "nt":
            try: os.close(os.open(log + ".busy", os.O_CREAT | os.O_EXCL)); break
            except OSError: time.sleep(0.01)
        with open(log, "a", newline="\n") as f: f.write(what + "\n")
        if os.name == "nt": os.remove(log + ".busy")
LINKED = re.findall(r"^LINKED ([^\n,]+)", asked, re.M)
seen = [os.path.basename(a) for a in sys.argv[1:] if not a.startswith("-")]
if LINKED: note(f"linked {','.join(sorted(LINKED))}" + (f" looking at {','.join(seen)}" if seen else " blind" if "You can't see these pictures" in asked else ""))
def out(v): print(v if isinstance(v, str) else json.dumps(v)); sys.exit()
loud = "shouting" in asked

FILES = re.findall(r"^FILE (\S+)\n((?:\d+: .*\n?)+)", asked, re.M)
def lines(path):
    text = next(t for p, t in FILES if p == path)
    return [(int(l.split(":")[0]), l.split(": ", 1)[1]) for l in text.splitlines() if ": " in l and l.split(": ", 1)[1].strip()]

if "Before this is built" in asked:
    note("questions")
    out({"ask": [] if "asked before" in asked else [{"question": "Who is it for?", "file": "hello.given", "line": 3, "suggest": ["everyone", "friends"]}, {"question": "How big?", "file": "", "line": 0, "suggest": []}]})
if "Turn these files into one spec" in asked and "UNSURE" in asked.split("These files were built before")[0]:
    note("spec asks")
    out({"rewrite": [], "ask": [{"question": "How many at most?", "file": "hello.given", "line": 5}]})
if "Turn these files into one spec" in asked:
    if "nice and stuff" in asked.split("These files were built before")[0]:
        note("rewrite")
        n = next(n for n, l in lines("main.given") if "nice and stuff" in l)
        out({"rewrite": [{"file": "main.given", "line": n, "now": "Without a name it says \"Who are you?\" and ends with 1.", "why": "say what happens"}]})
    note("spec")
    used = {p: [f"{p}:{n}" for n, l in lines(p) if not l.startswith("#")] for p, _ in FILES if p}
    if "hello.given" in used: used["hello.given"] += [x for p in used if p.startswith("plugins/") for x in used[p]]
    first = "\"dropped\"" in asked  # asked again after leaving a line out
    pieces = [{"id": "main", "linked": LINKED, "kind": "command", "does": "links", "uses": ["hello"], "has_to": [{"says": "greets", "from": used["main.given"] if "Nothing comes from" in asked else used["main.given"][:-1]}], "outside": "hello NAME"},
              {"id": "hello", "kind": "command", "does": "greets", "uses": [], "has_to": [{"says": "says Hello, NAME" + (" shouting" if loud else ""), "from": used["hello.given"]}], "outside": "hello NAME prints Hello, NAME."}]
    out({"app": "Hello", "pieces": pieces, "remembers": [], "always": [], "runs": {"development": [], "production": [], "checking": [], "code": ([{"says": "It greets with printf.", "uses": True, "from": ["main.given:1"]}, {"says": "It is made with sh.", "uses": True, "from": ["main.given:1"]}] if "with printf" in asked else []) + [{"says": "every file has a last line that ends", "from": ["hello.given:3"]}], "secrets": []}, "programs": ["sh", "no-such-program"], "examples": [], "to_look_at": [{"says": "friendly", "piece": "hello", "from": used["hello.given"][:1]}], "chosen": ["nothing much"]})
if "Below is a part of an app" in asked:
    note("notes")
    out("It says Hello, NAME.")
if "Write the Given files for it" in asked:
    note("read")
    if "geheim" in asked or "PRIVATE KEY" in asked: sys.exit("I was shown a secret")
    if "links to there-is-none.given" not in asked: out("=== FILE main.given\nSee ./there-is-none.given.\n=== FILE noticed.json\n{}\n=== END")
    out('=== FILE main.given\n# Hello\n\nThe command is in ./hello.given.\nWithout a name it says "Who are you?" and ends with 1.\n=== FILE hello.given\n# hello\n\nIt says "Hello, Ana" to Ana.\n=== FILE noticed.json\n' + json.dumps({"mistakes": [{"says": "It says Hi, and its explanation says Hello.", "at": "say.sh:2"}], "asks": [{"question": "Who is it for?", "at": ""}]}) + "\n=== END")
if "You lay out the project" in asked and "This app is there already" in asked:
    note("layout")
    own = "say.sh" if "nowhere.sh isn't in the project" in asked else "nowhere.sh"
    out('=== FILE plan.json\n' + json.dumps({"setup": ["echo made > made"], "rests_on": [], "ports": [], "start": [{"name": "waits", "run": "echo started >> $GIVEN_DATA/starts; exec python3 -m http.server 27114 --bind 127.0.0.1", "ready": "python3 -c 'import socket; socket.create_connection((\"127.0.0.1\", 27114))'", "stop": ""}], "clean": "", "passes": [{"says": "every file has a last line that ends", "run": "[ -f made ] && [ -z \"$(tail -c1 say.sh)\" ]", "from": ["hello.given:3"]}], "places": [{"name": "hello", "at": "$GIVEN_ROOT/hello", "is": "a command"}], "opens": "hello", "owns": [{"piece": "hello", "files": [{"path": own, "has": "says it"}]}]}) + "\n=== END")
if "You lay out the project" in asked and "The app was built and tried" not in asked:
    note("layout")
    copies = [{"from": l, "to": l} for l in dict.fromkeys(LINKED) if l.endswith(".png")]
    out('=== FILE plan.json\n' + json.dumps({"copies": copies, "setup": ["chmod +x hello"], "rests_on": ["hello"], "ports": [{"name": "WAITS", "likes": 27113}], "start": [{"name": "waits", "run": "echo started >> $GIVEN_DATA/starts; exec python3 -m http.server $PORT_WAITS --bind 127.0.0.1", "ready": "python3 -c 'import os, socket; socket.create_connection((\"127.0.0.1\", int(os.environ[\"PORT_WAITS\"])))'", "stop": ""}], "clean": "", "passes": ([{"says": "It greets with printf.", "uses": "true", "run": "grep -q printf say.sh || { echo printf is not used; exit 1; }"}, {"says": "It is made with sh.", "uses": True, "run": "true"}] if "with printf" in asked else []) + [{"says": "every file has a last line that ends", "run": "[ -z \"$(tail -c1 say.sh)\" ] || { echo say.sh has no end; exit 1; }", "from": ["hello.given:3"]}], "places": [{"name": "hello", "at": "$GIVEN_ROOT/hello", "is": "a command"}], "opens": "hello", "owns": [{"piece": "hello", "files": [{"path": "say.sh", "has": "says it"}]}]}) + '\n=== FILE hello\n#!/bin/sh\n. "$(dirname "$0")/say.sh"\n=== END')
if "You write the tester" in asked:
    note("tester again" if "It doesn't do what it should" in asked else "tester")
    works = "It doesn't do what it should" in asked
    code = '''import json, os, subprocess, time
time.sleep(float(os.environ.get("TRY_SLOWLY", 0)))
if os.environ.get("TRY_HANGS"): time.sleep(60)
run = json.load(open(os.environ["GIVEN_CHECKS"])); at = run["places"][0]["at"]; out = []
for c in run["checks"]:
    r = {"id": c["id"], "ok": True}
    if c.get("look"): r["shot"] = "shot 1.txt"; open(os.path.join(os.path.dirname(os.environ["GIVEN_RESULTS"]), r["shot"]), "w").write("Hello!")
    for s in c["steps"]:
        got = "yes" if os.environ.get("GIVEN_NOTHING") else subprocess.run((["sh"] if os.name == "nt" else []) + [at] + s["run"], capture_output=True, text=True).stdout.strip()
        if s.get("prints") is not None and got != s["prints"]: r = {"id": c["id"], "ok": False, "step": s, "why": f"it said {got}"}; break
    shaky = os.environ.get("TRY_SHAKY")
    if shaky and not os.path.exists(shaky): open(shaky, "w"); r = {"id": c["id"], "ok": False, "why": "only this once"}
    out.append(r)
if not os.environ.get("GIVEN_NOTHING") and os.path.exists(os.environ["GIVEN_DATA"] + "/starts"):
    subprocess.run(["sh", os.environ["GIVEN_RESTART"]], check=True)
    if open(os.environ["GIVEN_DATA"] + "/starts").read().count("started") < 2: raise SystemExit("it wasn't started again with what was saved")
json.dump({"results": out}, open(os.environ["GIVEN_RESULTS"], "w"))
''' if works else 'import json, os\nids = [c["id"] for c in json.load(open(os.environ["GIVEN_CHECKS"]))["checks"]]\njson.dump({"results": [{"id": i, "ok": False, "broken": True, "why": "a mistake in the tester"} for i in ids]}, open(os.environ["GIVEN_RESULTS"], "w"))\n'
    out('=== FILE tester.json\n' + json.dumps({"setup": [], "run": "python3 tester.py", "steps": '{"run": ["Ana"], "prints": "Hello, Ana"}'}) + '\n=== FILE tester.py\n' + code + '=== END')
if "Somebody says that these checks are wrong" in asked:
    note("judge")
    out({"answers": [{"id": i, "right": False, "why": "it can't fail", "check": None} for i in set(re.findall(r'"id":"(hello/cant-fail)"', asked))], "tester": ""})
if "Write the checks for the piece" in asked:
    piece = re.search(r'Write the checks for the piece "([^"]+)"', asked)[1]
    note("checks " + piece)
    if piece != "hello": out({"checks": [], "cannot": []})
    say = "HELLO, ANA" if loud else "Hello, Ana"
    out({"checks": [{"id": "greets", "says": "Ana is greeted.", "from": ["hello.given:3"], "steps": [{"run": ["Ana"], "prints": say}]}, {"id": "cant-fail", "says": "It runs.", "from": ["hello.given:3"], "steps": [{"run": ["Ana"]}]}], "looks": [{"id": "friendly", "says": "is it friendly", "from": ["hello.given:3"], "steps": [{"run": ["Ana"]}]}], "cannot": [{"says": "that it is quick", "from": ["hello.given:3"]}]})
say = 'printf "Hello, %s\\n" "$1"' + (' | tr a-z A-Z' if loud else '')
if "The app was built and tried" in asked:
    note("fix")
    kept = re.search(r"^\(Given hides this line.*$", asked, re.M)  # as an AI does that leaves alone what it can't see
    out('=== FILE say.sh\n' + (kept[0] + "\n" if kept else "") + say + '\n=== END')
if "You write the piece" in asked:
    note("code " + re.search(r'You write the piece "([^"]+)"', asked)[1])
    out('=== FILE say.sh\n' + ('echo Goodbye' if not loud else say) + '\n=== END')
if "says what should be different" in asked:
    note("change")
    answers = re.findall(r'The answer is: (.*)', asked)
    if answers:
        n, l = next(((n, l) for n, l in lines("hello.given") if "UNSURE" in l), lines("hello.given")[-1])
        out({"rewrite": [{"file": "hello.given", "line": n, "now": ("" if "UNSURE" in l else l + "\n") + "They say " + " and ".join(answers) + ".", "why": "you said so"}], "new": [], "ask": ""})
    n = next(n for n, l in lines("hello.given") if "Hello" in l)
    out({"rewrite": [{"file": "hello.given", "line": n, "now": "It says \"HELLO, ANA\" to Ana, shouting.", "why": "louder"}], "new": [], "ask": ""})
sys.exit("I don't know this question")
