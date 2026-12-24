«know since ""»«know row "e"»
«if watch.alone»
CREATE FUNCTION "given_«snake r.name»_holds"(given_since bigint, given_kinds text[]) RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  IF «show watch as touched» THEN
    IF EXISTS (SELECT 1 FROM (SELECT e.id, e.was «show watch as first-changes») AS e JOIN «show watch.set as set» AS x ON x.id = e.id WHERE «know at "x."»«show is-in» AND NOT coalesce(«know at "e.was"»«show was-in», FALSE)) THEN
      «show no»
    END IF;
  END IF;
END $given$;
«else»
-- What was already wrong when this was said is let be, and listed here.
CREATE TABLE "given_«snake r.name»" (id INTEGER PRIMARY KEY);
CREATE FUNCTION "given_«snake r.name»_holds"(given_since bigint, given_kinds text[]) RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  IF «show watch as touched» THEN
    IF EXISTS (SELECT 1 FROM (SELECT id «show which as rows») AS x WHERE «if watch.near»x.id = ANY (ARRAY(«show near»)) AND «end»NOT EXISTS (SELECT 1 FROM "given_«snake r.name»" WHERE "given_«snake r.name»".id = x.id)) THEN
      «show no»
    END IF;
    IF EXISTS (SELECT 1 FROM "given_«snake r.name»") THEN
      DELETE FROM "given_«snake r.name»" WHERE «if watch.near»"given_«snake r.name»".id = ANY (ARRAY(«show near»)) AND «end»NOT EXISTS (SELECT 1 FROM (SELECT id «show which as rows») AS x WHERE x.id = "given_«snake r.name»".id);
    END IF;
  END IF;
END $given$;
«end»
