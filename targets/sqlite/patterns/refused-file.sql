-- After a change is refused as it is being kept, which SQLite only calls a FOREIGN KEY that failed: what to tell whoever asked, and the number
-- of the sentence that said no. Look before ROLLBACK.
CREATE VIEW given_refused (why, statement) AS SELECT NULL, NULL WHERE 0
  «each r in logic.rules»
  «show r.what as why»
  «end»
  «each k in logic.links»
  UNION SELECT '«t k.told»', '«t k.n»' WHERE EXISTS (SELECT 1 FROM «show k.set as set» AS x WHERE NOT EXISTS (SELECT 1 FROM «show k.to as set» AS y WHERE y.id = x."«q k.field»"))
  «end»
  «if logic.me»
  UNION SELECT 'Say who is asking and make the change in one transaction, and set "who" back to NULL before COMMIT.', NULL FROM given_me WHERE who IS NOT NULL
  «end»
;
-- Which sentence says what, for the ones that say it right away.
CREATE VIEW given_tells (statement, why) AS SELECT NULL, NULL WHERE 0
  «each r in logic.rules»
  «show r.what as tells»
  «end»
  «each k in logic.links»
  UNION ALL SELECT '«t k.n»', '«t k.told»'
  «end»
;
