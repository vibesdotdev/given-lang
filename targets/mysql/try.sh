# Tries what was written in a real MySQL: mysql finds it the way it always does, and a database of its own is made there for as long as it takes.
folder=$(mktemp -d) || exit 1
name=given_try_$$_$(date +%s)
made=
asks() { mysql --default-character-set=utf8mb4 --batch --raw --skip-column-names --max-allowed-packet=1G "$@"; }
trap '[ -z "$made" ] || asks -e "DROP DATABASE $name" 2> /dev/null; rm -rf "$folder"' EXIT
trap 'exit 1' HUP INT TERM
says() { head -n 4 "$folder/why"; }
cat > "$folder/ask.json"

if ! asks -e "CREATE DATABASE $name" 2> "$folder/why" > /dev/null; then
  why=$(says | tr -s '\n\t' '  ' | sed 's/\\/\\\\/g; s/"/\\"/g; s/[. ]*$/./')
  printf '{"cannot":"Trying what was written needs a MySQL where \\"mysql\\" may make a database. It makes one of its own, and drops it after. %s"}' "$why"
  exit
fi
made=yes
wrong() { echo "MySQL says: $(says)" >&2; exit 1; }

# In parts, as MySQL takes no more than so much at once, and as numbers, so that nothing in it means anything to anyone on the way.
{
  echo 'CREATE TABLE given_try_asked (n INTEGER AUTO_INCREMENT PRIMARY KEY, part LONGBLOB NOT NULL);'
  od -An -v -tx1 "$folder/ask.json" | tr -d ' \n' | fold -w 2000000 | sed "s/^/INSERT INTO given_try_asked (part) VALUES (X'/; s/\$/');/"
  echo
  sed '/^-- And then each of them/,$d' "$(dirname "$0")/try.sql"
} > "$folder/first.sql"
asks "$name" < "$folder/first.sql" > "$folder/files" 2> "$folder/why" || wrong

# What was written, as it is on disk now. The rules stand aside while a situation is put there.
while IFS= read -r file; do
  [ -r "$file" ] || { echo "$file is gone, or can't be read." >&2; exit 1; }
  sed -e '/FOR EACH ROW$/{
n
s/^BEGIN$/given: BEGIN\
  IF @given_trying THEN LEAVE given; END IF;/
}' -e 's/^  IF @given_undoes THEN LEAVE given;/  IF @given_undoes OR @given_trying THEN LEAVE given;/' "$file"
done < "$folder/files" > "$folder/all.sql" || exit 1
sed '1,/^-- And then each of them/d' "$(dirname "$0")/try.sql" >> "$folder/all.sql"
asks "$name" < "$folder/all.sql" > "$folder/tries.sql" 2> "$folder/why" || wrong
asks "$name" < "$folder/tries.sql" > "$folder/results" 2> "$folder/why" || wrong
printf '{"results":['
sed '$!s/$/,/' "$folder/results"
printf ']}'
