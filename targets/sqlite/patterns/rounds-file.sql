«know it ""»
-- One round: every list is brought up to date with what the round before touched, and only then does anything act. There is another
-- round for as long as something does.
CREATE TRIGGER given_goes_round AFTER INSERT ON given_round BEGIN
«know rounds "round = NEW.n - 1 AND "»
  «each r in logic.held»
  «show r.what as joined»
  «end»
  «each r in logic.held»
  «show r.what as acted»
  «end»
  INSERT INTO given_round SELECT NEW.n + 1 WHERE EXISTS (SELECT 1 FROM given_touched WHERE round = NEW.n);
END;
-- The end of a change: its rounds, and then whether any sentence refuses how things are now.
CREATE TRIGGER given_ends BEFORE DELETE ON given_change BEGIN
  INSERT INTO given_round SELECT 1 WHERE EXISTS (SELECT 1 FROM given_touched);
«know rounds ""»
  «each r in logic.held»
  «show r.what as broken»
  «end»
  «each r in logic.held»
  «show r.what as refused»
  «end»
  «each k in logic.links»
  SELECT RAISE(ABORT, '«t k.told»') WHERE EXISTS (SELECT 1 FROM given_touched AS x JOIN «show k.set as set» AS y ON y.id = x.id WHERE x.kind = '«show k.set as table»' AND x.did = 'INSERT' AND y."«q k.field»" NOT IN (SELECT id FROM «show k.to as set»));
  SELECT RAISE(ABORT, '«t k.told»') WHERE EXISTS («show k.to as gone») AND EXISTS (SELECT 1 FROM «show k.set as set» WHERE "«q k.field»" IN («show k.to as gone»));
  «end»
  DELETE FROM given_round;
  DELETE FROM given_touched;
END;
