«if watch.alone»
«if added»
«show due» x.id, «know rec "x"»«know set watch.set»«show whole» FROM (SELECT e.id, e.was «show watch as first-changes») AS e JOIN «show watch.set as set» AS x ON x.id = e.id WHERE «know at "x."»«show is-in» AND NOT coalesce(«know at "e.was"»«show was-in», FALSE);
«else»
«show due» e.id, e.was «show watch as first-changes» AND «know at "e.was"»«show was-in» AND NOT EXISTS (SELECT 1 FROM «show watch.set as set» AS x WHERE x.id = e.id«if watch.itself.so» AND «know at "x."»«show is-in»«end»);
«end»
«else if added»
«know rec "x"»«know set watch.set»
«show due» x.id, «show whole» FROM (SELECT * «show which as rows») AS x WHERE «if watch.near»x.id IN («show near») AND «end»NOT EXISTS (SELECT 1 FROM «show kept» WHERE «show kept».id = x.id);
«show goes-by-id»SELECT id FROM «show kept» WHERE «show gone»«show and-kept-goes»
INSERT INTO «show kept» (id) SELECT id «show is-due»;
«else»
«know rec "x"»«know set watch.set»
«show due» id, was FROM «show kept» WHERE «show gone»;
«show goes-by-id»SELECT id FROM «show kept» WHERE id IN (SELECT id «show is-due»)«show and-kept-goes»
REPLACE INTO «show kept» (id, was) SELECT x.id, «show whole» FROM (SELECT * «show which as rows») AS x«if watch.near» WHERE x.id IN («show near»)«end»;
«end»
