«know it ""»«know of which.from»«know before ""»
CREATE TABLE "given_«snake r.name»" (id INTEGER PRIMARY KEY«show copies»);
INSERT INTO "given_«snake r.name»" SELECT "id"«show copies» FROM («show this as offenders»);
-- Whoever has been «if added»added«else»removed«end», until it is acted on. Taking them off this list is what does it.
CREATE TABLE "given_«snake r.name»_due" (turn INTEGER PRIMARY KEY, id INTEGER«show copies»);
CREATE TRIGGER "given_«snake r.name»_notes" AFTER «if added»INSERT«else»DELETE«end» ON "given_«snake r.name»" BEGIN
  INSERT INTO "given_«snake r.name»_due" ("id"«show copies») VALUES («if added»«know before "NEW."»«else»«know before "OLD."»«end»«before»"id"«show copies»);
END;
«know it one»«know self ""»«know at "OLD."»
CREATE TRIGGER "given_«snake r.name»_happens" AFTER DELETE ON "given_«snake r.name»_due"«if so» WHEN «show so as expr»«end» BEGIN
  «show starts-by-itself»
  «each e in does»
  «show e as effect»
  «end»
  «show ends-by-itself»
END;
