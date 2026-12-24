CREATE TABLE «show list as set» (
  id INTEGER PRIMARY KEY AUTO_INCREMENT«each f in fields»,
  «show f as column»«end»«each f in fields»«if f.kind is "ref"»,
  KEY (`«q f.name»`)«end»«end»
) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
DELIMITER //
CREATE TRIGGER `given_id_«show list as table»` BEFORE UPDATE ON «show list as set» FOR EACH ROW
«show row-begins»
  IF NEW.id <> OLD.id THEN
    CALL given_refuse('An id never changes.', NULL);
  END IF;
END //
DELIMITER ;
«if single»
INSERT INTO «show list as set» (`id`«each x in start», `«q x.name»`«end») VALUES (1«each x in start», «show x.value as expr»«end»);
«end»
