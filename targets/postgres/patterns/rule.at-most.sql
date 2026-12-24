«know since ""»«know row "e"»
«if watch.alone»
-- What was already wrong before a change is let be.
CREATE FUNCTION "given_«snake r.name»_holds"(given_since bigint, given_kinds text[]) RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  IF «show watch as touched» THEN
    IF EXISTS («show over») THEN
      IF EXISTS (SELECT 1 FROM «show watch.set as set» AS y LEFT JOIN (SELECT e.id, e.was «show watch as first-changes») AS o ON o.id = y.id WHERE «know at "y."»«show is-in»«if per» AND y."«q per»" = ANY (ARRAY(«show over»))«end» AND NOT CASE WHEN o.id IS NULL THEN «know theirs ""»«show shared-before» > «max» ELSE «know at "o.was"»«know row "o"»«show was-in» AND «know theirs "yes"»«show shared-before» > «max» END) THEN
        «show no»
      END IF;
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
    «know narrow "yes"»
    IF EXISTS (SELECT 1 FROM («show too-many») AS x WHERE NOT EXISTS (SELECT 1 FROM "given_«snake r.name»" WHERE "given_«snake r.name»".id = x.id)) THEN
      «show no»
    END IF;
    IF EXISTS (SELECT 1 FROM "given_«snake r.name»") THEN
      DELETE FROM "given_«snake r.name»" WHERE «if per»«if watch.near»"given_«snake r.name»".id = ANY (ARRAY(SELECT id FROM «show watch.set as set» WHERE "«q per»" = ANY (ARRAY(«show shared»)) UNION ALL SELECT e.id «show watch as changes»)) AND «end»«end»NOT EXISTS (SELECT 1 FROM («show too-many») AS x WHERE x.id = "given_«snake r.name»".id);
    END IF;
  END IF;
END $given$;
«end»
