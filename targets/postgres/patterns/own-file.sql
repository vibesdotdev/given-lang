«if logic.turns.takes»
-- Every row that is changed is a change of its own: before the next one, and as a statement ends, what it sets off happens and it is seen
-- whether anything refuses it. Only a button and the like, and what a sentence sets off, do several things as one. given.within says that that is going on, and
-- given.changed which change is still to be acted on, if any. Leave both alone.
-- What a change has changed, as it was and as it is, and what is to be acted on. A transaction only sees its own, and leaves nothing.
CREATE SEQUENCE given_changes;
CREATE FUNCTION given_change() RETURNS bigint LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  IF NOT «show has-changed» THEN
    PERFORM set_config('given.changed', nextval('given_changes')::text, TRUE);
  END IF;
  RETURN «show whose»;
END $given$;
CREATE UNLOGGED TABLE given_changed (whose bigint NOT NULL, n bigint GENERATED ALWAYS AS IDENTITY, kind text NOT NULL, id integer NOT NULL, was jsonb, now jsonb, there tid, PRIMARY KEY (whose, n));
CREATE UNLOGGED TABLE given_due (whose bigint, rule text, id integer, was jsonb NOT NULL, PRIMARY KEY (whose, rule, id));
-- Just before a row is changed, when nothing can stop it any more. After it would be too late, as by then the next row has been judged.
CREATE FUNCTION given_changes() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $given$
#variable_conflict use_column
DECLARE there tid;
BEGIN
  IF TG_OP = 'INSERT' AND «show alone» THEN
    EXECUTE format('SELECT ctid FROM %I WHERE id = $1', TG_TABLE_NAME) INTO there USING NEW.id; -- with ON CONFLICT it may stay
  END IF;
  INSERT INTO given_changed (whose, kind, id, was, now, there) VALUES (given_change(), TG_TABLE_NAME, coalesce(NEW.id, OLD.id), to_jsonb(OLD), to_jsonb(NEW), there);
  RETURN coalesce(NEW, OLD);
END $given$;
«end»
«if logic.turns.waits»

-- What changes wait for: a table, or the rows of one that have a value somewhere, as two numbers. They are taken in the order of
-- those, and kept until the transaction ends. Two values can come to the same number, which only makes them wait once in a while.
CREATE FUNCTION given_slot(value text) RETURNS integer LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $given$ SELECT hashtext(value) & 255 $given$;
CREATE FUNCTION given_wait(families integer[], slots integer[], shuts boolean[]) RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
DECLARE x record;
BEGIN
  FOR x IN SELECT family, slot, bool_or(shut) AS shut FROM unnest(families, slots, shuts) AS y (family, slot, shut) WHERE slot IS NOT NULL GROUP BY family, slot ORDER BY family, slot LOOP
    IF x.shut THEN
      PERFORM pg_advisory_xact_lock(x.family, x.slot);
    ELSE
      PERFORM pg_advisory_xact_lock_shared(x.family, x.slot);
    END IF;
  END LOOP;
END $given$;
-- What was pointed at but wasn't there when that mattered. If someone else turns out to have added it since, it has to be tried again.
CREATE UNLOGGED TABLE given_lost (whose bigint NOT NULL, kind text, id integer);
-- REPEATABLE READ and SERIALIZABLE go on seeing everything as it was when they began. If anything was kept since then, what is
-- looked at here could be out of date, so it has to be tried again, as Postgres itself says there.
CREATE TABLE given_tick (one integer);
CREATE FUNCTION given_fresh() RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
DECLARE
  since bigint := pg_snapshot_xmax(pg_current_snapshot())::text::bigint;
  upto bigint;
BEGIN
  BEGIN
    INSERT INTO given_tick VALUES (1) RETURNING xmin::text::bigint INTO upto;
    RAISE EXCEPTION USING ERRCODE = 'GV000';
  EXCEPTION WHEN SQLSTATE 'GV000' THEN
    upto := since + ((upto - since) % 4294967296 + 4294967296) % 4294967296;
  END;
  IF EXISTS (SELECT 1 FROM pg_snapshot_xip(pg_current_snapshot()) AS x (id) WHERE pg_xact_status(x.id) = 'committed')
    OR EXISTS (SELECT 1 FROM generate_series(since, upto - 1) AS x (id) WHERE pg_xact_status(x.id::text::xid8) = 'committed') THEN
    «show again»
  END IF;
END $given$;
«end»
