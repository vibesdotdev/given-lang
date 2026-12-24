«each l in looks»
«if l.name is t.list.name»
DELETE FROM "given_«snake r.name»" WHERE id NOT IN («show this as offenders»);
INSERT INTO "given_«snake r.name»" (id) SELECT id FROM («show this as offenders») WHERE id NOT IN (SELECT id FROM "given_«snake r.name»");
«end»
«end»
