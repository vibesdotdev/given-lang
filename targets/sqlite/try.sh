# The same as try.mjs, for a computer with the program sqlite3 and neither Node, Bun nor Deno. sqlite3 can't act on what went wrong, so this takes
# three steps, each in SQL: write one script with every change, run it, and put together what came out. What failed is known by its line.
folder=$(mktemp -d) || exit 1
trap 'rm -rf "$folder"' EXIT
trap 'exit 1' HUP INT TERM
cd "$folder" || exit 1
cat > ask.json
: > own # instead of the settings someone has for themselves

sqlite3 -batch -bail -init own all.db > script <<'SQL' || exit 1
PRAGMA synchronous = OFF;
CREATE TABLE told AS SELECT m, json_extract(m, '$.told') AS names, json_extract(m, '$.dir') || '/' AS dir, json_type(m, '$.program.me') IS NOT NULL AS me
  FROM (SELECT CAST(readfile('ask.json') AS TEXT) AS m);
CREATE TABLE things AS SELECT key AS k, json_extract(value, '$.list') AS list, printf('"%w"', json_extract(value, '$.table')) AS name,
  json_extract(value, '$.table') AS bare, json_extract(value, '$.fields') AS fields FROM told, json_each(names, '$.things');
CREATE TABLE cases AS SELECT key AS c, json_extract(value, '$.world') AS world, json_extract(value, '$.me') AS who, json_extract(value, '$.change') AS a, json_extract(value, '$.change.do') AS does
  FROM told, json_each(m, '$.cases');
CREATE TABLE situations AS SELECT c, world FROM (SELECT c, world, lag(world) OVER (ORDER BY c) AS was FROM cases) WHERE was IS NULL OR was <> world;
-- One that is gone is a mistake in the script, where it would have been.
CREATE TABLE files AS SELECT name, coalesce(CAST(readfile(dir || name || '.sql') AS TEXT), 'SELECT * FROM "' || name || '.sql, which is gone";') AS text
  FROM told, (SELECT value AS name FROM told, json_each(names, '$.files') UNION SELECT value FROM told, json_each(names, '$.rules') WHERE value IS NOT NULL UNION SELECT 'sets/' || value FROM told, json_each(names, '$.sets')
    UNION SELECT 'sets/' || value FROM told, json_each(names, '$.numbers') UNION SELECT 'changes/' || value FROM told, json_each(names, '$.everys') WHERE value IS NOT NULL
    UNION SELECT 'changes/' || json_extract(value, '$.file') FROM told, json_each(names, '$.buttons')
    UNION SELECT DISTINCT 'changes/answer-' || bare FROM cases JOIN things ON list = json_extract(a, '$.set') WHERE does = 'answer' UNION SELECT 'schema');

-- Every row that is put in: those of each situation, and the one that a change adds. `at` is 1 for that.
CREATE TABLE puts AS SELECT c, at, 'INSERT INTO ' || name || ' (' || group_concat(printf('"%w"', v.key), ', ') || ') VALUES (' || group_concat(CASE v.type WHEN 'null' THEN '''''' ELSE quote(v.atom) END, ', ') || ');' AS text
  FROM (SELECT c, 0 AS at, name, x.id AS i, x.value AS vals FROM situations, things, json_each(world, '$."' || list || '"') AS x
    UNION ALL SELECT c, 1, name, 0, json_extract(a, '$.row') FROM cases JOIN things ON list = json_extract(a, '$.set') WHERE does = 'add'), json_each(vals) AS v GROUP BY c, at, name, i;

-- What the files of buttons and answers call `:name`.
CREATE TABLE given AS SELECT c, f.key AS name, f.type, f.atom FROM cases, told, json_each(world, '$."' || json_extract(names, '$.buttons[' || json_extract(a, '$.button') || '].list') || '"') AS x, json_each(x.value) AS f
    WHERE does = 'press' AND json_extract(x.value, '$.id') = json_extract(a, '$.id')
  UNION ALL SELECT c, json_extract(f.value, '$.name'), json_type(f.value, '$.blank'), json_extract(f.value, '$.blank') FROM cases JOIN things ON list = json_extract(a, '$.set'), json_each(fields) AS f WHERE does = 'answer'
  UNION ALL SELECT c, f.key, f.type, f.atom FROM cases, json_each(a, '$.with') AS f WHERE does = 'answer'
  UNION ALL SELECT c, 'id', 'integer', json_extract(a, '$.id') FROM cases WHERE does = 'answer';

-- The query for what is there, as one line of JSON after which case it is and when it was asked.
CREATE TABLE sees AS SELECT ', ''world'', json_object(' || (SELECT group_concat(quote(list) || ', (SELECT json_group_array(json_object(''id'', id'
      || coalesce((SELECT group_concat(', ' || quote(json_extract(value, '$.name')) || printf(CASE json_extract(value, '$.flag') WHEN 1 THEN ', json(CASE "%w" WHEN 1 THEN ''true'' ELSE ''false'' END)' ELSE ', "%w"' END, json_extract(value, '$.name')), '')
        FROM json_each(fields)), '') || ')) FROM (SELECT * FROM ' || name || ' ORDER BY id))', ', ') FROM things)
  || '), ''sets'', json_object(' || coalesce((SELECT group_concat(quote(key) || printf(', (SELECT json_group_array(id) FROM (SELECT id FROM "%w" ORDER BY id))', value), ', ') FROM json_each(names, '$.sets')), '')
  || '), ''numbers'', json_object(' || coalesce((SELECT group_concat(quote(key) || printf(', (SELECT value FROM "%w")', value), ', ') FROM json_each(names, '$.numbers')), '') || '));' AS text FROM told;
CREATE TABLE asking AS SELECT c, me, CASE WHEN me THEN 'UPDATE given_me SET who = ' || who || ';' ELSE '' END AS text FROM cases, told;

-- The script: `step` is the order within a case, and 6 is the change itself.
CREATE TABLE parts (c INTEGER, step INTEGER, nth INTEGER, text TEXT);
INSERT INTO parts SELECT -1, 0, key, text FROM told, json_each(names, '$.files') JOIN files ON files.name = value;
-- New things get the lowest id that nobody has, or had since the change began, as they do for Given.
INSERT INTO parts VALUES (-1, 1, -1, 'CREATE TABLE given_try_gone (kind TEXT, id INTEGER);');
INSERT INTO parts SELECT -1, 1, k, 'DELETE FROM ' || name || printf('; DROP VIEW "given_next_%w"; CREATE VIEW "given_next_%w" AS SELECT min(n) AS id FROM (SELECT 1 AS n UNION SELECT id + 1 FROM ', bare, bare) || name
    || ' UNION SELECT id + 1 FROM given_try_gone WHERE kind = ' || quote(list) || ') WHERE n NOT IN (SELECT id FROM ' || name || ' UNION ALL SELECT id FROM given_try_gone WHERE kind = ' || quote(list) || ');'
    || printf(' CREATE TRIGGER "given_try_gone_%w" BEFORE DELETE ON ', bare) || name || ' BEGIN INSERT INTO given_try_gone VALUES (' || quote(list) || ', OLD.id); END;' FROM things;
INSERT INTO parts SELECT -1, 2, x.id, text FROM told, json_each(names, '$.sets') AS x JOIN files ON files.name = 'sets/' || value;
INSERT INTO parts SELECT -1, 3, x.id, text FROM told, json_each(names, '$.numbers') AS x JOIN files ON files.name = 'sets/' || value;
INSERT INTO parts VALUES (-1, 4, 0, '.save bare.db');
INSERT INTO parts SELECT -1, 5, 0, '.open :memory:' || char(10) || text FROM files WHERE name = 'schema' AND NOT EXISTS (SELECT 1 FROM cases); -- at least see that it is accepted
INSERT INTO parts SELECT c, 0, 0, '.open :memory:' || char(10) || '.restore bare.db' || char(10) || 'PRAGMA foreign_keys = OFF;' FROM situations;
INSERT INTO parts SELECT c, 1, 0, text FROM puts WHERE at = 0;
INSERT INTO parts SELECT c, 2, key, text FROM situations, told, json_each(names, '$.rules') JOIN files ON files.name = value; -- after what is there already, as when an existing database gets them
INSERT INTO parts SELECT c, 3, 0, '.save start.db' FROM situations;
INSERT INTO parts SELECT c, 4, 0, '.open :memory:' || char(10) || '.restore start.db' || char(10) || '.parameter init' || char(10) || 'PRAGMA recursive_triggers = ON; PRAGMA foreign_keys = ON;' FROM cases;
INSERT INTO parts SELECT c, 4, 1, 'INSERT OR REPLACE INTO temp.sqlite_parameters VALUES (' || quote(':' || replace(replace(lower(name), '-', '_'), ' ', '_')) || ', ' || CASE type WHEN 'null' THEN '''''' ELSE quote(atom) END || ');' FROM given;
-- What was refused left everything as it was, so that is asked before. What "my notes" are depends on who is looking.
INSERT INTO parts SELECT c, 5, 0, CASE WHEN me THEN 'BEGIN; ' ELSE '' END || asking.text || ' SELECT json_object(''c'', ' || c || ', ''when'', ''before''' || sees.text || CASE WHEN me THEN ' ROLLBACK;' ELSE '' END FROM asking, sees;
INSERT INTO parts SELECT c, 6, 0, 'BEGIN; DELETE FROM given_try_gone; ' || text FROM asking;
INSERT INTO parts SELECT c, 6, 1, text FROM puts WHERE at = 1;
INSERT INTO parts SELECT c, 6, 1, 'DELETE FROM ' || name || ' WHERE id = ' || json_extract(a, '$.id') || ';' FROM cases JOIN things ON list = json_extract(a, '$.set') WHERE does = 'remove';
INSERT INTO parts SELECT c, 6, 1, 'UPDATE ' || name || ' SET ' || (SELECT group_concat(printf('"%w" = ', key) || CASE type WHEN 'null' THEN '''''' ELSE quote(atom) END, ', ') FROM json_each(a, '$.with')) || ' WHERE id = ' || json_extract(a, '$.id') || ';'
  FROM cases JOIN things ON list = json_extract(a, '$.set') WHERE does = 'set';
INSERT INTO parts SELECT c, 6, 1, text FROM cases, told JOIN files ON files.name = 'changes/' || CASE does WHEN 'press' THEN json_extract(names, '$.buttons[' || json_extract(a, '$.button') || '].file')
  WHEN 'tick' THEN json_extract(names, '$.everys[' || json_extract(a, '$.every') || ']') WHEN 'answer' THEN 'answer-' || (SELECT bare FROM things WHERE list = json_extract(a, '$.set')) END;
INSERT INTO parts SELECT c, 6, 2, CASE WHEN me THEN 'UPDATE given_me SET who = NULL; ' ELSE '' END || 'COMMIT;' FROM asking;
INSERT INTO parts SELECT c, 7, 0, 'SELECT json_object(''c'', ' || c || ', ''when'', ''why'', ''why'', ' || CASE WHEN EXISTS (SELECT 1 FROM files WHERE name = 'rules/zz_refused') THEN '(SELECT why FROM given_refused LIMIT 1)' ELSE 'NULL' END || ');' || char(10) || 'ROLLBACK;' FROM cases;
INSERT INTO parts SELECT c, 8, 0, CASE WHEN me THEN 'BEGIN; ' ELSE '' END || asking.text || ' SELECT json_object(''c'', ' || c || ', ''when'', ''after''' || sees.text FROM asking, sees;
CREATE TABLE script AS SELECT row_number() OVER (ORDER BY c, step, nth, rowid) AS n, c, step, text FROM parts;
CREATE TABLE lines (line INTEGER PRIMARY KEY, c INTEGER, step INTEGER);
INSERT INTO lines SELECT 1 + coalesce(sum(length(text) - length(replace(text, char(10), '')) + 1) OVER (ORDER BY n ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS line, c, step FROM script;
.mode list
.headers off
SELECT text FROM script ORDER BY n;
SQL

sqlite3 -batch -init own < script > saw 2> wrong

sqlite3 -batch -bail -init own all.db <<'SQL' || exit 1
PRAGMA synchronous = OFF;
CREATE TABLE saw (line TEXT);
CREATE TABLE wrong (line TEXT);
.mode ascii
.separator "\037" "\n"
.import saw saw
.import wrong wrong
CREATE TABLE answers (c INTEGER, at TEXT, line TEXT, PRIMARY KEY (c, at));
INSERT INTO answers SELECT json_extract(line, '$.c'), json_extract(line, '$.when'), line FROM saw WHERE line LIKE '{"c":%';
-- "Runtime error near line 12: no such table: a (1)". Older ones say "Error: near line 12: …", and nothing after it.
CREATE TABLE failed AS SELECT n, CASE WHEN rtrim(what, '0123456789)') LIKE '% (' THEN substr(what, 1, length(rtrim(what, '0123456789)')) - 2) ELSE what END AS what,
    (SELECT c FROM lines WHERE line <= n ORDER BY line DESC LIMIT 1) AS c, (SELECT step FROM lines WHERE line <= n ORDER BY line DESC LIMIT 1) AS step
  FROM (SELECT CAST(rest AS INTEGER) AS n, substr(rest, instr(rest, ': ') + 2) AS what FROM (SELECT substr(line, instr(line, 'near line ') + 10) AS rest FROM wrong WHERE line LIKE '%near line %'));
CREATE TABLE refused AS SELECT c, what, min(n) FROM failed WHERE step = 6 GROUP BY c;
.mode list
.headers off
.output bad
SELECT 'SQLite says: ' || what FROM failed WHERE step <> 6 AND what NOT LIKE 'cannot rollback%' ORDER BY n LIMIT 1;
SELECT 'sqlite3 stopped: ' || (SELECT group_concat(line, char(10)) FROM wrong) WHERE (SELECT count(*) FROM answers) <> 3 * (SELECT count(*) FROM cases);
.output stdout
SELECT json_object('results', json_group_array(json(CASE WHEN r.c IS NULL THEN json_remove(after.line, '$.c', '$.when')
    ELSE json_set(json_remove(was.line, '$.c', '$.when'), '$.refused', CASE WHEN what LIKE '%FOREIGN KEY%' THEN coalesce(json_extract(why.line, '$.why'), what) ELSE what END) END)))
  FROM (SELECT c FROM cases ORDER BY c) AS x LEFT JOIN refused AS r ON r.c = x.c JOIN answers AS was ON was.c = x.c AND was.at = 'before' JOIN answers AS why ON why.c = x.c AND why.at = 'why' JOIN answers AS after ON after.c = x.c AND after.at = 'after';
SQL
if [ -s bad ]; then cat bad >&2; exit 1; fi
