«if not r.watch.alone»
DELETE FROM "given_«snake r.name»";
INSERT INTO "given_«snake r.name»" (id) SELECT id «show which as rows»;
«end»
