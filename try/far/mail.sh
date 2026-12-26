#!/bin/sh
# Takes questions and answers from one computer to another, in two branches that only one of them writes to each. So an app can be
# built on a computer that has no AI and no key for one, and the AI is asked on another.
#   there:  try/far/mail.sh send FOLDER REMOTE NAME            until it is stopped
#   here:   try/far/mail.sh answer FOLDER REMOTE NAME 'an AI'  until NAME-asks has a file "done", or it is stopped
set -eu
what=$1 at=$2 remote=$3 name=$4 ai=${5:-}
mkdir -p "$at/asks" "$at/says"; cd "$at"
[ -d mail ] || git init -q mail
git -C mail config core.autocrlf false; git -C mail config user.name try; git -C mail config user.email try@localhost; git -C mail config gc.auto 0
# A branch of its own, with nothing in it but this folder. What was sent before is written over.
send() {
  GIT_INDEX_FILE="$PWD/mail/.git/index-$1"; export GIT_INDEX_FILE; rm -f "$GIT_INDEX_FILE"
  git --git-dir=mail/.git --work-tree="$1" add -A . && t=$(git -C mail write-tree); unset GIT_INDEX_FILE
  [ "$t" = "$(cat "sent-$1" 2>/dev/null)" ] && return 0
  c=$(git -C mail commit-tree -m "$name" "$t") && git -C mail push -qf "$remote" "$c:refs/heads/$name-$1" && echo "$t" > "sent-$1"
}
get() { git -C mail fetch -q --depth 1 "$remote" "+refs/heads/$name-$1:refs/there/$1" 2>/dev/null && git -C mail archive "refs/there/$1" | tar xf - -C "$1"; }
if [ "$what" = send ]; then while :; do send asks || true; get says || true; sleep 3; done; fi
rm -f asks/done # of another time
while [ ! -e asks/done ]; do
  get asks || true
  for q in asks/*; do
    k=${q#asks/}; [ "$k" != done ] && [ -f "$q" ] && [ ! -s "says/$k" ] && [ ! -e "busy-$k" ] && [ "$(ls busy-* 2>/dev/null | wc -l)" -lt 5 ] || continue
    echo "$(date +%T) $k $(wc -c < "$q")"; : > "busy-$k"
    (d=$(mktemp -d); cd "$d"; if sh -c "$ai" < "$OLDPWD/$q" > answer 2> err; then mv answer "$OLDPWD/says.$k"; else cat err answer; fi; cd "$OLDPWD"; rm -r "$d"; [ ! -e "says.$k" ] || mv "says.$k" "says/$k"; rm "busy-$k") &
  done
  send says || true
  sleep 2
done
wait
