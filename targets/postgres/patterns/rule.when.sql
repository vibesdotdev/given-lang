«know since "yes"»«know row "e"»
«if not watch.alone»
-- Who is in it, as of the last time this was looked at.
CREATE TABLE "given_«snake r.name»" (id INTEGER PRIMARY KEY«if not added», was jsonb NOT NULL«end»);
«end»
CREATE FUNCTION "given_«snake r.name»_notes"(given_since bigint, given_kinds text[]) RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  IF «show watch as touched» THEN
    «show this as notes»
  END IF;
END $given$;
CREATE FUNCTION "given_«snake r.name»_happens"() RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
DECLARE it «show watch.set as set»;
BEGIN
  FOR it IN SELECT (jsonb_populate_record(NULL::«show watch.set as set», was)).* FROM given_due WHERE whose = «show whose» AND rule = 'given_«snake r.name»' ORDER BY given_due.id LOOP
    «know it one»«know self ""»«know at "it."»«know noted ""»
    «if so»
    IF «show so as expr» THEN
      «each e in does»
      «show e as effect»
      «end»
    END IF;
    «else»
    «each e in does»
    «show e as effect»
    «end»
    «end»
  END LOOP;
  DELETE FROM given_due WHERE whose = «show whose» AND rule = 'given_«snake r.name»';
END $given$;
