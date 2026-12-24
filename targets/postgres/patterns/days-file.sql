-- A date that is no day at all, such as an empty one, is nothing here, and never an error.
CREATE FUNCTION given_day(day text) RETURNS date LANGUAGE sql IMMUTABLE AS $given$
  SELECT CASE WHEN day ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' AND left(day, 4) <> '0000' THEN
    CASE WHEN right(day, 2)::integer <= extract(day FROM make_date(left(day, 4)::integer, substr(day, 6, 2)::integer, 1) + interval '1 month' - interval '1 day') THEN make_date(left(day, 4)::integer, substr(day, 6, 2)::integer, right(day, 2)::integer) END
  END $given$;
CREATE FUNCTION given_written(day timestamp) RETURNS text LANGUAGE sql IMMUTABLE AS $given$ SELECT CASE WHEN day >= '0001-01-01' AND day < '10000-01-01' THEN to_char(day, 'YYYY-MM-DD') END $given$;
CREATE FUNCTION given_days_after(day text, many integer) RETURNS text LANGUAGE sql IMMUTABLE AS $given$ SELECT given_written(given_day(day) + make_interval(days => many)) $given$;
CREATE FUNCTION given_months_after(day text, many integer) RETURNS text LANGUAGE sql IMMUTABLE AS $given$ SELECT given_written(given_day(day) + make_interval(months => many)) $given$;
CREATE FUNCTION given_first_of_week(day text) RETURNS text LANGUAGE sql IMMUTABLE AS $given$ SELECT given_written(date_trunc('week', given_day(day)::timestamp)) $given$;
CREATE FUNCTION given_first_of_month(day text) RETURNS text LANGUAGE sql IMMUTABLE AS $given$ SELECT given_written(date_trunc('month', given_day(day)::timestamp)) $given$;
CREATE FUNCTION given_first_of_year(day text) RETURNS text LANGUAGE sql IMMUTABLE AS $given$ SELECT given_written(date_trunc('year', given_day(day)::timestamp)) $given$;
CREATE FUNCTION given_days_between(a text, b text) RETURNS integer LANGUAGE sql IMMUTABLE AS $given$ SELECT given_day(b) - given_day(a) $given$;
