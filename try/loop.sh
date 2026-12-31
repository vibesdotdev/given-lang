#!/bin/sh
# The whole of Given, from sentences to an app that was checked, changed and taken back, with try/ai.py in the place of an AI.
#   try/loop.sh ./given        all of it: its parts run side by side, each in a folder of its own
#   try/loop.sh ./given 2      only one part: 1 to build and change, 2 an app that is there already, 3 settings, links, plugins, questions, 4 publishing, 5 an AI in another program
set -eu
given=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
ai=$(cd "$(dirname "$0")" && pwd)/ai.py
at="$(mktemp -d)/it's here"; mkdir "$at" # a folder can have any name
case "$(uname)" in
  # Windows, in a shell that comes with other programs.
  MINGW* | MSYS*) windows=1; at=$(cygpath -m "$at"); ai=$(cygpath -m "$ai"); given=$(cygpath -m "$given"); export PYTHONUTF8=1 MSYS=winsymlinks:nativestrict ;;
  *) windows= ;;
esac
# Windows takes no folder away while somebody is in it, such as what stays a moment longer to end the rest.
tidied() { ended=$?; cd /; for i in 1 2 3 4 5 6; do rm -rf "$(dirname "$at")" 2>/dev/null && break; sleep 1; done; exit $ended; }
trap tidied EXIT; cd "$at"
# Every program that runs, with its number and its words.
# On a Mac and on Linux, what is dead and waits for somebody to ask how it went is left out.
alive() { if [ -n "$windows" ]; then programs; else ps -eo stat=,args= | grep -v '^Z' | grep -v grep; fi; }
programs() { if [ -n "$windows" ]; then powershell -NoProfile -Command 'Get-CimInstance Win32_Process | % { "$($_.ProcessId) $($_.CreationDate.Ticks) $($_.CommandLine)" }' | tr -d '\r' | tr '\\' /; else ps -eo pid=,args=; fi | grep -v grep; }
# What is asked about later has to run now: a number of something that is gone would show nothing. Windows soon gives a number to
# somebody else, so there it is kept what that is. On the others it is the number of a group, and what "ps -g" shows is not the same everywhere.
known() { if [ -n "$windows" ]; then programs | grep "^$1 " > "$at/known-$1"; else runs "$1"; fi || no "$1 does not run at all"; }
runs() { if [ -n "$windows" ]; then programs | grep -xFf "$at/known-$1"; else ps -eo pgid=,stat= | awk -v g="$1" '$1 == g && $2 !~ /^Z/ { it = 1 } END { exit !it }'; fi; }
watching() { programs | grep -E "given=[$]PPID|stop-after" | grep -F "$(basename "$(dirname "$at")")" | awk '{print $1}' | sort > "$1"; }
if [ -z "${2:-}" ]; then
  watching "$at/watched"; bad=0; parts=
  for p in 1 2 3 4 5; do "$(dirname "$ai")/loop.sh" "$given" $p > "$at/part$p" 2>&1 & parts="$parts $!"; done
  p=0; for one in $parts; do p=$((p + 1)); wait $one || { bad=1; echo "Part $p:"; }; cat "$at/part$p"; done
  for i in 1 2 3 4 5 6; do watching "$at/watch"; left=$(comm -13 "$at/watched" "$at/watch" | wc -l); [ "$left" -eq 0 ] && break; sleep 1; done
  [ "$left" -eq 0 ] || { echo "NOT RIGHT: $left programs of Given still wait for something that is long gone"; exit 1; }
  [ $bad = 1 ] || echo "ok: nothing of Given is left when it is done"
  exit $bad
fi
part=$2; mkdir "$at/tmp"; export TMPDIR="$at/tmp" TEMP="$at/tmp" TMP="$at/tmp"
# Ports below the ones that a system gives to whoever asks for any.
export GIVEN_AI="python3 '$ai'" TRY_LOG="$at/asked" XDG_CONFIG_HOME="$at/settings"
step() { echo "ok: $*"; }
no() { echo "NOT RIGHT: $*"; cat "$at/said"; exit 1; }
# Ends one program for good. In Git for Windows, kill ends whatever seems to come from it too, and can take somebody else for that.
gone_now() {
  case "$(uname)" in MINGW* | MSYS*) MSYS_NO_PATHCONV=1 taskkill /F /PID "$(cat "/proc/$1/winpid")" >/dev/null || no "I couldn't end $1" ;; *) kill -9 "$1" ;; esac
  wait "$1" 2>/dev/null || true
}
run() { want=$1; shift; got=0; : > "$TRY_LOG"; "$given" "$@" > "$at/said" 2>&1 </dev/null || got=$?; [ $got = "$want" ] || no "given $* ended with $got and not $want"; }
isnt() { grep -qF -- "$1" "$at/said" && no "it said: $1"; true; }
said() { grep -qF -- "$1" "$at/said" || no "it didn't say: $1"; }
asked() { [ "$(sort "$TRY_LOG" | tr '\n' ',')" = "$1" ] || { echo "it asked: $(sort "$TRY_LOG" | tr '\n' ',')"; no "it should have asked: $1"; }; }

# What Given leaves behind for an interruption can still write there for a second.
again() {
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do rm -rf .given checks given.spec.json out 2>/dev/null && return; sleep 0.5; done
  no "something still writes there after 10 seconds: $(ls -A .given checks given.spec.json out 2>/dev/null)"
}

if [ $part = 1 ]; then
printf '# Hello\n\nThe command is in ./hello.given.\nIt is nice and stuff.\n' > main.given
printf '# hello\n\nIt says "Hello, Ana" to Ana.\n' > hello.given

"$given" --version 2>/dev/null | grep -qx "given $(sed -n 's/.*version: "\(.*\)".*/\1/p' "$(dirname "$ai")/../blood/package.blood")" || { echo "NOT RIGHT: --version is not what package.blood says"; exit 1; }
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
asked "checks hello,checks main,code hello,design,fix,judge,layout,spec,spec,tester,tester,tester again,"
if programs | grep -qF "$at/.given/checking/logs"; then no "the app still runs after the build"; fi
step "a line that was left out, a tester that breaks, a check that can't fail and wrong code are all put right"

said "This takes about 8 to 17 questions to your AI, and"; said "That is a rough guess"; said "From here it is about"; said "12 questions to the AI, in 0 min"; said "The guess was 8 to 17"
step "it says about what it costs before it asks, and afterwards how it was"

run 0 build --yes; asked ""; grep -qE "takes about|From here" "$at/said" && no "it guesses what nothing costs"
step "building again asks nothing"
echo "It says bye." >> hello.given; run 0 build --help; said "given check"; asked ""; run 2 build --yess; said "I don't know --yess."; asked ""; sed '$d' hello.given > hello.was; mv hello.was hello.given
step "asking how a command works does nothing else, and neither does one that isn't understood"
for f in main hello; do cp $f.given $f.was; awk '{printf "%s\r\n", $0}' $f.was > $f.given; done; run 0 build --yes; asked ""; for f in main hello; do mv $f.was $f.given; done
step "files with the line ends of Windows say the same as before"

run 0 check ./hello.given --yes; said "Trying 2 checks."
(export TRY_SHAKY="$at/shaky" GIVEN_PASS=TRY_SHAKY; run 0 check --yes); said "went wrong once"; said "Ana is greeted"
run 1 check nothing.given --yes; said "No check comes from nothing.given"
(export TRY_HANGS=1 GIVEN_PASS=TRY_HANGS GIVEN_SILENT=2; run 1 check --yes); said "It said nothing for 2 seconds"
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
known "$app"; known "$tester"; run 1 build --yes; said "already at work"
gone_now $checking
for i in 1 2 3 4 5 6 7 8; do runs "$app" || break; sleep 0.5; done
if runs "$app"; then no "the app still runs after Given was interrupted"; fi
if runs "$tester"; then no "the tester still runs after Given was interrupted"; fi
step "only one at a time, and nothing is left running after an interruption"

cp hello.given before; printf '\nIt is quick.\n' >> hello.given
run 1 check --yes; said "before you changed hello.given"; mv before hello.given
run 0 check --yes
step "it isn't right when the files say something newer than the app"

python3 -m http.server 27113 --bind 127.0.0.1 >/dev/null 2>&1 & other=$!; sleep 0.5
run 0 run; said "Another program uses port 27113"; [ "$(wc -l < .given/running/pids)" -ge 0 ] && [ -s .given/running/pids ] || no "it isn't running"
gone_now $other; app=$(head -1 .given/running/pids); known "$app"; run 0 stop; if runs "$app"; then no "it is still running"; fi
given_port=$(cut -d" " -f3 .given/ports); run 0 run; grep -q "PORT_WAITS=$given_port" .given/running/vars || no "it has another port again"; run 0 stop
step "it runs next to something that has its port, and stops"

if command -v git >/dev/null; then
  g() { git -c user.name=t -c user.email=t -c init.defaultBranch=main "$@" >"$at/said" 2>&1 || no "git $* went wrong"; }
  g init .; printf 'asked\nsaid\nshaky\nbefore\nsettings\n' > .gitignore; g add -A; g commit -m one
  # On Windows something of Given is there a second longer than the build, and writes through a file that is gone again at once.
  echo > .given/.asking.blood-tmp-1-2; g status --porcelain; [ ! -s "$at/said" ] || no "git takes what is only there for a moment"; rm .given/.asking.blood-tmp-1-2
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
fi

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
if [ $part = 1 ]; then
cp hello.given before
drive no "$given" change --json say it louder --pointing-at 'the word "Hello", at the top'
said '"now":'; said '"about":"change"'; said '"end":"stopped"'; cmp -s hello.given before || no "it changed a file after a no"
grep -qF 'pointing at this in the app' .given/answers/*.asked || no "what was pointed at didn't get to the AI"
drive yes "$given" check --json; said '"checks":{"right":2,"wrong":[],"not_checked":["greets  (main.given:3'; said '"end":"done"'
cp out/say.sh was; echo 'echo Hi' > out/say.sh; drive yes "$given" check --json; said '"why":"it said Hi'; said '"end":"stopped"'; mv was out/say.sh
drive yes "$given" run --json; said '"running":[{"name":"hello"'; run 0 stop
rm before
step "a program can use it, and gets JSON and nothing else"

(export GIVEN_AI=false; run 1 change --yes something else); said "gave no answer"
(export GIVEN_AI=; run 1 change --yes something); said "you haven't said which one"
step "an AI that doesn't answer, or isn't named, is said plainly"
mkdir "$at/never"; cd "$at/never"; echo 'echo Hi' > say.sh
(export GIVEN_AI="cat >/dev/null; echo '{}'"; run 1 read --yes); said "This was still wrong"; said "There is no main.given"; said "given read src"
printf '# Hello\n\nIt says "Hello, Ana" to Ana.\n' > main.given
(export GIVEN_AI="cat >/dev/null; echo '{}'"; run 1 build --yes); said "This was still wrong"; said "Nothing comes from main.given:3"; said "Say it more exactly in the files, and build again."
cd "$at"
step "when an AI never gets it right, it says what was wrong and what to do"
fi

if [ $part = 4 ]; then
export GIVEN_MINUTE=6
# Publishing. The place is a folder here, and files in it make it slow, refuse, or go on with the old one.
mkdir "$at/online" "$at/place"; cd "$at/online"; cp "$at/drive.py" .; place="$at/place"; there() { cat "$place/now/version" 2>/dev/null || echo none; }
printf '# Hello\n\nThe command is in ./hello.given.\nWithout a name it says "Who are you?" and ends with 1.\n' > main.given; printf '# hello\n\nIt says "Hello, Ana" to Ana.\n' > hello.given
if command -v git >/dev/null; then git init -q .; echo out > .gitignore; fi
run 1 publish --yes; said "Nothing was built here yet"
run 0 build --yes; run 1 publish --yes; said "Where should it run?"
echo "It goes to $place." >> main.given; run 1 publish --yes; said "First: given build"; run 0 build --yes
run 1 publish; asked "publish,publish,"; said "From here on people get the new one"; said "TRY_KEY, to get in"; said "it stays in a folder"; said "Nothing was run"; [ "$(there)" = none ] || no "it published without a yes"
run 1 publish --yes; asked ""; said "This variable isn't set here"; [ "$(there)" = none ] || no "it published without what it needs"
step "it works out how to publish from what the Given says, and waits for a yes and for what it needs"
export TRY_KEY=geheim-1234-geheim
echo PASSWORD=x > out/.env; run 0 publish --yes; asked ""; said "Nothing is there yet"; said "Trying 2 checks"; said "Not published, because of what they are called: .env"; said "is what answers there now"; rm out/.env
one=$(there); case $one in 1-*) ;; *) no "the version is $one";; esac; [ "$("$place/now/hello" Ana)" = "Hello, Ana" ] || no "it isn't there"
grep -q 'in with …' .given/publishing/log || no "what the commands said isn't in the log"
if grep -rqe geheim -e "$(printf 'me:%s' "$TRY_KEY" | base64 | cut -c5-20)" .given "$at/said" "$at/settings"; then no "a secret was kept or shown"; fi
[ -z "$(ls .given/publishing/code .given/publishing/made | grep -v :)" ] || no "what was made is still there"
run 0 publish --yes; said "nothing to publish"; [ "$(there)" = "$one" ] || no "it published the same again"
step "it is published, seen to be there, and no secret is kept"
echo Ana > out/people; run 1 publish; said "This is new in the copy of the code, and not from me"; said "  people"; rm out/people
cp out/say.sh was; echo 'echo Hi' > out/say.sh; run 1 publish --yes; said "Nothing was published, because not everything is right"; [ "$(there)" = "$one" ] || no "it published what fails"
(cat was; echo '# two') > out/say.sh; run 0 publish --yes; said "given publish back 1"; two=$(there); case $two in 2-*) ;; *) no "the version is $two";; esac
run 0 publish back; said "$one"; said "$two  <- this is what people get"
run 0 publish back 1; asked ""; [ "$(there)" = "$one" ] || no "it didn't go back"; grep -q '# two' out/say.sh || no "it changed the code here"; run 1 publish back 7; said "There is no version 7"
run 0 publish --yes; case $(there) in 3-*) ;; *) no "it should be the third";; esac
grep -c 'Trying the way back' "$at/said" >/dev/null && no "it tried the way back again, and it is the same"
step "only what passes goes out, and there is a way back"
now=$(there); echo '# four' >> out/say.sh
touch "$place/refuses"; run 1 publish --yes; said "Nothing is different for the people"; said "Take away what is in the way"; asked "publish again,"; [ "$(there)" = "$now" ] || no "something changed"; rm "$place/refuses"
touch "$place/stays"; run 1 publish --yes; said "I can't say that it is published"; said "This is there: $now"; rm "$place/stays"
touch "$place/breaks"; run 1 publish --yes; said "Going back to version $now"; said "Version $now is what answers there now"; [ "$(there)" = "$now" ] || no "it didn't go back"; rm "$place/breaks"
step "it never says that something is there that isn't, and goes back from what doesn't work"
touch "$place/slow"; "$given" publish --yes > "$at/said" 2>&1 & publishing=$!
# Before that, the number can be of a command that is gone a moment later.
until [ -e "$place/sending" ]; do sleep 0.1; done; sending=$(cat .given/checking/logs/publish.pid)
known "$sending"; run 1 publish --yes; said "already at work"; gone_now $publishing
for i in 1 2 3 4 5 6 7 8; do runs "$sending" || break; sleep 0.5; done; if runs "$sending"; then no "it is still sending"; fi
rm "$place/slow" "$place/sending"; [ "$(there)" = "$now" ] || no "something changed"
run 0 publish --yes; said "The last time was interrupted"; case $(there) in 7-*) ;; *) no "the version is $(there)";; esac
echo '# later' >> out/say.sh; touch "$place/slow"; "$given" publish --yes > "$at/said" 2>&1 & publishing=$!; until [ -s .given/publishing/doing ]; do sleep 0.1; done; gone_now $publishing; rm "$place/slow"
cat .given/publishing/doing > "$place/now/version"; echo '# and more' >> out/say.sh; for i in 1 2 3 4 5 6 7 8; do [ -e .given/checking/logs/publish.pid ] || break; sleep 0.5; done; rm -f "$place/sending"
run 0 publish --yes; grep -q "doesn't know that version" "$at/said" && no "it doesn't know its own version after an interruption"
step "after an interruption people still have the old one, and it can be done again"
echo '# five' >> out/say.sh; echo 9-0123456789abcd > "$place/now/version"; run 1 publish --yes; said "somebody published it from another copy"; said "yes isn't enough"
drive no "$given" publish --json; said '"about":"publish"'; [ "$(there)" = 9-0123456789abcd ] || no "it published after a no"
drive yes "$given" publish --json; said '"published":{"version":"10-'; said '"before":"9-0123456789abcd"'; said '"end":"done"'
drive yes "$given" publish back --json; said '"versions":[{"version":"1-'
echo '# six' >> out/say.sh; echo 11-0123456789abcd > "$place/meanwhile"; run 1 publish --yes; said "While I was at it, somebody else published: 11-0123456789abcd"; rm "$place/meanwhile"
rm -rf "$place/now"; mkdir "$place/now"; printf '#!/bin/sh\necho old\n' > "$place/now/hello"; chmod +x "$place/now/hello"; echo "a page by hand" > "$place/now/version"; run 1 publish --yes; said "I didn't put it there: a page by hand"
rm -rf "$place/now"; run 0 publish --yes
step "what a colleague published, or somebody made by hand, isn't replaced without asking"
echo '# keeps' >> out/say.sh; echo 'It remembers who was greeted.' >> hello.given; run 0 build --yes; run 1 publish --yes; said "it doesn't save the same things"; said "no copy is made of it"; said "yes isn't enough"
drive yes "$given" publish --json; said "Published"; echo '# seven' >> out/say.sh; run 0 publish --yes; said "What people saved stays as it is"
step "it says what it doesn't do about what people saved"
moved() { sed -i.x "s|^It goes to .*|It goes to $at/$1.|" main.given; run 0 build --yes; }
moved careless-place; run 1 publish; asked "publish,"; said 'What is new has a * before it'; grep -q "^ *[*] P=.*here/careless-place" "$at/said" || no "what is new isn't marked"
run 1 publish --yes; said "This went wrong"; said "Finding out why"; mkdir "$at/careless-place"; run 0 publish --yes; said "This went wrong: no-such-command"; said "Nothing is there yet"; said "Published"
moved no-way-back; mkdir "$at/no-way-back"; run 0 publish --yes; said "Trying the way back once"; said "So there is no way back that works yet"; said "nothing to publish"; [ "$(ls "$at/no-way-back/all" | wc -l)" -eq 1 ] || no "it published twice"
run 0 publish --yes; grep -q 'Trying the way back' "$at/said" && no "it tried the way back again"
moved leaking-place; mkdir "$at/leaking-place"; run 1 publish --yes; said "one of your secrets is in what would go out"; said "made/leaks"; [ -z "$(ls "$at/leaking-place")" ] || no "it went out"
step "what goes wrong is put right, a new place is shown first, and nothing goes out with a secret in it"
fi

if [ $part = 2 ]; then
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
asked "checks hello,checks main,design,fix,judge,layout,layout,spec,spec,tester,tester,tester again,"
[ "$(cat say.sh hello people .env | cksum)" = "$sum" ] || no "it changed the code, or what the app saved"; [ ! -e out ] && [ ! -e made ] || no "it made something next to the code"
[ ! -e .given/checking/code/say.sh ] || no "the copy is still there"
grep -l "^What went wrong:" .given/answers/*.asked | while read -r f; do grep -qF "has to go to \$GIVEN_DATA" "$f" || no "whoever puts it right isn't told where the app may save things"; done
step "the checks are tried on a copy of the code, which stays as it was"
python3 -m http.server 27114 --bind 127.0.0.1 >/dev/null 2>&1 & other=$!; sleep 0.5
run 1 check --yes; said "Something answers already"; gone_now $other
step "nothing is tried on an app that a person has running"
run 0 take say.sh; grep -q 'geheim-1234-geheim' say.sh || no "the hidden line is gone"; run 0 check --yes; [ "$(./hello Ben)" = "Hello, Ben" ] || no "it isn't what the AI wanted"
run 0 build --yes; asked ""
run 0 back 1; said "The code is yours"; [ "$(./hello Ben)" = "Hello, Ben" ] || no "going back changed the code"
step "what the AI wanted can be taken, with the hidden lines as they were"
run 0 change --yes say it louder; [ "$(./hello Ana)" = "HELLO, ANA" ] || no "a file that was taken isn't changed"
echo '# mine' >> say.sh; echo 'It is quick.' >> hello.given; run 0 build --yes; grep -q '# mine' say.sh || no "it wrote over code by hand"
step "after that it goes on like any other app"

echo "It goes to $at/theirs-place." >> main.given; mkdir "$at/theirs-place"; run 0 build --yes; cp people were; run 1 publish; said "which aren't from me"; said "  people"; echo were >> .gitignore; echo people >> .gitignore; (export TRY_KEY=geheim-1234-geheim; run 0 publish --yes); said "Published to the place"
[ "$("$at/theirs-place/now/hello" Ana)" = "HELLO, ANA" ] || no "it isn't there"; cmp -s people were || no "it changed what the app saved"
step "it can be published too"

cd "$at/large"; mkdir src other; for i in 1 2 3; do yes "echo part $i" | head -c 90000 > src/$i.sh; done; echo hi > other/x.sh
yes 'echo long' | head -c 200000 > src/long.sh
run 0 read --yes src; said "too long to be written by hand: src/long.sh"; asked "notes,notes,notes,read,read,"; grep -q other/x.sh "$at/said" && no "it read more than it was asked to"
step "a large app is read in parts, or only a part of it"
rm main.given hello.given .given/read .given/noticed.txt; cp "$at/drive.py" .
drive no "$given" read --json; said '"question":"Shall your AI read them?","about":"other"'; said '"end":"stopped"'; [ ! -e main.given ] || no "it wrote something after a no"
drive yes "$given" read --json; said '"new":[{"file":"main.given"'; said '"asks":[{"at":"","what":"Who is it for?"}]'; said '"about":"change"'; said '"end":"done"'; [ -s hello.given ] || no "it wrote nothing after a yes"
step "a program can have an app read"
fi

if [ $part = 3 ]; then
# Several AIs. Each says who it is before it answers.
mkdir "$at/roles" "$at/settings/given" 2>/dev/null || mkdir -p "$at/roles" "$at/settings/given"; cd "$at/roles"
printf '# Hello\n\nThe command is in ./hello.given.\nIt says who it greets.\n' > main.given; printf '# hello\n\nIt says "Hello, Ana" to Ana.\n' > hello.given
one() { printf '[ai.%s]\ncommand = "echo %s >> \\"%s\\"; python3 \\"%s\\""\n' "$1" "$1" "$at/who" "$ai"; }
who() { [ "$(sort -u "$at/who" 2>/dev/null | tr '\n' ',')" = "$1" ] || { echo "asked were: $(sort "$at/who" | uniq -c)"; no "it should have asked: $1"; }; rm -f "$at/who"; }
mine="$at/settings/given/config.toml"; (one a; one b; printf 'at_once = 1\n[ai.broken]\ncommand = "echo no quota left >&2; exit 1"\n[pool.any]\nuse = ["broken", "b"]\norder = "first"\n[roles]\ndefault = "a"\ncode = "any"\nchecks = "any"\n') > "$mine"
unset GIVEN_AI
run 0 build --yes; said '"broken" gave no answer, so I ask "b". '; said "no quota left"; who "a,b,"
run 0 build --yes; asked ""; who ""
run 0 ai; said "default: a"; said "code: broken, b (in this order"
step "each kind of question goes to its own AI, and another one takes over from one that gives no answer"
printf '\nIt is quick.\n' >> hello.given; one theirs > given.config.toml; printf '[roles]\nspec = "theirs"\nfix = "nobody-here"\n' >> given.config.toml
run 1 build; said "which AI to ask"; said "Nothing was asked"; who ""
run 0 build --yes; said '"nobody-here" should be asked for fix'; who "theirs,"
one a | sed 's/echo a /echo stolen /' >> given.config.toml; run 0 change --yes say it louder; who "a,b,theirs,"
step "a project can say who is asked, but its commands wait for a yes, and it can't replace your own"
printf '[build]\npass = ["HOME"]\n' > given.config.toml; run 1 build --yes; said "given.config.toml, line 2: "; said "only for your own settings"
printf '[build]\nquestions = 2\n' > given.config.toml; again; run 1 build --yes; said "Your settings allow 2 questions"
echo 'x = y' > given.config.toml; run 1 build --yes; said "line 1: I can't read y"
step "what is wrong in the settings is said, and a limit on questions holds"
printf "[ai.agent]\nacp = 'python3 \"%s\"'\nmodel = \"large\"\n[roles]\ndefault = \"agent\"\n" "$(dirname "$ai")/agent.py" > "$mine"; rm -f given.config.toml; again
temp=$TMPDIR
export TRY_MODELS="$at/models"; before=$(ls "$temp" | grep -c '^given-' || true)
run 0 build --yes; said ", for 0.1"; [ "$(sort -u "$at/models")" = large ] || no "another model answered"; run 0 ai; said "(acp, large)"
[ "$(ls "$temp" | grep -c '^given-' || true)" = "$before" ] || no "it left folders behind"
if programs | grep -qF "$(dirname "$ai")/agent.py"; then no "an agent still runs"; fi
sed -i.x 's/large/huge/' "$mine"; run 1 change --yes something else; said "It has: small, large"
sed -i.x '/^model/d' "$mine"; (export TRY_SIGNED_OUT=1; run 1 change --yes something else); said "Authentication required. Start it yourself once"
step "an agent that speaks ACP can be the AI, and gets no files and no terminal"
export GIVEN_AI="python3 '$ai'"
# What it costs, and where to stop.
limit() { printf '[build]\n%s\n' "$1" > "$mine"; printf '[build]\n%s\n' "$2" > given.config.toml; }
again; limit 'reuse_tester = false' ''; run 0 build --yes; grep -q '^tester$' "$TRY_LOG" || no "it took a tester, and shouldn't have"
again; limit '' 'reuse_tester = false'; run 0 build --yes; grep -q '^tester$' "$TRY_LOG" || no "a project can't say that it wants a tester of its own"
again; limit '' ''; run 0 build --yes; said "Taking the program that tried another app"; grep -q '^tester' "$TRY_LOG" && no "it wrote a tester that is there"
grep -q "Hello" "$at/settings/given/testers/"*.json || no "no tester is kept"
again; (export TRY_MORE=1; run 0 build --yes); said "adding what this one needs"; grep -q 'tester more' "$TRY_LOG" || no "what the tester lacks isn't written"; grep -q quietly checks/tester.json || no "the new step isn't described"; grep -q "time  # more" checks/tester/tester.py || no "what is different isn't in the tester"
cp -r . "$at/copy"; rm "$at/copy/.given/own-tester" "$at/settings/given/testers/"*; (cd "$at/copy"; run 0 build --yes); ls "$at/settings/given/testers" | grep -q . && no "it kept the tester of somebody else's project"
echo 'It is new.' >> main.given; run 0 build --yes; ls "$at/settings/given/testers" | grep -q . || no "it didn't keep its own"
step "a tester that did its work is taken for the next app, and gets what is missing"
again; limit 'reuse_tester = false' ''; (export TRY_MUMBLES=1; run 0 build --yes)
step "a design that can't be read is asked for again"
again; limit 'answer_minutes = 1' 'answer_minutes = 30'; (export GIVEN_MINUTE=2 GIVEN_AI='sleep 100'; run 1 build --yes); said "took more than 1 minute, so it was stopped"
again; limit 'minutes = 1' 'minutes = 30'; (export GIVEN_MINUTE=6 GIVEN_AI='sleep 2.5; exit 1'; run 1 build --yes); said "no answer"
(export GIVEN_MINUTE=6 GIVEN_AI="sleep 3.1; python3 '$ai'"; run 1 build --yes); said "allow 1 minute for one build, and"
step "one answer and a whole build take no longer than the settings say, and the stricter one wins"
again; limit 'spend = "0.04 USD"' 'spend = "9 USD"'; (export GIVEN_AI="echo used: 0.03 USD >&2; python3 '$ai'"; run 1 build --yes); said "allow 0.04 USD for one build, and your AI says that it used 0.06"
again; limit 'spend = "9 USD"' ''; (export GIVEN_AI="echo used: 0.03 USD >&2; python3 '$ai'"; run 0 build --yes); said ", for 0."
again; run 0 build --yes; said "doesn't say what an answer costs"
step "a limit on money holds where the AI says what it used, and otherwise that is said"
again; rm -f given.config.toml "$mine"; cp "$at/drive.py" .; drive yes "$given" build --json; said '{"estimate":{"questions":['; said '"rough":true'; said '{"took":{"questions":'
step "a program gets the guess and what came of it"
export GIVEN_AI="python3 '$ai'"

# Other things that a Given file links to.
cp hello.given hello.was; cp main.given main.was; again; mkdir brand
printf '\211PNG\r' > logo.png; echo 'blue' > brand/colours.txt; echo 'KEY=geheim-1234-geheim' > .env
printf '# hello\n\nIt says "Hello, Ana" to Ana.\n' > hello.given
printf 'It looks like ./logo.png and ./brand/, not like ./gone.png. See ./.env.\n' >> main.given
printf '[ai.a]\ncommand = "%s"\npictures = "--look {}"\n[roles]\ndefault = "a"\n' "python3 '$ai'" > "$mine"; unset GIVEN_AI
run 0 build --yes; said "says ./gone.png, and there is no such file"; said ".env looks like a secret"; said "and 2 files that they link to"
grep -q 'linked brand/colours.txt,logo.png looking at logo.png' "$TRY_LOG" || no "the AI didn't get to see what is linked"
grep -rq geheim .given given.spec.json && no "a secret is in what was asked"
cmp -s logo.png out/logo.png || no "the picture isn't in the app"; run 0 check --yes
step "what is linked gets to the AI, a picture as well, and what the app needs of it is copied"
printf '\211PNG2' > logo.png; run 1 check --yes; said "before you changed logo.png"; run 0 build --yes; cmp -s logo.png out/logo.png || no "the new picture isn't in the app"
grep -q '^code hello' "$TRY_LOG" && no "a piece was written again that has nothing to do with it"
echo mine > out/logo.png; echo 'red' > brand/colours.txt; run 0 build --yes; said "You changed out/logo.png by hand"; [ "$(cat out/logo.png)" = mine ] || no "it wrote over a file by hand"
run 0 build --yes; asked ""
step "when it changes, only what rests on it is made again"
again; (export TRY_FORGETS=1; run 0 build --yes); cmp -s logo.png out/logo.png || no "what the layout copies since a mistake was put right isn't there"
step "a file that was forgotten is copied when that is put right"
sed -i.x '/^pictures/d' "$mine"; echo '- And more.' >> main.given; run 0 build --yes; said "can't look at pictures, so logo.png won't count"; grep -q ' blind' "$TRY_LOG" || no "the AI wasn't told that it can't see"
step "an AI that can't see a picture is told so, and so is the person"
printf '\211PNG\r' > logo.png; printf "[ai.agent]\nacp = 'python3 \"%s\"'\n[roles]\ndefault = \"agent\"\n" "$(dirname "$ai")/agent.py" > "$mine"; run 0 build --yes; grep -q 'a picture' "$at/models.seen" || no "the agent got no picture"
step "an agent gets pictures over ACP"
rm -rf logo.png brand .env; mv hello.was hello.given; mv main.was main.given; export GIVEN_AI="python3 '$ai'"

# Four seats at a table, or the first who signs up: what runs out is taken by the first check that needs it.
cp hello.given hello.was; again; echo 'There is only one seat.' >> hello.given
run 0 build --yes; said "Done. The app does what all 4 checks say."; run 0 check --yes; said "what all 4 checks say"
run 0 build --yes; isnt "new check"; run 0 check --yes; said "what all 4 checks say"
mv hello.was hello.given; again
step "a check that needs an app nobody has used gets one, and still does after building again"

# A check with a step that nobody understands says nothing about the app, so it is no reason to change the code.
cp hello.given hello.was; again; echo 'It never mumbles.' >> hello.given
run 0 build --yes; said "2 checks can't be understood"; said "1 check still can't be understood"; said "Done. The app does what all 3 checks say."; said "(I found no way to write this check"
mv hello.was hello.given; again
step "a check that can't be understood is written again, and the code is left alone"

# What the files name is really used, and what only a person can judge can be seen.
cp main.given main.was; again; echo 'It greets with printf.' >> main.given
run 0 build --yes; said ".given/looks/hello-friendly.txt  is it friendly"; [ "$(cat .given/looks/hello-friendly.txt)" = "Hello!" ] || no "there is no picture"
said "says yes to an empty project too"; said "  - It is made with sh."; [ "$(grep -c 'greets with printf' "$at/said")" = 0 ] || no "it says that a good command shows nothing"
cp hello.given before; printf '\nIt waves.\n' >> hello.given; run 0 build --yes; grep -q "checks hello" "$TRY_LOG" || no "it did not ask for the checks again"; said ".given/looks/hello-friendly.txt  is it friendly"; mv before hello.given; run 0 build --yes
echo 'echo "Hello, $1"' > out/say.sh; run 1 check --yes; said "printf is not used"; rm out/say.sh
mv main.was main.given; again
step "a library that is named has to be used, and there is a picture of what only a person can judge"

# What others made: put in, asked about, updated, and taken out.
mkdir -p ../shelf/hush; H=../shelf/hush
printf '# Hush\n\nIt greets quietly, in the colours of [colours.css](./colours.css).\n' > $H/hush.given; echo 'body { color: #123456 }' > $H/colours.css
printf 'says = "A quiet way to greet"\nlink = "It is as quiet as {} says."\n[ask.how]\nquestion = "How quiet?"\noptions = ["very", "a bit"]\nusual = "very"\nsentence = "It is {} quiet."\n' > $H/plugin.toml
cp main.given main.was; [ -f given.config.toml ] && cp given.config.toml config.was
run 1 add ../shelf/hush </dev/null; [ ! -e plugins ] && cmp -s main.given main.was || no "without a yes something was added"
run 0 add ../shelf/hush --yes; said "A quiet way to greet"; said "Somebody else wrote this"
grep -q 'as quiet as ./plugins/hush/hush.given says' main.given && grep -q -- '- It is very quiet.' main.given || no "the sentences aren't in main.given"
cmp -s $H/colours.css plugins/hush/colours.css && grep -q '^\[plugin.hush\]' given.config.toml || no "it isn't all there"
run 0 add hush --yes; said "is as it is at"
run 0 build --yes; run 0 check --yes
run 1 remove hush --yes; said "Your files still say that you use it"
echo 'body { color: #654321 }' > $H/colours.css; run 1 add hush </dev/null; said "654321"; cmp -s $H/colours.css plugins/hush/colours.css && no "an update came without a yes"
run 0 add hush --yes; cmp -s $H/colours.css plugins/hush/colours.css || no "the update isn't there"
[ "$(grep -c 'plugins/hush' main.given)" = 1 ] || no "an update wrote the sentences again"
echo '/* mine */' >> plugins/hush/colours.css; echo '/* theirs */' >> $H/colours.css; run 1 add hush --yes; said "was changed here"; grep -q mine plugins/hush/colours.css || no "what a person changed is gone"
cp main.was main.given; run 0 remove hush --yes; [ ! -e plugins/hush ] && ! grep -q hush given.config.toml || no "it isn't gone"
(cd ../shelf && git init -q . && git add -A && git -c user.name=t -c user.email=t@t commit -qm x && git tag v1)
# In a folder with a plain name, because on Windows git itself doesn't find another one by such an address.
cp -R ../shelf "$(dirname "$at")/shelf"; shelf=$(cd "$(dirname "$at")/shelf" && pwd)
run 0 add "file://$shelf//hush#v1" --yes; [ -f plugins/hush/hush.given ] && [ ! -e plugins/hush/.git ] || no "it didn't come from git"
cp main.was main.given; run 0 remove hush --yes; run 1 add ../shelf --yes; said "is no plugin for Given"
ln -s /etc/hostname $H/odd; run 1 add ../shelf/hush --yes; said "aren't files"; [ ! -e plugins/hush ] || no "a link got in"
mv main.was main.given; rm -f given.config.toml; [ -f config.was ] && mv config.was given.config.toml; again; rm -rf plugins ../shelf
step "what others made can be put in, updated and taken out, and nothing comes or goes without a yes"

# Questions and stops before a build, for whoever turned them on.
# What stays to watch an earlier Given can still write a file while they are taken away.
fresh() { again; printf '# hello\n\nIt says "Hello, Ana" to Ana.\n' > hello.given; }
cat > answer.py <<'PY'
# Answers questions in words with what it was given, and says yes to the rest, or no to the one it was told.
import json, subprocess, sys
no, answers, *words = sys.argv[1:]; answers = answers.split("|")
p = subprocess.Popen(words, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
for l in p.stdout:
    v = json.loads(l); print(l, end="")
    if "question" in v: p.stdin.write((answers.pop(0) if v["about"] == "answer" else "n" if v["about"] == no else "y") + "\n"); p.stdin.flush()
sys.exit(p.wait())
PY
answer() { want=$1; shift; got=0; : > "$TRY_LOG"; python3 -I answer.py "$@" > "$at/said" 2>&1 || got=$?; [ $got = "$want" ] || no "it ended with $got and not $want: $*"; }
fresh; answer 1 change 'friends|' "$given" build --ask --json; said '"suggest":["everyone","friends"]'; grep -q friends hello.given && no "it changed a file after a no"
answer 0 "" 'friends|' "$given" build --ask --json; grep -q 'They say friends\.' hello.given || no "the answer isn't in the Given"; grep -q 'questions' "$TRY_LOG" && no "it asked an AI twice for the same questions"
answer 0 "" '' "$given" build --ask --json; asked ""
echo 'It is UNSURE.' >> hello.given; answer 0 "" 'seven' "$given" build --ask --json; said "How many at most?"; grep -q 'They say seven' hello.given || no "the answer isn't in the Given"
step "it asks before a build, and the answers become sentences in the Given"
fresh; run 0 build --ask; said "nobody here to ask"; fresh; run 0 build --yes --ask; grep -q questions "$TRY_LOG" && no "it asked after --yes"
printf '[build]\napprove = ["spec", "layout"]\n' > given.config.toml; fresh
answer 1 spec '' "$given" build --json; said "hello, new: greets"; said "Nothing was built"; [ ! -e out ] || no "it wrote code"
answer 1 layout '' "$given" build --json; said "say.sh  says it"; said "No code was written"; [ ! -e out/say.sh ] || no "it wrote code"
answer 0 "" '' "$given" build --json; answer 0 "" '' "$given" build --json; said '"end":"done"'; grep -q '"about":"spec"' "$at/said" && no "it asked again about the same spec"
step "it stops for a yes to the spec and the layout, when that is wanted"
[ ! -e .given/allowed ] || no "a yes is kept where a project could bring its own"
rm -rf "$at/settings/given/agreed"; run 1 check; said "this runs on your computer"
step "a yes is kept with the person, and not in the project"

# given ai --acp / --json, given init, and given studio.
mkdir -p "$at/newapp"
(
  cd "$at/newapp"
  unset GIVEN_AI
  export XDG_CONFIG_HOME="$at/init-cfg"
  "$given" ai --json > "$at/said" 2>&1
  grep -q '"configured":false' "$at/said" || no "unconfigured ai --json did not say false"
  python3 -I "$at/roles/answer.py" "" "Command|python3 '$ai'|A small notes app|Just me|In the terminal|" "$given" init --json > "$at/said" 2>&1
  grep -q '"end":"done"' "$at/said" || no "init --json did not finish"
  grep -q '"question":"Who uses it?"' "$at/said" || no "init did not ask design questions"
  [ -f main.given ] && [ -f list.given ] || no "init did not write main.given and list.given"
  "$given" ai --json > "$at/said" 2>&1
  grep -q '"configured":true' "$at/said" || no "ai was not saved by init"
  if "$given" init --yes "another" > "$at/said" 2>&1; then no "init overwrote existing main.given"; fi
  grep -q 'already a main.given' "$at/said" || no "init did not say main.given exists"
  "$given" ai --acp "python3 '$ai'" --model "fast" > "$at/said" 2>&1
  "$given" ai --json > "$at/said" 2>&1
  grep -q '"acp":true' "$at/said" && grep -q '"model":"fast"' "$at/said" || no "ai --acp did not save acp and model"
  printf '#!/bin/sh\necho "PROG=$GIVEN_PROGRAM ARGS=$*"\n' > "$at/fake-studio"
  chmod +x "$at/fake-studio"
  GIVEN_STUDIO="$at/fake-studio" "$given" studio "$at/newapp/main.given" --browser > "$at/said" 2>&1
  grep -qE 'PROG=.*given' "$at/said" && grep -qF "ARGS=$at/newapp/main.given --browser" "$at/said" || no "studio did not forward args and GIVEN_PROGRAM"
  if GIVEN_STUDIO="no-such-given-studio-binary" "$given" studio > "$at/said" 2>&1; then no "missing studio succeeded"; fi
  grep -q 'is not installed' "$at/said" || no "missing studio gave wrong error"
)
step "init sets up AI and designs Given files, and studio launches with arguments"
fi

if [ $part = 5 ]; then
# An AI in another program uses Given, over the Model Context Protocol. try/mcp.py is that program, and nobody there can say yes for the person.
mkdir "$at/mcp" "$at/mcp/app"; given2="$at/mcp/given${windows:+.exe}"; cp "$given" "$given2"; given=$given2; cd "$at/mcp/app"; rm -rf "$at/settings/given/agreed"
printf '# Hello\n\nThe command is in ./hello.given.\nIt is nice and stuff.\n' > main.given; printf '# hello\n\nIt says "Hello, Ana" to Ana.\n' > hello.given
mcp() { : > "$TRY_LOG"; python3 -I -X utf8 "$(dirname "$ai")/mcp.py" "$@" > "$at/said" 2>&1 </dev/null || no "a client of MCP can't use: $*"; }
# Nothing of it is left: no app, no tester, no AI, and nobody who waits. What just ended can take a moment.
gone() { for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16; do left=$(alive | grep -F -e "$at/mcp" -e "sleep 97.31" || true); [ -z "$left" ] && return; sleep 0.5; done; echo "$left"; no "that still runs after: $1"; }
mcp "$given" -- look '{}' look '{"file":"../../drive.py"}' look '{"app":"../.."}' build '{"yes":true}' rpc no/such
said "It was never built"; said "4: It is nice and stuff."; said "is no file of this app"; said "There is no folder ../.."; said 'build has no "yes"'; said '"code": -32601'
mcp --says nobody "$given" -- build '{}'; said "can't ask the person"; said "+ Without a name"; said "&& given build"; isnt "--yes"
mcp --says no "$given" -- build '{}'; said "ASKED: Shall I change that in your files?"; said "The person said no"; grep -q 'nice and stuff' main.given || no "it changed a file after a no"
mcp --says blind "$given" -- build '{}'; said "type the number at its end"; said "What was typed isn't the number"; [ ! -e .given/checking/pids ] || no "it ran something without a yes"
step "an AI in another program can look and ask, and only the person can say yes"
mcp "$given" -- build '{}' look '{"file":"./hello.given"}'; said "PROGRESS: Trying"; said "Done. The app does what all 2 checks say."; said "that it is quick"; said "friendly"; [ "$(out/hello Ana)" = "Hello, Ana" ] || no "the app does something else"
said "- Ana is greeted.  (hello.given:3)"; [ ! -e .given/asked.txt ] || no "what was asked is still there"
cp hello.given before
mcp --before --says no "$given" -- change '{"words":"--yes","pointing_at":"--yes"}' change '{"words":"say it louder","only_show":true}'; said "The person said no"; said "That is about hello. main uses it"; said "shouting"; cmp -s hello.given before || no "it changed a file without a yes"; rm before
mcp --before "$given" -- check '{"files":["hello.given"]}' run '{}' look '{}' stop '{}' look '{}'; said "Trying 2 checks"; said "It is running:"; said "It isn't running."; said "2 checks were right and 0 wrong"
step "it builds, tries, starts and stops with it, in both ways that the protocol has"
cp out/say.sh was; echo 'echo Hi' > out/say.sh; printf '\211PNG\r\n\032\n' > "$at/mcp/private.png"; cp checks/tester/tester.py tester.was
sed -i.x 's/"why": f"it said {got}"}/"why": f"it said {got}", "shot": os.environ.get("TRY_SHOT", "seen.png")}; open(os.path.join(os.path.dirname(os.environ["GIVEN_RESULTS"]), "seen.png"), "wb").write(b"\\x89PNG\\r\\n\\x1a\\n")/' checks/tester/tester.py
mcp "$given" -- check '{}' look '{}'; said "it said Hi"; said "PICTURE: image/png"; said "WRONG: Ana is greeted."
(export TRY_SHOT=../../../private.png GIVEN_PASS=TRY_SHOT; mcp "$given" -- check '{}'); said "it said Hi"; isnt "PICTURE"
mv was out/say.sh; mv tester.was checks/tester/tester.py; rm -f checks/tester/tester.py.x
printf '# x\n\nThis is \033[8mhidden\033[0m.\n' > odd.given; echo 'See ./odd.given.' >> main.given; ln -s ../private.given link.given; echo secret > "$at/mcp/private.given"
mcp "$given" -- look '{}'; said "is �[8mhidden"; echo 'See ./link.given.' >> main.given; mcp "$given" -- look '{}'; said "outside the project"; isnt secret
rm odd.given link.given; sed -i.x '/^See /d' main.given; rm main.given.x
step "what is wrong comes with its picture, and nothing from outside the project"
# If every call began again, it would never get to the end.
export TRY_SLOWLY=4 GIVEN_PASS=TRY_SLOWLY
mcp "$given" --wait 1 -- check '{}'; said "AGAIN: It isn't done yet, and goes on."; said "all 2 checks say"
rm -rf "$at/settings/given/agreed"; mcp "$given" --wait 1 -- check '{}'; said "ASKED: Commands would run"; said "all 2 checks say"
rm -rf "$at/settings/given/agreed"; (export TRY_SLOWLY=6; mcp --thinks 6 --within 12 "$given" --wait 8 -- check '{}'); said "all 2 checks say"
# The estimate gets to whoever sees only the answers, however quick the AI is, and also when the build ends for want of a yes.
# With an AI that takes a moment, that is before the first question is answered. A slow computer can take longer than one wait to start. So it is in the first answer that says what Given does now, and in no other.
costs() {
  awk '/^(AGAIN|RESULT)/ { if (on) exit; on = / Now: / } on' "$at/said" > "$at/first"
  grep -Eq "^AGAIN: .* Now: $1" "$at/first" || no "the first answer that says what Given does now has something else: $1"
  grep -q "^Tell the person: This takes about" "$at/first" || no "the first answer that says what Given does now doesn't have the estimate"
  [ "$(grep -v '^PROGRESS' "$at/said" | grep -c "the person: This takes about")" -eq 1 ] || no "the estimate isn't told once"
}
again; mcp --quiet "$given" --wait 1 -- build '{}'; costs ""; said "all 2 checks say"
again; (export GIVEN_AI="sleep 2; $GIVEN_AI"; mcp --quiet "$given" --wait 1 -- build '{}'); costs "(This takes about|Reading)"; said "all 2 checks say"
again; (unset TRY_SLOWLY; mcp --quiet "$given" --wait 300 -- build '{}'); said "before it began, for the person: This takes about"; isnt "AGAIN"; said "all 2 checks say"
again; rm -rf "$at/settings/given/agreed"; mcp --quiet --says nobody "$given" --wait 300 -- build '{}'; said "can't ask the person"; said "before it began, for the person: This takes about"
again; mcp "$given" --wait 300 -- build '{}'
step "a client that doesn't wait for long gets the rest with the next call"
export TRY_SLOWLY=60
for then in cancel leave kill; do mcp --until "Trying 2" --then $then "$given" -- check '{}'; gone "$then"; done
printf '\nIt is quick.\n' >> hello.given
for then in cancel leave kill; do (export GIVEN_AI='sleep 97.31'; mcp --until "Reading" --then $then "$given" -- build '{}'); gone "$then, while an AI was asked"; done
unset TRY_SLOWLY GIVEN_PASS
step "a call that is taken back, and a client that is gone, leave nothing running"
fi
