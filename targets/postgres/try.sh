# Tries what was written in a real Postgres: psql finds it the way it always does, and a database of its own is made there for as long as it takes.
folder=$(mktemp -d) || exit 1
name=given_try_$$_$(date +%s)
made=
asks() { PGCLIENTENCODING=UTF8 PGOPTIONS="${PGOPTIONS-} -c client_min_messages=warning" psql -X -q -A -t -v ON_ERROR_STOP=1 "$@"; }
trap '[ -z "$made" ] || asks -d postgres -c "DROP DATABASE $name" 2> /dev/null; rm -rf "$folder"' EXIT
trap 'exit 1' HUP INT TERM
says() { head -n 4 "$folder/why" | sed "s|$folder/||g"; }
cat > "$folder/ask.json"

if ! asks -d postgres -c "CREATE DATABASE $name" 2> "$folder/why"; then
  why=$(says | tr -s '\n\t' '  ' | sed 's/\\/\\\\/g; s/"/\\"/g; s/[. ]*$/./')
  printf '{"cannot":"Trying what was written needs a Postgres where \\"psql -d postgres\\" may make a database. It makes one of its own, and drops it after. %s"}' "$why"
  exit
fi
made=yes

# A message has no line breaks and no control characters of its own, so all of it is one value to COPY.
asks -d "$name" -v folder="$folder" -c 'CREATE TABLE given_asked (m jsonb)' -c "\\copy given_asked FROM '$folder/ask.json' WITH (FORMAT csv, QUOTE E'\\x01', DELIMITER E'\\x02')" \
  -f "$(dirname "$0")/try.sql" > "$folder/results" 2> "$folder/why" || { echo "Postgres says: $(says)" >&2; exit 1; }
printf '{"results":['
sed '$!s/$/,/' "$folder/results"
printf ']}'
