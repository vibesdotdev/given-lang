#!/bin/sh
# An app of a hundred files, and two people who work on it, with try/big.py in the place of an AI.
#   try/large.sh ./given
set -eu
given=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
big=$(cd "$(dirname "$0")" && pwd)/big.py
at="$(mktemp -d)/it's here"; mkdir "$at" # a folder can have any name
case "$(uname)" in MINGW* | MSYS*) at=$(cygpath -m "$at"); big=$(cygpath -m "$big"); given=$(cygpath -m "$given"); export PYTHONUTF8=1 ;; esac
# Windows takes no folder away while somebody is in it.
tidied() { ended=$?; cd /; for i in 1 2 3 4 5 6; do rm -rf "$(dirname "$at")" 2>/dev/null && break; sleep 1; done; exit $ended; }
trap tidied EXIT; cd "$at"
export GIVEN_AI="python3 '$big'" TRY_LOG="$at/asked" XDG_CONFIG_HOME="$at/settings" BIG_MARKS="$at/marks"; mkdir marks
unset GIVEN_PASS || true
step() { echo "ok: $*"; }
no() { echo "NOT RIGHT: $*"; tail -40 "$at/said"; exit 1; }
# What Given leaves behind for an interruption can still write there for a second.
again() {
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do rm -rf .given checks given.spec.json out 2>/dev/null && return; sleep 0.5; done
  no "something still writes there after 10 seconds: $(ls -A .given checks given.spec.json out 2>/dev/null)"
}
# What hangs says here where it does. Otherwise only the time of the whole test would be over, and nobody knows why.
soon() {
  until_=$(($(date +%s) + ${TRY_SECONDS:-300})); while kill -0 "$1" 2>/dev/null; do
    [ "$(date +%s)" -lt $until_ ] || { echo "These programs were there:"; case "$(uname)" in MINGW* | MSYS*) powershell -NoProfile -Command 'Get-CimInstance Win32_Process | Sort-Object CreationDate | ForEach-Object { "$($_.ProcessId) of $($_.ParentProcessId) since $($_.CreationDate.ToString("HH:mm:ss")): $($_.CommandLine)" }' | tail -40 ;; *) ps -eo pid,ppid,etime,args | tail -40 ;; esac | cut -c1-300; no "$2 hangs"; }
    sleep 0.1; done
}
run() { want=$1; shift; got=0; : > "$TRY_LOG"; "$given" "$@" > "$at/said" 2>&1 </dev/null & it=$!; soon $it "given $*"; wait $it || got=$?; [ $got = "$want" ] || no "given $* ended with $got and not $want"; }
said() { grep -qF -- "$1" "$at/said" || no "it didn't say: $1"; }
# Which questions were asked: the kind of each, and what it was about when that is one thing.
asked() { cut -f1 "$TRY_LOG" | sort | tr '\n' ',' ; }
most() { awk -F'\t' -v c="$1" '$c > m { m = $c } END { print m + 0 }' "$TRY_LOG"; }
is() { [ "$(sh out/works "$1" "$2" "$3" || true)" = "$4" ] || no "works $1 $2 $3 says: $(sh out/works "$1" "$2" "$3")"; }
put() { sed "$1" "$2" > "$at/x"; cat "$at/x" > "$2"; }
# Ends one program for good. In Git for Windows, kill ends whatever seems to come from it too, and can take somebody else for that.
gone_now() {
  case "$(uname)" in MINGW* | MSYS*) MSYS_NO_PATHCONV=1 taskkill /F /PID "$(cat "/proc/$1/winpid")" >/dev/null || no "I couldn't end $1" ;; *) kill -9 "$1" ;; esac
  wait "$1" 2>/dev/null || true
}
mkdir app; cd app

python3 "$big" make . 100; [ "$(find . -name '*.given' | wc -l)" -eq 111 ] || no "there aren't 111 files"
(export BIG_SLOW=0.2; exec "$given" build --yes) > "$at/said" 2>&1 & building=$!
n=0; until grep -q ' 20/' "$at/said"; do kill -0 $building 2>/dev/null || no "it stopped by itself"; n=$((n + 1)); [ $n -lt 2000 ] || TRY_SECONDS=0 soon $building "the first build"; sleep 0.1; done
gone_now $building; before=$(grep -c . "$TRY_LOG")
run 0 build --yes; said "all 400 checks say"; n=$(grep -c . "$TRY_LOG")
[ $((n + before)) -lt 260 ] || no "it asked $before questions and then $n, so an interruption asks everything again"
[ "$(most 2)" -lt 120000 ] && [ "$(most 3)" -lt 40000 ] || no "a question has $(most 2) letters, and an answer $(most 3)"
is area-9 topic-2 Ana "area 9 topic 1: Ana
area 9 topic 2: Ana"
step "an app of 111 files is built in parts, and an interruption costs only what was not answered yet"
run 0 build --yes; [ -z "$(asked)" ] || no "it asked $(asked)"
sed -i.x 's/"area 3 topic 4: /"area 3 topic four: /' area-3/part/topic-4.given; rm -f area-3/part/*.x; run 0 build --yes; is area-3 topic-5 Ana "area 3 topic four: Ana
area 3 topic 5: Ana"
[ "$(asked)" = "checks area-3/area,checks area-3/part/topic-4,checks area-3/part/topic-5,code area-3/part/topic-4,code area-3/part/topic-5,layout, what is different,part area-3/part/topic-4," ] || no "it asked $(asked)"
step "a change in one line asks only about what rests on it"
printf '# topic 77\n\n`works area-2 topic-77 NAME` prints "new: NAME".\nWithout a name it prints "Who?" and ends with 2.\nA name of more than 20 letters is refused with "Too long", and it ends with 3.\n' > area-2/part/topic-77.given
printf -- '- ./part/topic-77.given\n' >> area-2/area.given; rm area-5/part/topic-9.given; grep -v topic-9 area-5/area.given > x; mv x area-5/area.given
run 0 build --yes; is area-2 topic-77 Zoe "new: Zoe"; [ ! -e out/src/area-5/part/topic-9.sh ] || no "the code of what is gone is still there"
step "a piece comes and a piece goes"
mkdir -p plugins/plain; printf '# plain\n\nNothing is ever printed in colour.\n' > plugins/plain/plain.given; printf -- '- ./plugins/plain/plain.given\n' >> main.given
run 0 build --yes; grep -q '"plugins/plain/plain.given:3"' given.spec.json || no "what the plugin says isn't in the spec"; [ "$(grep -c '^part' "$TRY_LOG")" -eq 1 ] || no "it asked $(asked)"
put 's/in colour/in colour or bold/' plugins/plain/plain.given; run 0 build --yes; grep -q 'colour or bold' given.spec.json || no "a plugin that changed isn't in the spec"
step "a plugin, which is no piece by itself"

again
(export BIG_GARBAGE=part,area-1/part/topic-1 BIG_FORGETS=part BIG_CUT=area-2/part/topic-2 BIG_WRONG=area-3/part/topic-3,area-3/part/topic-4,area-7/part/topic-1; run 0 build --yes); said "right, 10 not"; said "all 400 checks say"
[ "$(grep -c '^fixed' "$TRY_LOG")" -ge 2 ] || no "what went wrong wasn't put right piece by piece"
step "an answer that is nothing, one that ends in the middle, a forgotten line and wrong code each cost only themselves"
again
(export BIG_WRONG=works; run 0 build --yes); said "Putting that right"; said "all 400 checks say"; [ "$(grep -c '^fix' "$TRY_LOG")" -eq 2 ] || no "it asked $(asked)"
step "when most of it is wrong for one reason, it is asked about once"
again
(export BIG_OLD=area-1/part/topic-1,area-1/part/topic-3,area-1/part/topic-4,area-1/part/topic-6; run 0 build --yes); said "396 right, 4 not"; said "all 400 checks say"
[ "$(grep -c 'Putting that right' "$at/said")" -eq 1 ] || no "checks that are wrong for one reason are put right one by one"
step "checks that are wrong for one reason are put right together, also when only one of them is named"

# Two people. Each has a copy, changes something, builds, and then git puts it together.
# Git for Windows gives files the line ends of Windows, so that has to be fine as well. What sh runs needs its own.
g() { git -c core.autocrlf=true -c core.safecrlf=false -c user.name=t -c user.email=t -c init.defaultBranch=main "$@" >"$at/said" 2>&1 || { ended=$?; [ $ended -lt 128 ] || no "git $* ended with $ended"; return $ended; }; }
g init .; printf "*.sh text eol=lf\nworks text eol=lf\n" > .gitattributes; g add -A; g commit -m one
two() { g checkout -q main; g branch -D ana || true; g branch -D ben || true; g checkout -b ana; ana; run 0 build --yes; g add -A; g commit -m ana; g checkout main; g checkout -b ben; ben; run 0 build --yes; g add -A; g commit -m ben; }
clean() { if grep -rlE '^(<<<<<<<|>>>>>>>)' given.spec.json out checks .given --include='*' --exclude-dir=answers --exclude-dir=kept --exclude-dir=tried --exclude-dir=nothing --exclude-dir=checking; then no "there are marks of git left"; fi; g add -A; g commit -m both || true; run 0 build --yes; [ -z "$(asked)" ] || no "it asked again: $(asked)"; }
git branch | grep -q main || no "there is no main"
# Somebody can have another version of Given, which keeps other files out of git.
older() { grep -v '^times$' .given/.gitignore > "$at/x"; echo "$1" >> "$at/x"; cat "$at/x" > .given/.gitignore; }
ana() { put 's/"area 1 topic 1: /"ana: /' area-1/part/topic-1.given; printf '# topic a\n\n`works area-1 topic-a NAME` prints "a: NAME".\nWithout a name it prints "Who?" and ends with 2.\nA name of more than 20 letters is refused with "Too long", and it ends with 3.\n' > area-1/part/topic-a.given; printf -- '- ./part/topic-a.given\n' >> area-1/area.given; }
ben() { put 's/"area 8 topic 1: /"ben: /' area-8/part/topic-1.given; rm area-8/part/topic-9.given; put '/topic-9/d' area-8/area.given; }
two; older ben; g commit -am older; g checkout ana; older ana; g commit -am older; g checkout ben; g merge ana -m both || { git diff > "$at/said"; no "git couldn't put two different pieces together"; }
run 1 check --yes; said "the work of two people was put together"
run 0 build --yes; is area-1 topic-1 Zoe "ana: Zoe"; is area-1 topic-a Zoe "a: Zoe"; is area-8 topic-1 Zoe "ben: Zoe"; [ ! -e out/src/area-8/part/topic-9.sh ] || no "what one of them took away is back"
clean; step "two people who change different pieces"
g checkout main; g merge ben

ana() { put 's/"area 4 topic 1: /"ana: /' area-4/part/topic-1.given; }
ben() { put 's/"Too long"/"Far too long"/' area-4/part/topic-1.given; }
two; if g merge ana -m both; then no "git should not have managed this"; fi
grep -q '^<<<<<<<' out/src/area-4/part/topic-1.sh || no "the code of the piece has no marks"; if grep -q '^<<<<<<<' area-4/part/topic-1.given; then no "the Given has marks"; fi
run 1 check --yes; said "I can: given build"
run 0 build --yes; said "what both changed I look at again"; is area-4 topic-1 Zoe "ana: Zoe"; is area-4 topic-1 a-very-long-name-for-anybody "Far too long"
clean; step "two people who change different sentences of one piece"
g checkout main; g merge ben

ana() { put 's/"area 5 topic 1: /"ana: /' area-5/part/topic-1.given; }
ben() { put 's/"area 5 topic 1: /"ben: /' area-5/part/topic-1.given; }
two; g merge ana -m both && no "git should not have managed this"
run 1 build --yes; said "Two people changed the same lines of area-5/part/topic-1.given"; said "from line 3"
grep -v '^<<<<<<<' area-5/part/topic-1.given | grep -v '^=======' | grep -v '^>>>>>>>' | grep -v '"ben' > "$at/x"; cat "$at/x" > area-5/part/topic-1.given; run 0 build --yes; is area-5 topic-1 Zoe "ana: Zoe"
clean; step "two people who want the same sentence otherwise are told what to do"
g checkout main; g merge ben

ana() { put 's/"area 6 topic 1: /"ana: /' area-6/part/topic-1.given; }
ben() { put 's/"Too long"/"Far too long"/' area-6/part/topic-1.given; }
two; put 's/Far too long"; exit/Far too long"; true by hand; exit/' out/src/area-6/part/topic-1.sh; run 0 check --yes; g add -A; g commit -m hand
if g merge ana -m both; then no "git should not have managed this"; fi
run 1 build --yes; said "at least one of them did it by hand"; said "given take out/src/area-6/part/topic-1.sh"; grep -q 'by hand' out/src/area-6/part/topic-1.sh || no "it wrote over what was done by hand"
run 0 take out/src/area-6/part/topic-1.sh; run 0 build --yes; is area-6 topic-1 Zoe "ana: Zoe"; is area-6 topic-1 a-very-long-name-for-anybody "Far too long"
clean; step "code by hand is never written over, also when git couldn't put it together"

# The same for a small one, whose spec is made whole, and then it grows.
mkdir "$at/small"; cd "$at/small"; python3 "$big" make . 5; run 0 build --yes; [ "$(grep -c '^spec' "$TRY_LOG")" -eq 1 ] || no "a small app is made in parts: $(asked)"
g init .; printf "*.sh text eol=lf\nworks text eol=lf\n" > .gitattributes; g add -A; g commit -m one
ana() { put 's/"area 0 topic 1: /"ana: /' area-0/part/topic-1.given; }
ben() { put 's/"Too long"/"Far too long"/' area-0/part/topic-1.given; }
two; if g merge ana -m both; then no "git should not have managed this"; fi
run 0 build --yes; is area-0 topic-1 Zoe "ana: Zoe"; is area-0 topic-1 a-very-long-name-for-anybody "Far too long"
clean; step "two people who change one piece of a small app"
python3 "$big" make . 60; run 0 build --yes; said "all 240 checks say"; if grep -q '^spec' "$TRY_LOG"; then no "it asked for the whole spec"; fi
[ "$(most 3)" -lt 40000 ] || no "an answer has $(most 3) letters"; is area-5 topic-9 Zoe "area 5 topic 9: Zoe"
step "a small app that becomes a large one"
# Sixty pieces that rest on one sentence are too much for one question.
printf '# names\n\nA name is printed as it was typed.\n' > names.given; printf -- '- ./names.given\n' >> main.given
for f in area-*/part/*.given; do printf 'Names are as ../../names.given says.\n' >> "$f"; done; run 0 build --yes
put 's/as it was typed/exactly as it was typed/' names.given; run 0 build --yes; [ "$(grep -c '^what rests on it' "$TRY_LOG")" -ge 1 ] || no "it asked $(asked)"; [ "$(most 2)" -lt 160000 ] || no "a question has $(most 2) letters"
step "sixty pieces that rest on a sentence that changed are all looked at"
