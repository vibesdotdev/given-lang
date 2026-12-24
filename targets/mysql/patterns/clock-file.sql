-- Has MySQL itself keep the time. It needs event_scheduler to be on, which it is unless someone turned it off.
DELIMITER //
CREATE EVENT `every_«snake name»` ON SCHEDULE EVERY «what.seconds» SECOND DO
BEGIN
  CALL given_start(«if logic.me»NULL«end»);
  CALL `every_«snake name»`();
  CALL given_finish();
END //
DELIMITER ;
