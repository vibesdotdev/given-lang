DELIMITER //
CREATE TRIGGER `given_one_«show list as table»_insert` BEFORE INSERT ON «show list as set» FOR EACH ROW
«show row-begins»
  CALL given_refuse('There is always exactly one «t name».', NULL);
END //
DELIMITER ;
DELIMITER //
CREATE TRIGGER `given_one_«show list as table»_delete` BEFORE DELETE ON «show list as set» FOR EACH ROW
«show row-begins»
  CALL given_refuse('There is always exactly one «t name».', NULL);
END //
DELIMITER ;
