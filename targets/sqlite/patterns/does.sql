«if logic.reacts»
INSERT INTO given_change (one) VALUES (1);
«end»
«each e in does»
«show e as effect»
«end»
«if logic.reacts»
DELETE FROM given_change;
«end»
