-- «said»
-- clock/every_«snake name».sql has this run on time.
DELIMITER //
CREATE PROCEDURE `every_«snake name»`()
BEGIN
  «know it ""»«know self ""»«know at "it"»«know noted ""»
  «show begins»
  UPDATE given_turn FORCE INDEX (PRIMARY) SET within = TRUE WHERE started = CONNECTION_ID();
  «each e in what.does»
  «show e as effect»
  «end»
  CALL given_settle();
END //
DELIMITER ;
