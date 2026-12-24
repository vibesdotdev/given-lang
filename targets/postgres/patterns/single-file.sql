CREATE FUNCTION "given_one_«show list as table»_insert"() RETURNS trigger LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'There is always exactly one «t name».';
  RETURN NEW;
END $given$;
CREATE TRIGGER "given_one_«show list as table»_insert" BEFORE INSERT ON «show list as set» FOR EACH ROW EXECUTE FUNCTION "given_one_«show list as table»_insert"();
CREATE FUNCTION "given_one_«show list as table»_delete"() RETURNS trigger LANGUAGE plpgsql AS $given$
#variable_conflict use_column
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'There is always exactly one «t name».';
  RETURN OLD;
END $given$;
CREATE TRIGGER "given_one_«show list as table»_delete" BEFORE DELETE ON «show list as set» FOR EACH ROW EXECUTE FUNCTION "given_one_«show list as table»_delete"();
