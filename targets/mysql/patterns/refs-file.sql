«each k in logic.loose-links»
ALTER TABLE «show k.set as set» ADD FOREIGN KEY (`«q k.field»`) REFERENCES «show k.to as set» (id);
«end»
«if logic.me»

-- Whoever is asking, for as long as a change lasts.
DELIMITER //
CREATE FUNCTION given_me() RETURNS INTEGER DETERMINISTIC READS SQL DATA
BEGIN
  DECLARE me INTEGER;
  SELECT min(id) INTO me FROM «show logic.me.set as set» WHERE id = (SELECT who FROM given_turn WHERE started = CONNECTION_ID());
  RETURN me;
END //
DELIMITER ;
«end»
