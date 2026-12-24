«each k in logic.links»
ALTER TABLE «show k.set as set» ADD FOREIGN KEY ("«q k.field»") REFERENCES «show k.to as set» (id) DEFERRABLE INITIALLY DEFERRED;
«end»
