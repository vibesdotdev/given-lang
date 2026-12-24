-- Tries what was written on one change after another, as try.sh asks for it in given_asked. `names` is what the database calls everything: see
-- patterns/try-names.json.

-- First everything that was written, from the files as they are now.
SELECT '\i ''' || replace(replace((m->>'dir') || '/' || f, '\', '\\'), '''', '''''') || '''' FROM given_asked, jsonb_array_elements_text((m->>'told')::jsonb->'files') WITH ORDINALITY AS x (f, n) WHERE f IS NOT NULL ORDER BY n
\g :folder/files
\o :folder/said
\i :folder/files
\o

-- New things get the lowest id that nobody has, or had since the change began, as they do for the checker, but for the one that is being tried.
CREATE TABLE given_try_gone (kind text, id integer);
CREATE FUNCTION given_try_goes() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO given_try_gone VALUES (TG_TABLE_NAME, OLD.id); RETURN OLD; END $$;
CREATE FUNCTION given_try_id() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('given.trying', TRUE) = TG_TABLE_NAME THEN
    PERFORM set_config('given.trying', '', TRUE);
    RETURN NEW;
  END IF;
  EXECUTE format('SELECT min(n) FROM (SELECT 1 AS n UNION SELECT id + 1 FROM (SELECT id FROM %1$I UNION ALL SELECT id FROM given_try_gone WHERE kind = $1) AS y) AS x WHERE n NOT IN (SELECT id FROM %1$I UNION ALL SELECT id FROM given_try_gone WHERE kind = $1)', TG_TABLE_NAME) INTO NEW.id USING TG_TABLE_NAME;
  RETURN NEW;
END $$;

SET jit = off; -- compiling a question about three rows takes longer than answering it
CREATE FUNCTION given_try_world(names jsonb, world jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE t record;
BEGIN
  FOR t IN SELECT key AS many, value AS name FROM jsonb_each_text(names->'tables') LOOP
    EXECUTE format('ALTER TABLE %I DISABLE TRIGGER USER', t.name);
    EXECUTE format('DELETE FROM %I', t.name);
  END LOOP;
  FOR t IN SELECT key AS many, value AS name FROM jsonb_each_text(names->'tables') LOOP
    EXECUTE format('INSERT INTO %1$I SELECT * FROM jsonb_populate_recordset(NULL::%1$I, $1)', t.name) USING world->t.many;
  END LOOP;
  SET CONSTRAINTS ALL IMMEDIATE;
  FOR t IN SELECT key AS many, value AS name FROM jsonb_each_text(names->'tables') LOOP
    EXECUTE format('ALTER TABLE %I ENABLE TRIGGER USER', t.name);
  END LOOP;
  IF to_regproc('given_learn') IS NOT NULL THEN PERFORM given_learn(); END IF;
END $$;

CREATE FUNCTION given_try(names jsonb, me integer, a jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  name text := names->'tables'->>(a->>'set');
  refused text;
  out jsonb;
  x record;
  got jsonb;
BEGIN
  BEGIN
    PERFORM set_config('given.me', me::text, TRUE);
    BEGIN
      CASE a->>'do'
        WHEN 'add' THEN PERFORM set_config('given.trying', name, TRUE); EXECUTE format('INSERT INTO %1$I SELECT * FROM jsonb_populate_record(NULL::%1$I, $1)', name) USING a->'row';
        WHEN 'remove' THEN EXECUTE format('DELETE FROM %I WHERE id = $1', name) USING (a->>'id')::integer;
        WHEN 'set' THEN EXECUTE format('UPDATE %I SET %s WHERE id = $2', name, (SELECT string_agg(format('%2$I = (jsonb_populate_record(NULL::%1$I, $1)).%2$I', name, key), ', ') FROM jsonb_object_keys(a->'with') AS key)) USING a->'with', (a->>'id')::integer;
        WHEN 'answer' THEN EXECUTE format('SELECT %I(%s)', names->'answers'->>(a->>'set'), (SELECT string_agg(format('%I => %L', 'given_' || replace(key, '-', '_'), value), ', ') FROM jsonb_each_text((names->'blanks'->(a->>'set')) || (a->'with') || jsonb_build_object('id', a->'id'))));
        WHEN 'tick' THEN EXECUTE format('SELECT %I()', names->'everys'->>(a->>'every')::integer);
        ELSE EXECUTE format('SELECT %I(%s)', names->'buttons'->>(a->>'button')::integer, a->>'id');
      END CASE;
      SET CONSTRAINTS ALL IMMEDIATE;
      SET CONSTRAINTS ALL IMMEDIATE; -- once for the sentences, and once for what things point at
    EXCEPTION WHEN OTHERS THEN refused := SQLERRM;
    END;
    out := jsonb_build_object('world', '{}'::jsonb, 'sets', '{}'::jsonb, 'numbers', '{}'::jsonb);
    IF refused IS NOT NULL THEN out := out || jsonb_build_object('refused', refused); END IF;
    FOR x IN SELECT key, value FROM jsonb_each_text(names->'tables') LOOP
      EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY id), ''[]'') FROM %I AS t', x.value) INTO got;
      out := jsonb_set(out, ARRAY['world', x.key], got);
    END LOOP;
    FOR x IN SELECT key, value FROM jsonb_each_text(names->'sets') LOOP
      EXECUTE format('SELECT coalesce(jsonb_agg(id ORDER BY id), ''[]'') FROM %I', x.value) INTO got;
      out := jsonb_set(out, ARRAY['sets', x.key], got);
    END LOOP;
    FOR x IN SELECT key, value FROM jsonb_each_text(names->'numbers') LOOP
      EXECUTE format('SELECT to_jsonb(value) FROM %I', x.value) INTO got;
      out := jsonb_set(out, ARRAY['numbers', x.key], got);
    END LOOP;
    RAISE EXCEPTION 'given_try: put it all back';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'given_try: put it all back' THEN RAISE; END IF;
  END;
  RETURN out;
END $$;

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE 'given\_%' LOOP
    EXECUTE format('CREATE TRIGGER a_given_try BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION given_try_id()', t.name);
    EXECUTE format('CREATE TRIGGER a_given_try_gone BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION given_try_goes()', t.name);
  END LOOP;
END $$;

CREATE TABLE given_names AS SELECT (m->>'told')::jsonb AS names FROM given_asked;
CREATE TABLE given_cases AS SELECT n, x->'world' AS world, (x->>'me')::integer AS me, x->'change' AS change FROM given_asked, jsonb_array_elements(m->'cases') WITH ORDINALITY AS y (x, n);
CREATE UNIQUE INDEX ON given_cases (n);
-- Each is a transaction of its own. A situation is only put there when it isn't the one of the case before.
SELECT s FROM (
  SELECT n, 1 AS k, format('DO $$ BEGIN PERFORM given_try_world((SELECT names FROM given_names), (SELECT world FROM given_cases WHERE n = %s)); END $$', n) AS s FROM (SELECT n, world, lag(world) OVER (ORDER BY n) AS was FROM given_cases) AS x WHERE world IS DISTINCT FROM was
  UNION ALL SELECT n, 2, format('SELECT given_try(names, me, change) FROM given_names, given_cases WHERE n = %s', n) FROM given_cases
) AS x ORDER BY n, k \gexec
