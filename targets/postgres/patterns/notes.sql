«if watch.alone»
«if added»
«show due» x.id, to_jsonb(x) FROM (SELECT e.id, e.was «show watch as first-changes») AS e JOIN «show watch.set as set» AS x ON x.id = e.id WHERE «know at "x."»«show is-in» AND NOT coalesce(«know at "e.was"»«show was-in», FALSE);
«else»
«show due» e.id, e.was «show watch as first-changes» AND «know at "e.was"»«show was-in» AND NOT EXISTS (SELECT 1 FROM «show watch.set as set» AS x WHERE x.id = e.id«if watch.itself.so» AND «know at "x."»«show is-in»«end»);
«end»
«else if added»
«show due» x.id, to_jsonb(x) FROM (SELECT * «show which as rows») AS x WHERE «if watch.near»x.id = ANY (ARRAY(«show near»)) AND «end»NOT EXISTS (SELECT 1 FROM "given_«snake r.name»" WHERE "given_«snake r.name»".id = x.id);
DELETE FROM "given_«snake r.name»" WHERE «show gone»;
INSERT INTO "given_«snake r.name»" (id) SELECT id FROM given_due WHERE whose = «show whose» AND rule = 'given_«snake r.name»';
«else»
«show due» id, was FROM "given_«snake r.name»" WHERE «show gone»;
DELETE FROM "given_«snake r.name»" WHERE id IN (SELECT id FROM given_due WHERE whose = «show whose» AND rule = 'given_«snake r.name»');
INSERT INTO "given_«snake r.name»" (id, was) SELECT x.id, to_jsonb(x) FROM (SELECT * «show which as rows») AS x«if watch.near» WHERE x.id = ANY (ARRAY(«show near»))«end» ON CONFLICT (id) DO UPDATE SET was = excluded.was WHERE "given_«snake r.name»".was <> excluded.was;
«end»
