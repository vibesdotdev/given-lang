-- «said»
-- CALL given_start(«if logic.me»who«end»); CALL «b.called»(«if set»id«end»); CALL given_finish();
DELIMITER //
CREATE PROCEDURE `«b.called»`(«if set»given_id INTEGER«end»)
BEGIN
  «if set»
  «show set as declares»
  «end»
  «show begins»
  UPDATE given_turn FORCE INDEX (PRIMARY) SET within = TRUE WHERE started = CONNECTION_ID();
  «know it one»«know self ""»«know at "it"»«know noted ""»
  «if set»
  SELECT `id`«each t in logic.things»«if t.name is set.thing»«each f in t.fields», `«q f.name»`«end» INTO it_id«each f in t.fields», `it_«q f.name»`«end» FROM «if itself»«show t.list as set» WHERE id = given_id«if itself.so»«know it ""»«know self itself.one»«know place t.list»«know wide "yes"» AND «show itself.so as expr before and»«end» FOR UPDATE«else»«show set as set» WHERE id = given_id«end»«end»«end»;
  IF it_id IS NOT NULL THEN
    «each e in does»
    «show e as effect»
    «end»
  END IF;
  «else»
  «each e in does»
  «show e as effect»
  «end»
  «end»
  CALL given_settle();
END //
DELIMITER ;
