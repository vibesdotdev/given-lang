-- «said»
-- SELECT «snake b.button.name»(«if set»id«end»);
CREATE FUNCTION "«snake b.button.name»"(«if set»given_id integer«end») RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
«if set»
DECLARE it «each t in logic.things»«if t.name is set.thing»«show t.list as set»«end»«end»;
«end»
BEGIN
  «know it one»«know self ""»«know at "it."»«know noted ""»
  «show begins»
  «if set»
  SELECT * INTO it FROM «each t in logic.things»«if t.name is set.thing»«show t.list as set» WHERE id = given_id«if itself»«if itself.so»«know it ""»«know self itself.one»«know place t.list» AND «show itself.so as expr before and»«end»«else» AND id IN (SELECT id FROM «show set as set»)«end»«end»«end» FOR NO KEY UPDATE;
  IF FOUND THEN
    «each e in does»
    «show e as effect»
    «end»
  END IF;
  «else»
  «each e in does»
  «show e as effect»
  «end»
  «end»
  «if logic.turns.takes»
  PERFORM given_settle();
  «end»
END $given$;
