-- Has MySQL itself see when midnight has passed. It needs event_scheduler to be on, which it is unless someone turned it off.
DELIMITER //
CREATE EVENT given_new_day ON SCHEDULE EVERY 1 MINUTE DO
BEGIN
  CALL given_new_day();
END //
DELIMITER ;
