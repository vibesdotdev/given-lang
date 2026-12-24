«know it ""»
DELETE FROM "given_«snake r.name»" WHERE «show any-touched» AND id NOT IN (SELECT id FROM («show this as offenders»));
INSERT INTO "given_«snake r.name»" ("id") SELECT "id" FROM («show this as offenders») WHERE «show any-touched» AND id NOT IN (SELECT id FROM "given_«snake r.name»") ORDER BY id;
