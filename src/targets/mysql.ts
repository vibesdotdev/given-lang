// MySQL as a target. It can put nothing off until a transaction is kept, and a trigger there may not write to
// the table that set it off. So a change is made between two calls, given_start and given_finish, and refused outside.

import { blankOf, saidOf, type Field, type Lit, type Spec, type Thing } from '../ir'
import { ServerWriter, parts, type Parts } from './server'
import type { Target, Unit } from './target'

const KINDS = { flag: 'BOOLEAN', number: 'DECIMAL(38, 10)', text: 'TEXT', choice: 'VARCHAR(255)', date: 'VARCHAR(10)', ref: 'INTEGER' }
const ONS = ['INSERT', 'UPDATE', 'DELETE'] as const

export class MysqlWriter extends ServerWriter {
  override q(name: string): string { return `\`${name.replaceAll('`', '``')}\`` }
  override lit(v: Lit): string { return typeof v === 'boolean' ? String(v).toUpperCase() : super.lit(typeof v === 'string' ? v.replaceAll('\\', '\\\\') : v) }
  type(f: Field): string { return KINDS[f.type] }
  holds(f: Field): string { return f.type === 'choice' ? ` CHECK (${this.q(f.name)} IN (${f.options.map((x) => this.lit(x)).join(', ')}))` : f.type === 'date' ? ` CHECK (REGEXP_LIKE(${this.q(f.name)}, '^([0-9]{4}-[0-9]{2}-[0-9]{2})?$'))` : '' }
  /** `acts`: what things point at is looked at by given_finish instead, which can wait until everything has happened. */
  constructor(spec: Spec, readonly acts: boolean) { super(spec) }
  create(t: Thing): string {
    const column = (f: Field) => `${this.q(f.name)} ${this.type(f)} NOT NULL DEFAULT ${f.type === 'text' ? `(${this.lit('')})` : this.lit(blankOf(f))}${this.holds(f)}`
    return `CREATE TABLE ${this.q(this.table(t))} (\n  ${['id INTEGER PRIMARY KEY AUTO_INCREMENT', ...t.fields.map(column), ...t.fields.filter((f) => f.type === 'ref').map((f) => `KEY (${this.q(f.name)})`)].join(',\n  ')}\n) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;\n`
  }
  points(t: Thing): string { return t.fields.flatMap((f) => (f.type === 'ref' ? [`ALTER TABLE ${this.q(this.table(t))} ADD FOREIGN KEY (${this.q(f.name)}) REFERENCES ${this.q(this.table(this.spec.things.get(f.to)!))} (id);\n`] : [])).join('') }
  text(f: Field): string { return `${this.type(f)}${f.type === 'text' || f.type === 'choice' || f.type === 'date' ? ' CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin' : ''}` }
  routine(name: string, body: string, on: { with?: Field[]; about?: Thing } = {}): string {
    const its = on.about ? [`  DECLARE it_id INTEGER;\n`, ...on.about.fields.map((f) => `  DECLARE ${this.it(f.name)} ${this.text(f)};\n`)].join('') : ''
    return `DELIMITER //\nCREATE PROCEDURE ${this.q(name)}(${(on.with ?? []).map((f) => `${this.given(f.name)} ${this.text(f)}`).join(', ')})\nBEGIN\n${its}${body}END //\nDELIMITER ;\n`
  }
  call(name: string): string { return `CALL ${this.q(name)}();` }
  refuse(why: string): string { return `CALL given_refuse(${this.lit(why)});` }
  it(f: string): string { return f === 'id' ? 'it_id' : this.q(`it_${f}`) }
  each(rule: string, t: Thing, body: string): string {
    const due = `FROM given_due WHERE rule = ${this.lit(rule)}`
    return `  WHILE EXISTS (SELECT 1 ${due}) DO\n    SELECT ${['id', ...t.fields.map((f) => `was->>${this.lit(`$."${f.name}"`)}`)].join(', ')} INTO ${['id', ...t.fields.map((f) => f.name)].map((f) => this.it(f)).join(', ')} ${due} ORDER BY id LIMIT 1;\n    DELETE ${due} AND id = it_id;\n${body}  END WHILE;\n`
  }
  one(set: string, t: Thing, body: string): string {
    const fields = ['id', ...t.fields.map((f) => f.name)]
    return `  SELECT ${fields.map((f) => this.q(f)).join(', ')} INTO ${fields.map((f) => this.it(f)).join(', ')} FROM ${this.set(set)} WHERE id = given_id;\n  IF it_id IS NOT NULL THEN\n${body.replace(/^ {2}/gm, '    ')}  END IF;\n`
  }
  whole(t: Thing, x: string): string { return x ? `JSON_OBJECT(${t.fields.map((f) => `${this.lit(f.name)}, ${x}.${this.q(f.name)}`).join(', ')})` : 'JSON' }
  remember(list: string, select: string): string { return `REPLACE INTO ${list} (id, was) ${select};` }
  trigger(name: string, on: 'INSERT' | 'UPDATE' | 'DELETE', t: Thing, body: string, when = 'BEFORE'): string {
    return `DELIMITER //\nCREATE TRIGGER ${this.q(name)} ${when} ${on} ON ${this.q(this.table(t))} FOR EACH ROW\nBEGIN\n${body}END //\nDELIMITER ;\n`
  }
  differs(a: string, b: string): string { return `NOT (${a} <=> ${b})` }
  // MySQL won't read from the table it is changing, unless that is worked out and set aside first.
  update(t: string, field: string, next: string, from: string): string { return `UPDATE /*+ NO_MERGE(given_new) */ ${t} JOIN (${from}) AS given_new ON given_new.id = ${t}.id SET ${t}.${field} = ${next} WHERE given_new.value IS NOT NULL;` }
  delete(t: string, from: string): string { return `DELETE /*+ NO_MERGE(given_old) */ ${t} FROM ${t} JOIN (${from}) AS given_old ON given_old.id = ${t}.id;` }
  nothing(): string { return 'NULL' }
}

/** What is said here should mean the same whoever runs it, and however their server is set up. */
const SAME = `SET NAMES utf8mb4 COLLATE utf8mb4_0900_bin;\nSET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';\n`
const REFUSE = `
DELIMITER //
CREATE PROCEDURE given_refuse(why TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin)
BEGIN
  DECLARE short VARCHAR(128) CHARACTER SET utf8mb4 DEFAULT IF(CHAR_LENGTH(why) > 128, CONCAT(LEFT(why, 125), '...'), why);
  SET @given_refused = why;
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = short;
END //
DELIMITER ;
`
const OWN = (me: boolean) => `
-- Whoever changes anything has this row to themselves until it is done, so changes happen one after another. A change is made like this:
--   CALL given_start(${me ? '4' : ''}); ...any INSERT, UPDATE, DELETE or CALL...; CALL given_finish();${me ? '\n-- where 4 is who is asking, or NULL for nobody.' : ''}
-- If any of it fails, ROLLBACK. When a sentence refused it, @given_refused is that sentence.
CREATE TABLE given_turn (one INTEGER PRIMARY KEY CHECK (one = 1), started BIGINT UNSIGNED, who INTEGER);
INSERT INTO given_turn (one) VALUES (1);
-- What this change has changed, and whose turn it is to be acted on. Both are empty in between.
CREATE TABLE given_changed (kind VARCHAR(64), id INTEGER, seen BOOLEAN NOT NULL DEFAULT FALSE, PRIMARY KEY (kind, id)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
CREATE TABLE given_due (rule VARCHAR(64), id INTEGER, was JSON NOT NULL, PRIMARY KEY (rule, id)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
DELIMITER //
CREATE PROCEDURE given_start(${me ? 'given_who INTEGER' : ''})
BEGIN
  -- One that was started here and never finished did not happen.
  IF EXISTS (SELECT 1 FROM given_turn WHERE started = CONNECTION_ID()) THEN
    ROLLBACK;
  END IF;
  COMMIT; -- of anything else, as START TRANSACTION would do
  SET @given_refused = NULL;
  SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
  START TRANSACTION;
  UPDATE given_turn SET started = CONNECTION_ID()${me ? ', who = given_who' : ''};
END //
CREATE PROCEDURE given_needs_start()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM given_turn WHERE started = CONNECTION_ID()) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Make this change between CALL given_start(${me ? 'who' : ''}) and CALL given_finish().';
  END IF;
END //
DELIMITER ;
`
const ME = (users: string) => `
-- Whoever is asking, for as long as a change lasts.
DELIMITER //
CREATE FUNCTION given_me() RETURNS INTEGER READS SQL DATA
BEGIN
  RETURN (SELECT id FROM ${users} WHERE id = (SELECT who FROM given_turn WHERE started = CONNECTION_ID()));
END //
DELIMITER ;
`

export function mysqlParts(spec: Spec): Parts & { clock: Unit[] } {
  const acts = spec.rules.length + saidOf(spec.guards).length + spec.refuses.length + spec.buttons.length + spec.everys.length + spec.outsides.length > 0 || !!spec.me
  const w = new MysqlWriter(spec, acts)
  const things = [...spec.things.values()]
  const clock: Unit[] = []
  const out = parts(spec, w, SAME + (things.length ? REFUSE : '') + (acts ? OWN(!!spec.me) : ''), (rounds, checks) => {
    if (!acts) return ''
    const loop = rounds && `  WHILE EXISTS (SELECT 1 FROM given_changed WHERE NOT seen) DO\n    SET rounds = rounds + 1;\n    IF rounds > 1000 THEN\n      ${w.refuse('These sentences keep setting each other off.')}\n    END IF;\n${rounds}  END WHILE;\n`
    const refs = things.flatMap((t) => t.fields.flatMap((f) => {
      if (f.type !== 'ref') return []
      const to = tableOf(w, spec, f.to)
      const lost = (changed: string, id: string) => `SELECT 1 FROM ${w.q(w.table(t))} AS x JOIN given_changed AS c ON c.kind = ${changed} AND c.id = ${id} WHERE NOT EXISTS (SELECT 1 FROM ${w.q(to)} AS y WHERE y.id = x.${w.q(f.name)})`
      return [`  IF EXISTS (${lost(w.lit(w.table(t)), 'x.id')}) OR EXISTS (${lost(w.lit(to), `x.${w.q(f.name)}`)}) THEN\n    ${w.refuse(`The ${f.name} of a ${t.name} has to be one there is.`)}\n  END IF;\n`]
    })).join('')
    const triggers = things.flatMap((t) => ONS.map((on) => {
      const note = (row: string) => `  INSERT INTO given_changed (kind, id) VALUES (${w.lit(w.table(t))}, ${row}.id) ON DUPLICATE KEY UPDATE seen = FALSE;\n`
      return w.trigger(`given_starts_${w.table(t)}_${on.toLowerCase()}`, on, t, '  CALL given_needs_start();\n') +
        w.trigger(`given_changes_${w.table(t)}_${on.toLowerCase()}`, on, t, on === 'INSERT' ? note('NEW') : on === 'DELETE' ? note('OLD') : note('OLD') + note('NEW'), 'AFTER')
    })).join('')
    return `-- Act on what was changed, and on what that changed, and then see that nothing refuses it.
DELIMITER //
CREATE PROCEDURE given_finish()
BEGIN
${loop && '  DECLARE rounds INTEGER DEFAULT 0;\n'}  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;
  CALL given_needs_start();
${loop}${checks}${refs}  DELETE FROM given_changed;
  UPDATE given_turn SET started = NULL, who = NULL;
  COMMIT;
END //
DELIMITER ;
${triggers}`
  }, {
    note: `CALL given_start(${spec.me ? 'who' : ''}); CALL ?; CALL given_finish();`, needs: '  CALL given_needs_start();\n',
    now: (name) => w.call(name),
    clock: (name, seconds) => {
      clock.push({ path: `clock/${name}.sql`, text: () => `-- Has MySQL itself keep the time. It needs event_scheduler to be on, which it is unless someone turned it off.\nDELIMITER //\nCREATE EVENT ${w.q(name)} ON SCHEDULE EVERY ${seconds} SECOND DO\nBEGIN\n  CALL given_start(${spec.me ? 'NULL' : ''});\n  CALL ${w.q(name)}();\n  CALL given_finish();\nEND //\nDELIMITER ;\n` })
      return `clock/${name}.sql has this run on time.`
    },
  })
  const points = acts ? '' : things.map((t) => w.points(t)).join('')
  const me = spec.me ? ME(w.q(tableOf(w, spec, spec.me.thing))) : ''
  if (points || me) out.tables.push({ path: 'tables/_refs.sql', text: () => `${points}${me}` })
  return { ...out, clock }
}
const tableOf = (w: MysqlWriter, spec: Spec, thing: string) => w.table(spec.things.get(thing)!)
const units = (spec: Spec): Unit[] => {
  const p = mysqlParts(spec)
  const all = [...p.tables, ...p.sets, ...p.rules, ...p.changes, ...p.clock]
  return [...all, { path: 'schema.sql', text: () => `-- Everything at once: mysql app < schema.sql\n\n${all.map((u) => u.text()).join('\n')}` }]
}
export const mysql: Target = { name: 'mysql', units, tries: async (...a) => (await import('./server.try')).tryMysql(...a), most: 1000 }
