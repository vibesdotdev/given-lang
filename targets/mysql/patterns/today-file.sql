-- What day it is in «if where»«where»«else»UTC«end». Days go by one at a time, and never back.
-- clock/given_new_day.sql has this run every minute. Where even that is too late, run it before a change, too.
DELIMITER //
CREATE PROCEDURE given_new_day()
BEGIN
  DECLARE was VARCHAR(10);
  DECLARE new DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '«if not where»+00:00«else if where is "UTC"»+00:00«else»«t where»«end»'));
  IF new IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'MySQL has no time zones yet. Run: mysql_tzinfo_to_sql /usr/share/zoneinfo | mysql mysql';
  END IF;
  days: LOOP
    SELECT `day` INTO was FROM `today` WHERE id = 1;
    IF was >= DATE_FORMAT(new, '%Y-%m-%d') THEN LEAVE days; END IF;
    «if logic.acts»
    CALL given_start(«if logic.me»NULL«end»);
    «end»
    UPDATE `today` SET `day` = DATE_FORMAT(IF(was = '', new, DATE_ADD(was, INTERVAL 1 DAY)), '%Y-%m-%d') WHERE id = 1 AND `day` = was;
    «if logic.acts»
    CALL given_finish();
    «end»
  END LOOP;
END //
DELIMITER ;
