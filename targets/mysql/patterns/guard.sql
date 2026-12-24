«know it which.one»«know self ""»«know noted ""»«if act is "add"»«know at "NEW."»«else»«know at "OLD."»«end»
DELIMITER //
CREATE TRIGGER `given_«snake r.name»` BEFORE «show act as event» ON «show set as set» FOR EACH ROW
«show row-begins»
  «if which.asks»
  SELECT («show this as refused-when») INTO @given_is;
  IF @given_is THEN
  «else»
  IF «show this as refused-when» THEN
  «end»
    «show no»
  END IF;
END //
DELIMITER ;
