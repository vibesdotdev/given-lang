«know noted ""»«know self ""»
«each w in logic.turns.things»
«each f in w.first»
«each g in f.gates»
«if g.first»
-- Passed by whoever changes «show g.set as table» by a value, and shut by who can't tell which values it will come to.
CREATE FUNCTION "«show g as gate»"() RETURNS trigger LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  PERFORM pg_advisory_xact_lock«if not g.shut»_shared«end»(«g.number», 0);
  RETURN NULL;
END $given$;
«end»
CREATE TRIGGER "«show g as gate»_«show f.act as small»" BEFORE «show f.act as event»«show g.when as of-fields» ON «show w.set as set» FOR EACH STATEMENT EXECUTE FUNCTION "«show g as gate»"();
«end»
«each h in f.askers»
CREATE FUNCTION "given_0_me_«show f.act as small»_«show w.set as table»"() RETURNS trigger LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  PERFORM 1 FROM «show h.set as set» WHERE id = given_me() FOR «show h.grip as grip»;
  IF NOT FOUND AND given_me() IS NOT NULL THEN
    «show again»
  END IF;
  RETURN NULL;
END $given$;
CREATE TRIGGER "given_0_me_«show f.act as small»_«show w.set as table»" BEFORE «show f.act as event»«show h.when as of-fields» ON «show w.set as set» FOR EACH STATEMENT EXECUTE FUNCTION "given_0_me_«show f.act as small»_«show w.set as table»"();
«end»
«if f.any»
CREATE FUNCTION "given_0_locks_«show f.act as small»_«show w.set as table»"() RETURNS trigger LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  «each h in f.holds»
  «if f.several»
  IF «show h.when as fields-differ» THEN
    «show h as hold-first»
  END IF;
  «else»
  «show h as hold-first»
  «end»
  «end»
  «if f.again»
  PERFORM given_wait(ARRAY[«each n in f.needs»«show n as numbers»«between», «end»], ARRAY[«each n in f.needs»«show n as slots»«between», «end»], ARRAY[«each n in f.needs»«show n as shuts»«between», «end»]); -- «each n in f.names»«show n.set as table»«if n.by».«n.by»«end»«between», «end»
  «else»
  «each n in f.needs»
  PERFORM pg_advisory_xact_lock«if not n.shut»_shared«end»(«n.number», «show n as slots»); -- «show n.set as table»«if n.by».«n.by»«end»
  «end»
  «end»
  «if f.looks»
  IF current_setting('transaction_isolation') NOT LIKE 'read%' THEN
    PERFORM given_fresh();
  END IF;
  «end»
  RETURN «if f.act is "remove"»OLD«else»NEW«end»;
END $given$;
CREATE TRIGGER "given_0_locks_«show f.act as small»_«show w.set as table»" BEFORE «show f.act as event» ON «show w.set as set» FOR EACH ROW«if f.act is "change"» WHEN («show f as fields-differ»)«end» EXECUTE FUNCTION "given_0_locks_«show f.act as small»_«show w.set as table»"();
«end»
«end»
«end»
