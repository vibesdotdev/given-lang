-- What day it is in «if where»«where»«else»UTC«end». Days go by one at a time, and never back.
-- SQLite has no clock and knows no time zones, so something else has to say what day it is there: when it starts, before a change, and at
-- midnight. Run this as one transaction, again and again until it changes nothing, with the day it is as :day.
UPDATE "today" SET "day" = CASE "day" WHEN '' THEN :day ELSE date("day", '+1 day') END WHERE "day" < :day;
