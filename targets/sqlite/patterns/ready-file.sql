«show ready-insert»
«show ready-update»
«show ready-delete»
«if single»
CREATE TRIGGER "given_one_«show list as table»_insert" BEFORE INSERT ON «show list as set» BEGIN
  SELECT RAISE(ABORT, 'There is always exactly one «t name».');
END;
CREATE TRIGGER "given_one_«show list as table»_delete" BEFORE DELETE ON «show list as set» BEGIN
  SELECT RAISE(ABORT, 'There is always exactly one «t name».');
END;
«end»
