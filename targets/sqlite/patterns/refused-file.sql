«if logic.refuses»
-- After a change is refused as it is being kept, which SQLite only calls a FOREIGN KEY that failed: what to tell whoever asked, and the number
-- of the sentence that said no. Look before ROLLBACK.
CREATE VIEW given_refused AS «if logic.reacts»SELECT 'Finish the change before COMMIT: DELETE FROM given_change.' AS why, NULL AS statement FROM given_change«else»«each k in logic.links»SELECT '«t k.told»' AS why, '«t k.n»' AS statement WHERE EXISTS (SELECT 1 FROM «show k.set as set» AS x WHERE NOT EXISTS (SELECT 1 FROM «show k.to as set» AS y WHERE y.id = x."«q k.field»"))«between»
  UNION «end»«end»«if logic.me»«if logic.reacts»
  UNION «else if logic.links»
  UNION «end»SELECT 'Say who is asking and make the change in one transaction, and set "who" back to NULL before COMMIT.' AS why, NULL AS statement FROM given_me WHERE who IS NOT NULL«end»;
«end»
«if logic.tells»
-- Which sentence says what, for the ones that say it right away.
CREATE VIEW given_tells (statement, why) AS VALUES «each x in logic.tells»('«t x.n»', '«t x.told»')«between»,
  «end»;
«end»
