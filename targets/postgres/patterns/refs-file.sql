«each k in logic.links»
ALTER TABLE «show k.set as set» ADD FOREIGN KEY ("«q k.field»") REFERENCES «show k.to as set» (id) DEFERRABLE INITIALLY DEFERRED;
«end»
«if logic.me»

-- Say who is asking for as long as a transaction lasts: BEGIN; SET LOCAL given.me = 4; ...; COMMIT;
CREATE FUNCTION given_me() RETURNS integer LANGUAGE sql STABLE AS $given$ SELECT id FROM «show logic.me.set as set» WHERE id = nullif(current_setting('given.me', TRUE), '')::integer $given$;
«end»
