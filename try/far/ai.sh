#!/bin/sh
# The AI for a computer that has none, such as one of GitHub's. It reads a question and gives the answer that is known for it.
# When there is none yet, it puts the question where try/far/mail.sh takes it to somebody who has an AI, and waits.
#   GIVEN_AI="sh '…/try/far/ai.sh' '/a/folder'"
set -eu
at=$1; mkdir -p "$at/asks" "$at/says"
new=$(mktemp "$at/new.XXXXXX"); cat > "$new"; k=$(git hash-object --no-filters "$new")
if [ ! -s "$at/says/$k" ]; then
  [ -z "${FAR_ALONE:-}" ] || { mv "$new" "$at/asks/$k"; echo "Nobody has answered $k yet." >&2; exit 1; }
  mv "$new" "$at/asks/$k"; n=0
  until [ -s "$at/says/$k" ]; do n=$((n + 1)); [ $n -lt 900 ] || { echo "No answer came to $k." >&2; exit 1; }; sleep 2; done
fi
rm -f "$new"; echo "$k" >> "$at/used"; cat "$at/says/$k"
