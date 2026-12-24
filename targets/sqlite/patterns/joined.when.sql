«know it ""»«know of which.from»«know before ""»
DELETE FROM "given_«snake r.name»" WHERE «show touched» AND id NOT IN (SELECT id FROM («show this as offenders»));
«each x in logic.things»
«if x.name is of.thing»
«if x.fields»
UPDATE "given_«snake r.name»" SET «each f in x.fields»"«q f.name»" = x."«q f.name»"«between», «end» FROM («show this as offenders») AS x WHERE «if alone»"given_«snake r.name»".«end»«show touched» AND x.id = "given_«snake r.name»".id;
«end»
«end»
«end»
INSERT INTO "given_«snake r.name»" ("id"«show copies») SELECT "id"«show copies» FROM («show this as offenders») WHERE «show touched» AND id NOT IN (SELECT id FROM "given_«snake r.name»") ORDER BY id;
