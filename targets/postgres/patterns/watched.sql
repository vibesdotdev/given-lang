«if judged»
CREATE TRIGGER given_00_turn BEFORE «each a in judged»«show a as event»«between» OR «end» ON «show set as set» FOR EACH ROW WHEN («show has-changed» AND «show alone») EXECUTE FUNCTION given_turn();
«end»
«if links»
«if not adds»
CREATE FUNCTION "given_zz_links_«show set as table»"() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $given$
#variable_conflict use_column
BEGIN
  «each k in links»
  IF «if k.to.thing is k.set.thing»NEW."«q k.field»" <> NEW.id AND «end»NOT EXISTS (SELECT 1 FROM «show k.to as set» WHERE id = NEW."«q k.field»") THEN
    «show k as no-link»
  END IF;
  «end»
  «if logic.turns.misses»
  IF EXISTS (SELECT 1 FROM given_lost WHERE whose = «show whose») THEN
    «show again» -- it wasn't there when that mattered
  END IF;
  «end»
  RETURN NEW;
END $given$;
CREATE TRIGGER "given_zz_links_«show set as table»" BEFORE INSERT ON «show set as set» FOR EACH ROW WHEN («show alone») EXECUTE FUNCTION "given_zz_links_«show set as table»"();
«end»
«end»
CREATE TRIGGER given_zz_notes_insert BEFORE INSERT ON «show set as set» FOR EACH ROW«if not adds» WHEN (NOT «show alone»)«end» EXECUTE FUNCTION given_changes();
«if removes»
CREATE TRIGGER given_zz_notes_delete BEFORE DELETE ON «show set as set» FOR EACH ROW EXECUTE FUNCTION given_changes();
«end»
«if moved»
CREATE TRIGGER given_zz_notes_update BEFORE UPDATE ON «show set as set» FOR EACH ROW WHEN («each x in moved»OLD."«q x»" IS DISTINCT FROM NEW."«q x»"«between» OR «end») EXECUTE FUNCTION given_changes();
«end»
«if noted»
CREATE TRIGGER given_zz_ends AFTER «each a in noted»«show a as event»«between» OR «end» ON «show set as set» FOR EACH STATEMENT WHEN («show has-changed» AND «show alone») EXECUTE FUNCTION given_ends();
«end»
CREATE TRIGGER given_whole BEFORE TRUNCATE ON «show set as set» EXECUTE FUNCTION given_whole();
