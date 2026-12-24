DELIMITER //
CREATE TRIGGER `given_starts_«show set as table»_«show act as small»` BEFORE «show act as event» ON «show set as set» FOR EACH ROW
«show row-begins»
  CALL given_takes_turn();
END //
DELIMITER ;
