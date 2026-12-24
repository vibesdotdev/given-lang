«know self ""»«know row "e"»«know since "yes"»
«if logic.turns.lasts»
CREATE FUNCTION given_locks(given_since bigint, given_kinds text[]) RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
DECLARE held integer[]; families integer[] := '{}'; slots integer[] := '{}'; shuts boolean[] := '{}';
BEGIN
  «each w in logic.turns.things»
  «know noted w.columns»
  «if w.last.holds»
  IF given_kinds && ARRAY['«show w.set as table»'] THEN
    «each h in w.last.holds»
    «if h.missing»
    held := ARRAY(SELECT id «show h as held»);
    INSERT INTO given_lost (whose, kind, id) SELECT given_change(), '«show h.one.set as table»', x.id FROM («each x in h.missing»«show x as held-missing»«between» UNION «end») AS x (id) WHERE x.id <> ALL (held);
    «else»
    PERFORM 1 «show h as held»;
    «if h.one.value.kind is "asker"»
    IF NOT FOUND AND given_me() IS NOT NULL AND given_me() = ANY (ARRAY(«each x in h.of»«show x as held-values»«between» UNION ALL «end»)) THEN
      «show again»
    END IF;
    «end»
    «end»
    «end»
  END IF;
  «end»
  «if w.last.needs»
  IF given_kinds && ARRAY['«show w.set as table»'] THEN
    SELECT families || array_agg(family), slots || array_agg(slot), shuts || array_agg(shut) INTO families, slots, shuts
      FROM given_changed AS e, LATERAL (VALUES
        «each n in w.last.needs»«if n.value»«if n.value.kind is "its"»«know at "e.was"»«show n as row-slot»,
        «end»«end»«know at "e.now"»«show n as row-slot»«between»,
        «end») AS x (family, slot, shut) WHERE e.whose = «show whose» AND e.kind = '«show w.set as table»' AND e.n > given_since;
  END IF;
  «end»
  «end»
  «if logic.turns.asks»
  PERFORM given_wait(families, slots, shuts);
  «if logic.turns.looks»
  IF current_setting('transaction_isolation') NOT LIKE 'read%' AND cardinality(array_remove(slots, NULL)) > 0 THEN
    PERFORM given_fresh();
  END IF;
  «end»
  «end»
END $given$;
«end»
-- Act on what was changed, and on what that changed, and then see that nothing refuses it.
CREATE FUNCTION given_settle() RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
DECLARE rounds integer := 0; given_since bigint := 0; last bigint; given_kinds text[]; all_kinds text[] := '{}'; x record; mine boolean; many integer;
BEGIN
  IF «show alone» THEN
    -- What ON CONFLICT kept from being added was not changed.
    FOR x IN SELECT n, kind, id, there FROM given_changed WHERE whose = «show whose» AND was IS NULL LOOP
      EXECUTE format('SELECT coalesce(bool_or(ctid IS DISTINCT FROM $2 AND txid_status($3 + xmin::text::bigint) = ''in progress''), FALSE), count(*) FROM %I WHERE id = $1', x.kind)
        INTO mine, many USING x.id, x.there, pg_current_xact_id()::text::bigint & ~4294967295;
      IF many > 1 THEN -- REPEATABLE READ still sees the one that someone else removed
        «show again»
      END IF;
      IF NOT mine THEN
        DELETE FROM given_changed WHERE whose = «show whose» AND n = x.n;
      END IF;
    END LOOP;
  END IF;
  PERFORM set_config('given.within', 'yes', TRUE);
  SET CONSTRAINTS ALL DEFERRED; -- what things point at is looked at after this, not in the middle of it
  LOOP
    SELECT max(n), array_agg(DISTINCT kind) INTO last, given_kinds FROM given_changed WHERE whose = «show whose» AND n > given_since;
    EXIT WHEN last IS NULL;
    rounds := rounds + 1;
    IF rounds > 1000 THEN
      RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'These sentences keep setting each other off.';
    END IF;
    all_kinds := all_kinds || given_kinds;
    «if logic.turns.lasts»
    PERFORM "given_locks"(given_since, given_kinds);
    «end»
    «if logic.turns.acts»
    «each r in logic.rules»
    «if r.what.kind is "when"»
    PERFORM "given_«snake r.name»_notes"(given_since, given_kinds);
    «end»
    «end»
    IF EXISTS (SELECT 1 FROM given_due WHERE whose = «show whose») THEN
      «each r in logic.rules»
      «if r.what.kind is "when"»
      PERFORM "given_«snake r.name»_happens"();
      «end»
      «end»
    END IF;
    «end»
    given_since := last;
  END LOOP;
  given_since := 0;
  given_kinds := all_kinds;
  «each r in logic.rules»
  «show r.what as holds-still»
  «end»
  «each w in logic.turns.things»
  «each k in logic.links»
  «if k.set.thing is w.set.thing»
  IF given_kinds && ARRAY['«show k.set as table»'] AND EXISTS (SELECT 1 FROM given_changed AS e JOIN «show k.set as set» AS x ON x.id = e.id WHERE e.whose = «show whose» AND e.kind = '«show k.set as table»' AND NOT EXISTS (SELECT 1 FROM «show k.to as set» AS y WHERE y.id = x."«q k.field»")) THEN
    «show k as no-link»
  END IF;
  IF given_kinds && ARRAY['«show k.to as table»'] AND EXISTS (SELECT 1 FROM given_changed AS e JOIN «show k.set as set» AS x ON x."«q k.field»" = e.id WHERE e.whose = «show whose» AND e.kind = '«show k.to as table»' AND e.now IS NULL AND NOT EXISTS (SELECT 1 FROM «show k.to as set» AS y WHERE y.id = x."«q k.field»")) THEN
    «show k as no-link»
  END IF;
  «end»
  «end»
  «end»
  «if logic.turns.lost»
  «each w in logic.turns.things»
  «if w.missed»
  IF EXISTS (SELECT 1 FROM given_lost AS l JOIN «show w.set as set» AS x ON x.id = l.id WHERE l.whose = «show whose» AND l.kind = '«show w.set as table»' AND NOT EXISTS (SELECT 1 FROM given_changed AS e WHERE e.whose = «show whose» AND e.kind = '«show w.set as table»' AND e.was IS NULL AND e.id = l.id)) THEN
    «show again»
  END IF;
  «end»
  «end»
  DELETE FROM given_lost WHERE whose = «show whose»;
  «end»
  DELETE FROM given_changed WHERE whose = «show whose»;
  PERFORM set_config('given.changed', '', TRUE);
  PERFORM set_config('given.within', '', TRUE);
END $given$;
CREATE FUNCTION given_turn() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $given$
#variable_conflict use_column
BEGIN
  PERFORM given_settle();
  RETURN coalesce(NEW, OLD);
END $given$;
CREATE FUNCTION given_ends() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $given$
#variable_conflict use_column
BEGIN
  PERFORM given_settle();
  RETURN NULL;
END $given$;
CREATE FUNCTION given_whole() RETURNS trigger LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'feature_not_supported', MESSAGE = 'No sentence would see this. Use DELETE.';
END $given$;
«each w in logic.turns.things»
«show w as watched»
«end»
«if logic.turns.learns»

-- Run this after putting rows in some other way: nothing reacts to what is there already.
CREATE FUNCTION "given_learn"() RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  «each r in logic.rules»
  «show r.what as learned»
  «end»
END $given$;
SELECT "given_learn"();
«end»
