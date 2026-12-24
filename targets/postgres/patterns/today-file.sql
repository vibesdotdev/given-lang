-- What day it is in «if where»«where»«else»UTC«end». Days go by one at a time, and never back.
-- Postgres has no clock of its own, so something else, such as pg_cron, has to run this every minute: SELECT given_new_day();
-- Between midnight and then it is still yesterday here. Where that matters, run it before a change, too.
CREATE FUNCTION given_new_day() RETURNS void LANGUAGE plpgsql AS $given$
#variable_conflict use_column
DECLARE was text; new date := (clock_timestamp() AT TIME ZONE '«if where»«t where»«else»UTC«end»')::date;
BEGIN
  LOOP
    SELECT "day" INTO was FROM "today" WHERE id = 1 FOR UPDATE;
    EXIT WHEN was >= to_char(new, 'YYYY-MM-DD');
    UPDATE "today" SET "day" = to_char(CASE WHEN was = '' THEN new ELSE was::date + 1 END, 'YYYY-MM-DD') WHERE id = 1;
  END LOOP;
END $given$;
