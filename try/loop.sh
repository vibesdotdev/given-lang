#!/bin/sh
# The whole of Given, from sentences to an app that was checked, changed and taken back, with try/ai.py in the place of an AI.
#   try/loop.sh ./given
set -eu
given=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
ai=$(cd "$(dirname "$0")" && pwd)/ai.py
at=$(mktemp -d); trap 'rm -rf "$at"' EXIT; cd "$at"
export GIVEN_AI="python3 '$ai'" TRY_LOG="$at/asked"
step() { echo "ok: $*"; }
no() { echo "NOT RIGHT: $*"; cat "$at/said"; exit 1; }
run() { want=$1; shift; got=0; : > "$TRY_LOG"; "$given" "$@" > "$at/said" 2>&1 </dev/null || got=$?; [ $got = "$want" ] || no "given $* ended with $got and not $want"; }
said() { grep -qF -- "$1" "$at/said" || no "it didn't say: $1"; }
asked() { [ "$(sort "$TRY_LOG" | tr '\n' ',')" = "$1" ] || { echo "it asked: $(sort "$TRY_LOG" | tr '\n' ',')"; no "it should have asked: $1"; }; }

printf '# Hello\n\nThe command is in ./hello.given.\nIt is nice and stuff.\n' > main.given
printf '# hello\n\nIt says "Hello, Ana" to Ana.\n' > hello.given

"$given" --version 2>/dev/null | grep -q '^given [0-9]' || { echo "NOT RIGHT: --version says nothing that a script can read"; exit 1; }
run 1 build; said "This isn't clear enough"; grep -q 'nice and stuff' main.given || no "it changed a file without asking"
step "it says what isn't clear, and changes nothing without a yes"

# In a shell of its own, because on a Mac what stands before a function stays set after it.
(export GIVEN_AI='echo "API Error: too many questions"; exit 1'; run 1 build --yes); said "ended with an error: API Error"
step "what an AI says about its own trouble is no answer"

run 0 build --yes
said "greets  (main.given:3"
said "Done. The app does what all 2 checks say."; said "that it is quick"; said "friendly"; said "nothing much"; said "said yes to that too"
grep -q 'Who are you' main.given || no "the clearer sentence isn't in the file"
[ "$(out/hello Ana)" = "Hello, Ana" ] || no "the app does something else"
asked "checks hello,checks main,code hello,fix,judge,layout,spec,spec,tester,tester again,"
if ps -eo args= | grep -v grep | grep -qF "$at/.given/checking/logs"; then no "the app still runs after the build"; fi
step "a line that was left out, a tester that breaks, a check that can't fail and wrong code are all put right"

run 0 build --yes; asked ""
step "building again asks nothing"

run 0 check ./hello.given --yes; said "Trying 1 check."
(export TRY_SHAKY="$at/shaky" GIVEN_PASS=TRY_SHAKY; run 0 check --yes); said "went wrong once"; said "Ana is greeted"
run 1 check nothing.given --yes; said "No check comes from nothing.given"
step "one file can be checked on its own, and what fails only once is said"

echo 'echo Hi' > out/say.sh
run 1 check --yes; said "it said Hi"
step "a mistake made by hand is found"
printf 'printf "Hello, %%s\\n" "$1" # no end' > out/say.sh
run 1 check --yes; said "say.sh has no end"
step "what the code itself has to pass is run"
printf 'printf "Hello, %%s\\n" "$1" # mine\n' > out/say.sh
run 0 check --yes
step "code by hand that is right passes"

run 1 change --yes say it louder; said "given take out/say.sh"; grep -q '# mine' out/say.sh || no "it wrote over code by hand"
grep -q 'shouting' hello.given || no "the change isn't in the Given"
step "a change goes into the Given, and code by hand is left alone"
run 0 take out/say.sh; [ "$(out/hello Ana)" = "HELLO, ANA" ] || no "it isn't what the AI wanted"
step "what the AI wanted for a file changed by hand can be taken"

rm out/say.sh; run 0 build --yes; [ "$(out/hello Ana)" = "HELLO, ANA" ] || no "the change isn't in the app"
step "a file that was taken away is written again"

TRY_SLOWLY=60 GIVEN_PASS=TRY_SLOWLY "$given" check --yes >/dev/null 2>&1 & checking=$!
until [ -s .given/checking/pids ] && [ -s .given/by ]; do sleep 0.1; done; app=$(head -1 .given/checking/pids)
until [ -s .given/checking/logs/tester.pid ]; do sleep 0.1; done; tester=$(cat .given/checking/logs/tester.pid)
run 1 build --yes; said "already at work"
kill -9 $checking; wait $checking 2>/dev/null || true
for i in 1 2 3 4 5 6 7 8; do kill -0 "$app" 2>/dev/null || break; sleep 0.5; done
if kill -0 "$app" 2>/dev/null; then no "the app still runs after Given was interrupted"; fi
if ps -eo pgid=,stat= | grep "^ *$tester " | grep -qv " Z"; then no "the tester still runs after Given was interrupted"; fi
step "only one at a time, and nothing is left running after an interruption"

cp hello.given before; printf '\nIt is quick.\n' >> hello.given
run 1 check --yes; said "before you changed hello.given"; mv before hello.given
run 0 check --yes
step "it isn't right when the files say something newer than the app"

python3 -m http.server 47113 --bind 127.0.0.1 >/dev/null 2>&1 & other=$!; sleep 0.5
run 0 run; said "Another program uses port 47113"; [ "$(wc -l < .given/running/pids)" -ge 0 ] && [ -s .given/running/pids ] || no "it isn't running"
kill $other; app=$(head -1 .given/running/pids); run 0 stop; if ps -o stat= -g "$app" | grep -qv "^ *Z"; then no "it is still running"; fi
given_port=$(cut -d" " -f3 .given/ports); run 0 run; grep -q "PORT_WAITS=$given_port" .given/running/vars || no "it has another port again"; run 0 stop
step "it runs next to something that has its port, and stops"

if command -v git >/dev/null; then
  g() { git -c user.name=t -c user.email=t -c init.defaultBranch=main "$@" >"$at/said" 2>&1 || no "git $* went wrong"; }
  g init .; printf 'asked\nsaid\nshaky\nbefore\n' > .gitignore; g add -A; g commit -m one
  g checkout -b other; printf '# hello\n\nIt says "Hello, Ana" to Ana, shouting.\nIt is quick.\n' > hello.given; run 0 build --yes; g add -A; g commit -m other
  g checkout -; printf '\nIt is friendly.\n' >> main.given; run 0 build --yes; g add -A; g commit -m mine
  g merge other -m both
  run 1 check --yes; said "the work of two people was put together"; run 0 build --yes; run 0 check --yes; [ "$(out/hello Ana)" = "HELLO, ANA" ] || no "the work of the other one is gone"
  step "the work of two people is put together, and what they made both is made again"
fi

run 0 back; said "1  the first one"
run 0 back 1; [ "$(out/hello Ana)" = "Hello, Ana" ] || no "it isn't as it was"; grep -q 'shouting' hello.given && no "the Given isn't as it was"
run 0 check --yes
step "going back brings back the Given, the code and the checks"

cat > drive.py <<'PY'
# A program that uses Given: every line has to be JSON, and it answers what it is asked.
import json, subprocess, sys
want, *words = sys.argv[1:]
p = subprocess.Popen(words, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
seen = []
for l in p.stdout:
    v = json.loads(l); seen.append(v); print(l, end="")
    if "question" in v: p.stdin.write(("n" if want == "no" else "y") + "\n"); p.stdin.flush()
code = p.wait(); err = p.stderr.read()
assert not err, err
assert [i for i, v in enumerate(seen) if "end" in v] == [len(seen) - 1], "the end comes once, and last"
assert (seen[-1]["end"] == "done") == (code == 0), (seen[-1], code)
PY
drive() { : > "$TRY_LOG"; python3 -I drive.py "$@" > "$at/said" 2>&1 || no "a program can't use: $*"; }
cp hello.given before
drive no "$given" change --json say it louder --pointing-at 'the word "Hello", at the top'
said '"now":'; said '"about":"change"'; said '"end":"stopped"'; cmp -s hello.given before || no "it changed a file after a no"
grep -qF 'pointing at this in the app' .given/answers/*.asked || no "what was pointed at didn't get to the AI"
drive yes "$given" check --json; said '"checks":{"right":2,"wrong":[]}'; said '"end":"done"'
cp out/say.sh was; echo 'echo Hi' > out/say.sh; drive yes "$given" check --json; said '"why":"it said Hi'; said '"end":"stopped"'; mv was out/say.sh
drive yes "$given" run --json; said '"running":[{"name":"hello"'; run 0 stop
rm before
step "a program can use it, and gets JSON and nothing else"

# An app that was there before Given, with everything in it that is nobody else's business.
mkdir "$at/theirs" "$at/large"; cd "$at/theirs"; "$given" stop >/dev/null 2>&1 || true
printf 'api_key="geheim-1234-geheim"\nprintf "Hi, %%s\\n" "$1"\n' > say.sh
printf '#!/bin/sh\necho "$1" >> "$(dirname "$0")/people"\n. "$(dirname "$0")/say.sh"\n' > hello; chmod +x hello
echo Ana > people; echo 'PASSWORD=geheim1' > .env; echo 'geheim' > ignored.txt; echo ignored.txt > .gitignore
printf -- '-----BEGIN PRIVATE KEY-----\ngeheim\n' > server.txt; printf 'geheim\0' > picture; ln -s ignored.txt link
as_it_was() { [ "$(ls -A | grep -v '^\.git$' | tr '\n' ' ')" = "$before" ] && [ "$(cat say.sh hello people .env | cksum)" = "$sum" ] || no "it changed something: $(ls -A)"; }
before=$(ls -A | tr '\n' ' '); sum=$(cat say.sh hello people .env | cksum)
run 1 read; said "Nothing was read"; said "say.sh"; said "like secrets: .env, server.txt"; said "no text: picture"; said "say.sh:1"; said "links or projects of their own: link"
grep -q 'ignored.txt' "$at/said" && no "it names what git ignores"; as_it_was
if command -v git >/dev/null; then git init -q .; run 1 read; said "say.sh"; grep -q 'ignored.txt' "$at/said" && no "it names what git ignores"; as_it_was; fi
step "it shows what an AI would read of an app that is there, leaves out secrets, and without a yes writes nothing"

run 0 read --yes; asked "read,read,"; said "main.given, a new file"; said "This looks like a mistake"; said "It says Hi, and its"; said "Who is it for?"; said "To see if it is true: given build"
[ "$(cat say.sh hello people .env | cksum)" = "$sum" ] || no "it changed the code"; grep -q 'Who is it for' .given/noticed.txt || no "what it doesn't know isn't kept"
grep -rq geheim .given && no "a secret is in what was asked"
run 1 read --yes; said "main.given here already"
step "it writes down what the app does, and what it isn't sure of"

run 1 build --yes; said "so none is written"; said "1 is not. Either the code has to change there"; said "it said Hi, Ana"; said "diff say.sh .given/wanted/say.sh"
asked "checks hello,checks main,fix,judge,layout,layout,spec,spec,tester,tester again,"
[ "$(cat say.sh hello people .env | cksum)" = "$sum" ] || no "it changed the code, or what the app saved"; [ ! -e out ] && [ ! -e made ] || no "it made something next to the code"
[ ! -e .given/checking/code/say.sh ] || no "the copy is still there"
step "the checks are tried on a copy of the code, which stays as it was"
python3 -m http.server 47114 --bind 127.0.0.1 >/dev/null 2>&1 & other=$!; sleep 0.5
run 1 check --yes; said "Something answers already"; kill $other; wait $other 2>/dev/null || true
step "nothing is tried on an app that a person has running"
run 0 take say.sh; grep -q 'geheim-1234-geheim' say.sh || no "the hidden line is gone"; run 0 check --yes; [ "$(./hello Ben)" = "Hello, Ben" ] || no "it isn't what the AI wanted"
run 0 build --yes; asked ""
run 0 back 1; said "The code is yours"; [ "$(./hello Ben)" = "Hello, Ben" ] || no "going back changed the code"
step "what the AI wanted can be taken, with the hidden lines as they were"
run 0 change --yes say it louder; [ "$(./hello Ana)" = "HELLO, ANA" ] || no "a file that was taken isn't changed"
echo '# mine' >> say.sh; echo 'It is quick.' >> hello.given; run 0 build --yes; grep -q '# mine' say.sh || no "it wrote over code by hand"
step "after that it goes on like any other app"

cd "$at/large"; mkdir src other; for i in 1 2 3; do yes "echo part $i" | head -c 90000 > src/$i.sh; done; echo hi > other/x.sh
yes 'echo long' | head -c 200000 > src/long.sh
run 0 read --yes src; said "too long to be written by hand: src/long.sh"; asked "notes,notes,notes,read,read,"; grep -q other/x.sh "$at/said" && no "it read more than it was asked to"
step "a large app is read in parts, or only a part of it"
rm main.given hello.given .given/read .given/noticed.txt; cp "$at/drive.py" .
drive no "$given" read --json; said '"question":"Shall your AI read them?","about":"other"'; said '"end":"stopped"'; [ ! -e main.given ] || no "it wrote something after a no"
drive yes "$given" read --json; said '"new":[{"file":"main.given"'; said '"asks":[{"at":"","what":"Who is it for?"}]'; said '"about":"change"'; said '"end":"done"'; [ -s hello.given ] || no "it wrote nothing after a yes"
step "a program can have an app read"
cd "$at"

(export GIVEN_AI=false; run 1 change --yes something else); said "gave no answer"
(export GIVEN_AI=; run 1 change --yes something); said "you haven't said which one"
step "an AI that doesn't answer, or isn't named, is said plainly"
