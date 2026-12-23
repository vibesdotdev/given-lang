// MySQL as a target. It can put nothing off until a transaction is kept, and a trigger there may not write to
// the table that set it off. So a change is made between two calls, given_start and given_finish, and refused outside.

import { blankOf, saidOf, thingOf, type Effect, type Field, type Lit, type Spec, type Thing } from '../ir'
import { canMiss, pointsAt, Reach, type Change, type Known } from './reach'
import { family, parts, ServerWriter, waits, type Parts, type When } from './server'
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
  routine(name: string, body: string, on: { with?: Field[]; about?: Thing; settles?: boolean } = {}): string {
    const its = on.about ? [`  DECLARE it_id INTEGER;\n`, ...on.about.fields.map((f) => `  DECLARE ${this.it(f.name)} ${this.text(f)};\n`)].join('') : ''
    return `DELIMITER //\nCREATE PROCEDURE ${this.q(name)}(${on.settles ? 'given_since BIGINT' : (on.with ?? []).map((f) => `${this.given(f.name)} ${this.text(f)}`).join(', ')})\nBEGIN\n${its}${asides(body)}END //\nDELIMITER ;\n`
  }
  call(name: string, settles = false): string { return `CALL ${this.q(name)}(${settles ? 'given_since' : ''});` }
  readonly whose = 'CONNECTION_ID()'
  past(rec: string, f: Field): string {
    const is = `${rec}->>${this.lit(`$."${f.name}"`)}`
    return f.type === 'flag' ? `(CAST(${is} AS SIGNED) = 1)` : f.type === 'ref' ? `CAST(${is} AS SIGNED)` : f.type === 'number' ? `CAST(${is} AS DECIMAL(38, 10))` : `(CONVERT(${is} USING utf8mb4) COLLATE utf8mb4_0900_bin)`
  }
  moved(e: string, f: string): string { const at = this.lit(`$."${f}"`); return `NOT (${e}.was->${at} <=> ${e}.now->${at})` }
  // Worked out once and set aside, or it would be worked out again for every row.
  oneOf(value: string, queries: string[]): string { return `${value} IN (SELECT given_one.id FROM (${queries.join(' UNION ALL ')}) AS given_one (id))` }
  touched(ts: Iterable<Thing>): string { return `JSON_CONTAINS_PATH(@given_kinds, 'one', ${[...ts].map((t) => this.lit(`$."${this.table(t)}"`)).join(', ')})` }
  /** The index that finds rows by this. */
  by(t: Thing, col: string): string { return col === 'id' ? 'PRIMARY' : this.q(this.field(t, col).type === 'ref' ? col : `given_by_${col}`) }
  // In a small table MySQL would sooner look at every row, and lock what others are changing as it goes.
  override effect(e: Effect, it: (field: string) => string): string {
    const sql = super.effect(e, it)
    if (e.do === 'add') return sql
    const t = thingOf(this.spec, e.which.from)
    const by = this.spec.things.has(t.name) && e.which.where.find((p) => p.op === 'eq' && (p.field === 'id' || this.field(t, p.field).type === 'ref'))
    const table = this.q(this.table(t))
    return by && 'field' in by ? sql.replace(`DELETE FROM ${table} WHERE`, `DELETE ${table} FROM ${table} FORCE INDEX (${this.by(t, by.field)}) WHERE`).replace(`UPDATE ${table} SET`, `UPDATE ${table} FORCE INDEX (${this.by(t, by.field)}) SET`) : sql
  }
  index(t: Thing, f: Field): string { return `CREATE INDEX ${this.q(`given_by_${f.name}`)} ON ${this.q(this.table(t))} (${this.q(f.name)}${f.type === 'text' ? '(100)' : ''});\n` }
  refuse(why: string): string { return `CALL given_refuse(${this.lit(why)});` }
  it(f: string): string { return f === 'id' ? 'it_id' : this.q(`it_${f}`) }
  each(rule: string, t: Thing, body: string): string {
    const due = `FROM given_due WHERE whose = ${this.whose} AND rule = ${this.lit(rule)}`
    const next = `SELECT min(id) INTO it_id ${due};\n`
    return `  ${next}  WHILE it_id IS NOT NULL DO\n${t.fields.length ? `    SELECT ${t.fields.map((f) => `was->>${this.lit(`$."${f.name}"`)}`).join(', ')} INTO ${t.fields.map((f) => this.it(f.name)).join(', ')} ${due} AND id = it_id;\n` : ''}    DELETE given_due ${due.replace(' WHERE', ' FORCE INDEX (PRIMARY) WHERE')} AND id = it_id;\n${body}    ${next}  END WHILE;\n`
  }
  one(set: string, t: Thing, body: string): string {
    const fields = ['id', ...t.fields.map((f) => f.name)]
    const direct = this.direct({ from: set, where: [] }, (f) => this.it(f))
    return `  SELECT ${fields.map((f) => this.q(f)).join(', ')} INTO ${fields.map((f) => this.it(f)).join(', ')} FROM ${direct === undefined ? this.set(set) : this.q(this.table(t))} WHERE id = given_id${direct === undefined ? '' : `${direct && ` AND ${direct}`} FOR UPDATE`};\n  IF it_id IS NOT NULL THEN\n${body.replace(/^ {2}/gm, '    ')}  END IF;\n`
  }
  whole(t: Thing, x: string): string { return x ? `JSON_OBJECT(${t.fields.map((f) => `${this.lit(f.name)}, ${x}.${this.q(f.name)}`).join(', ')})` : 'JSON' }
  remember(list: string, select: string): string { return `REPLACE INTO ${list} (id, was) ${select};` }
  trigger(name: string, on: 'INSERT' | 'UPDATE' | 'DELETE', t: Thing, body: string, when = 'BEFORE'): string {
    return `DELIMITER //\nCREATE TRIGGER ${this.q(name)} ${when} ${on} ON ${this.q(this.table(t))} FOR EACH ROW\n${this.acts ? 'given: BEGIN\n  IF @given_undoes THEN LEAVE given; END IF;\n' : 'BEGIN\n'}${asides(body)}END //\nDELIMITER ;\n`
  }
  differs(a: string, b: string): string { return `NOT (${a} <=> ${b})` }
  // MySQL won't read from the table it is changing, unless that is worked out and set aside first.
  update(t: string, field: string, next: string, from: string): string { return `UPDATE /*+ NO_MERGE(given_new) */ ${t} JOIN (${from}) AS given_new ON given_new.id = ${t}.id SET ${t}.${field} = ${next} WHERE given_new.value IS NOT NULL;` }
  delete(t: string, from: string): string { return gone(t, `SELECT id FROM (${from}) AS given_old`) }
  nothing(): string { return 'NULL' }
}

/** Take away the rows with these ids, which are worked out first. */
const gone = (t: string, ids: string) => `SELECT JSON_ARRAYAGG(id) INTO @given_gone FROM (${ids}) AS given_ids; DELETE ${t} FROM JSON_TABLE(@given_gone, '$[*]' COLUMNS (id INTEGER PATH '$')) AS given_gone STRAIGHT_JOIN ${t} ON ${t}.id = given_gone.id;`
/**
 * Whatever is looked at by something other than a plain SELECT, such as the test of an IF or what a DELETE goes by, MySQL also locks,
 * row by row, in any order. That is not needed after what given_wait did, and would have changes end up waiting for each other. So looking comes first.
 */
const asides = (body: string) => body
  .replace(/^( *)IF (.*\bSELECT\b.*) THEN$/gm, '$1SELECT ($2) INTO @given_is;\n$1IF @given_is THEN')
  .replace(/^( *)DELETE FROM (`[^`]+`) WHERE (.*\bSELECT\b.*);$/gm, (_, by, t, where) => `${by}${gone(t, `SELECT id FROM ${t} WHERE ${where}`)}`)
  .replace(/^( *INSERT INTO `[^`]+` \([^)]*\)) VALUES \((.*\bSELECT\b.*)\);$/gm, '$1 SELECT $2;')
/** What is said here should mean the same whoever runs it, and however their server is set up. */
const SAME = `SET NAMES utf8mb4 COLLATE utf8mb4_0900_bin;\nSET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';\n`
const REFUSE = (acts: boolean) => `
DELIMITER //
CREATE PROCEDURE given_refuse(why TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin)
BEGIN
  DECLARE short VARCHAR(128) CHARACTER SET utf8mb4 DEFAULT IF(CHAR_LENGTH(why) > 128, CONCAT(LEFT(why, 125), '...'), why);
${acts ? `  DECLARE others INTEGER;
  -- What someone else left behind may be why. It is not kept for sure yet, so nobody is refused for it.
  SELECT EXISTS (SELECT 1 FROM given_changed WHERE whose <> CONNECTION_ID()) INTO others;
  IF others > 0 THEN
    ${AGAIN}
  END IF;
` : ''}  SET @given_refused = why;
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = short;
END //
DELIMITER ;
`
const AGAIN = `SIGNAL SQLSTATE '40001' SET MESSAGE_TEXT = 'Something else was changed since this statement began, so try it again.';`
const OWN = (w: MysqlWriter, me: boolean, families: { at: number; of: string }[]) => `
-- A change is made like this:
--   CALL given_start(${me ? '4' : ''}); ...one INSERT, UPDATE, DELETE or CALL...; CALL given_finish();${me ? '\n-- where 4 is who is asking, or NULL for nobody.' : ''}
-- To keep several together, put CALL given_next(); between them. Each is judged by what the one before it set off, so a second row that is
-- changed without that is refused, also when one statement changes both.
-- If any of it fails, ROLLBACK. When a sentence refused it, @given_refused is that sentence.
-- Each connection that is making a change. Nobody else sees that until the change is kept, when it is gone again. changed: something is
-- still to be acted on. within: a button and the like, or what a sentence sets off, is doing several things as one.
CREATE TABLE given_turn (started BIGINT UNSIGNED PRIMARY KEY, who INTEGER, changed BOOLEAN NOT NULL DEFAULT FALSE, within BOOLEAN NOT NULL DEFAULT FALSE);
-- What each of them has changed, as it was and as it is, and what is to be acted on. A quiet one no sentence minds, but it does say that
-- what is changed or removed next wasn't there before.
CREATE TABLE given_changed (whose BIGINT UNSIGNED NOT NULL, n BIGINT NOT NULL AUTO_INCREMENT, kind VARCHAR(64) NOT NULL, id INTEGER NOT NULL, was JSON, now JSON, quiet BOOLEAN NOT NULL DEFAULT FALSE, PRIMARY KEY (whose, n), KEY (n)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
CREATE TABLE given_due (whose BIGINT UNSIGNED, rule VARCHAR(64), id INTEGER, was JSON NOT NULL, PRIMARY KEY (whose, rule, id)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
-- What a COMMIT kept without given_finish, and a sentence then refused, so that it was put back as it was. why says which. later is what had
-- its id by then, and isn't kept either. Look here if something is missing. Nothing else uses it, so it can be emptied.
CREATE TABLE given_undone (nr BIGINT AUTO_INCREMENT PRIMARY KEY, happened TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, started BIGINT UNSIGNED, who INTEGER, kind VARCHAR(64), id INTEGER, was JSON, now JSON, why TEXT, later JSON,
  n BIGINT UNIQUE, seen JSON, gone BOOLEAN NOT NULL DEFAULT FALSE, rest BOOLEAN NOT NULL DEFAULT FALSE, finder BIGINT UNSIGNED, KEY (finder, n)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
-- What was pointed at but wasn't there when that mattered.
CREATE TABLE given_lost (whose BIGINT UNSIGNED, kind VARCHAR(64), id INTEGER, PRIMARY KEY (whose, kind, id)) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
-- What changes wait for: a table, or the rows of one that have a value somewhere, as two numbers. They are taken in the order of
-- those, and kept until the change is. Two values can come to the same number, which only makes them wait once in a while.
CREATE TABLE given_lock (family INTEGER, slot INTEGER, n BIGINT NOT NULL DEFAULT 0, PRIMARY KEY (family, slot));
${families.length ? `INSERT INTO given_lock (family, slot) SELECT f.family, d.a * 64 + e.a * 16 + g.a * 4 + h.a FROM (${families.map((f, i) => `SELECT ${f.at}${i ? '' : ' AS family'} /* ${f.of} */`).join(' UNION ALL ')}) AS f${['d', 'e', 'g', 'h'].map((x) => ` CROSS JOIN (SELECT 0 AS a UNION SELECT 1 UNION SELECT 2 UNION SELECT 3) AS ${x}`).join('')};\n` : ''}DELIMITER //
-- A statement goes on seeing everything as it was when it first looked. In the middle of one, what was waited for may have been
-- changed since, and then what is looked at here would be out of date. The count of those who had it before says so.
CREATE PROCEDURE given_wait(given_wanted JSON, amid BOOLEAN)
BEGIN
  DECLARE done BOOLEAN DEFAULT FALSE;
  DECLARE at_family, at_slot INTEGER;
  DECLARE latest, seen BIGINT;
  DECLARE wanted CURSOR FOR SELECT DISTINCT x.family, x.slot FROM JSON_TABLE(given_wanted, '$[*][*]' COLUMNS (family INTEGER PATH '$[0]', slot INTEGER PATH '$[1]')) AS x WHERE x.slot IS NOT NULL ORDER BY x.family, x.slot;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;
  SET latest = 0, seen = 0;
  OPEN wanted;
  waits: LOOP
    FETCH wanted INTO at_family, at_slot;
    IF done THEN LEAVE waits; END IF;
    SELECT latest + n INTO latest FROM given_lock FORCE INDEX (PRIMARY) WHERE family = at_family AND slot = at_slot FOR UPDATE;
  END LOOP;
  CLOSE wanted;
  SET done = FALSE;
  OPEN wanted;
  counts: LOOP
    FETCH wanted INTO at_family, at_slot;
    IF done THEN LEAVE counts; END IF;
    IF amid THEN
      SELECT seen + n INTO seen FROM given_lock WHERE family = at_family AND slot = at_slot;
    END IF;
    UPDATE given_lock FORCE INDEX (PRIMARY) SET n = n + 1 WHERE family = at_family AND slot = at_slot;
  END LOOP;
  CLOSE wanted;
  IF amid AND seen <> latest THEN
    ${AGAIN}
  END IF;
END //
CREATE PROCEDURE given_start(${me ? 'given_who INTEGER' : ''})
BEGIN
  DECLARE others INTEGER;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;
  -- One that was started here and never finished did not happen.
  SELECT count(*) INTO others FROM given_turn WHERE started = CONNECTION_ID();
  IF others > 0 THEN
    ROLLBACK;
  END IF;
  COMMIT; -- of anything else, as START TRANSACTION would do
  SET @given_undoes = NULL;
  SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
  START TRANSACTION;
  -- One that can be seen was kept by a COMMIT without being finished. Whoever is still at work can't be seen.
  SELECT EXISTS (SELECT 1 FROM given_changed) OR EXISTS (SELECT 1 FROM given_turn) INTO others;
  IF others > 0 THEN
    ROLLBACK;
    CALL given_clears();
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    START TRANSACTION;
    DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = CONNECTION_ID();
  END IF;
  SET @given_refused = NULL;
  INSERT INTO given_turn (started${me ? ', who' : ''}) VALUES (CONNECTION_ID()${me ? ', given_who' : ''});
  SAVEPOINT given_turn; -- gone as soon as anything is kept, which is how given_here knows
END //
CREATE PROCEDURE given_needs_start()
BEGIN
  DECLARE mine INTEGER;
  SELECT count(*) INTO mine FROM given_turn WHERE started = CONNECTION_ID() FOR SHARE; -- looks at it as it is now, and leaves what else this statement sees alone
  IF mine = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Make this change between CALL given_start(${me ? 'who' : ''}) and CALL given_finish().';
  END IF;
END //
-- Is this still what given_start began, or was there a COMMIT since, or something that does the same, like CREATE TABLE?
CREATE PROCEDURE given_here()
BEGIN
  DECLARE here BOOLEAN DEFAULT TRUE;
  CALL given_needs_start();
  BEGIN
    DECLARE CONTINUE HANDLER FOR 1305 SET here = FALSE;
    RELEASE SAVEPOINT given_turn;
  END;
  IF NOT here THEN
    ROLLBACK;
    CALL given_clears();
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'There was a COMMIT before this, so that was kept by itself. If it is not there, see given_undone.';
  END IF;
  SAVEPOINT given_turn;
END //
CREATE PROCEDURE given_takes_turn()
BEGIN
  DECLARE mine, waiting INTEGER;
  SELECT count(*), max(changed AND NOT within), max(within) INTO mine, waiting, @given_within FROM given_turn WHERE started = CONNECTION_ID() FOR SHARE;
  IF mine = 0 THEN
    CALL given_needs_start();
  END IF;
  IF waiting THEN
    CALL given_refuse('Only one row is changed at a time. CALL given_next(); before the next one.');
  END IF;
END //
CREATE PROCEDURE given_next()
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;
  CALL given_here();
  CALL given_settle();
END //
DELIMITER ;
`
const ME = (users: string) => `
-- Whoever is asking, for as long as a change lasts.
DELIMITER //
CREATE FUNCTION given_me() RETURNS INTEGER DETERMINISTIC READS SQL DATA
BEGIN
  DECLARE me INTEGER;
  SELECT min(id) INTO me FROM ${users} WHERE id = (SELECT who FROM given_turn WHERE started = CONNECTION_ID());
  RETURN me;
END //
DELIMITER ;
`

/**
 * What has to be waited for. given_start can't know what is coming, so it waits for nothing: what decides whether a row may be changed
 * is waited for as that happens, and the rest by given_finish, which knows everything. MySQL has no way to have one kind of change
 * wait only for the other kind and still see that it happened, so here whoever needs the same thing waits.
 */
function waiting(w: MysqlWriter, spec: Spec, reach: Reach): { families: { at: number; of: string }[]; early: string; late: string; lost: Thing[] } {
  const things = [...spec.things.values()]
  const families = new Map<number, string>()
  const lost = new Set<Thing>()
  const slot = (v: string, f: Field) => `CRC32(${f.type === 'number' ? `CAST(${v} AS DECIMAL(38, 10))` : f.type === 'flag' ? `IF(${v}, 1, 0)` : v}) MOD 256`
  const at = (n: Parameters<typeof family>[1]) => { const f = family(w, n); families.set(f, `${w.table(n.table)}${n.col ? `.${n.col}` : ''}`); return f }
  const who = `(SELECT who FROM given_turn WHERE started = CONNECTION_ID() FOR SHARE)`
  let early = ''
  for (const t of things) for (const [act, kind, rows] of [['INSERT', 'add', ['NEW']], ['UPDATE', 'change', ['OLD', 'NEW']], ['DELETE', 'remove', ['OLD']]] as const) {
    const { needs, holds } = waits(reach, t, (c) => c.kind === kind && reach.asksFirst(c))
    if (!needs.length && !holds.length) continue
    const values = (v: Known, of: readonly string[] = rows) => ('its' in v ? of.map((r) => `${r}.${w.q(v.its)}`) : 'lit' in v ? [w.lit(v.lit)] : ['@given_by'])
    const moved = (x: When) => (kind === 'change' ? x.fields.map((f) => w.differs(`OLD.${w.q(f)}`, `NEW.${w.q(f)}`)).join(' OR ') : 'TRUE')
    let body = JSON.stringify([needs, holds].map((xs) => xs.map((x) => ('need' in x ? x.need.val : x.hold.val)))).includes('"me"') ? `  SET @given_by = ${who};\n` : ''
    // A trigger can't take hold of rows in the table that set it off.
    for (const { hold: h, when } of holds) if (h.how === 'keep' && h.table !== t) {
      const own = pointsAt(t, h) && 'its' in h.val && `NEW.${w.q(h.val.its)}`
      if (own && kind === 'remove') continue
      if (own && h.looks) lost.add(h.table)
      const [row, held] = [`CAST(JSON_OBJECTAGG(id, ${w.whole(h.table, 'x')}) AS CHAR)`, `FROM ${w.q(w.table(h.table))} AS x WHERE id IN (${own || values(h.val).join(', ')})`]
      body += `  IF ${moved(when)} THEN\n    SELECT ${row} INTO @given_seen ${held} FOR SHARE;\n${h.looks ? `    SELECT ${row} INTO @given_was ${held};\n    IF NOT (@given_seen <=> @given_was) THEN\n      ${AGAIN}\n    END IF;\n` : ''}${own && h.looks ? `    IF @given_seen IS NULL THEN\n      INSERT IGNORE INTO given_lost (whose, kind, id) VALUES (${w.whose}, ${w.lit(w.table(h.table))}, ${own});\n    END IF;\n` : ''}  END IF;\n`
    }
    const keys = needs.flatMap(({ need: n, when }) => {
      const only = n.only ? ` AND (${n.only.flatMap((s) => rows.map((r) => `(${w.inside(s, (f) => `${r}.${w.q(f)}`) || 'TRUE'})`)).join(' OR ')})` : ''
      return (n.col ? [...new Set(values(n.val!))].map((v) => slot(v, w.field(n.table, n.col!))) : ['0']).map((x) => `JSON_ARRAY(${at(n)}, IF((${moved(when)})${only}, ${x}, NULL))`)
    })
    if (keys.length) body += `  CALL given_wait(JSON_ARRAY(JSON_ARRAY(${keys.join(', ')})), TRUE);\n`
    early += w.trigger(`given_locks_${act.toLowerCase()}_${w.table(t)}`, act, t, body)
  }
  let late = ''
  let any = false
  for (const t of things) {
    const asked: string[] = []
    let holding = ''
    const cond = (x: When) => {
      if (x.add && x.remove && x.fields.length === t.fields.length) return ''
      return ` AND (${[x.add ? 'e.was IS NULL' : '', x.remove ? 'e.now IS NULL' : '', x.fields.length ? `(e.was IS NOT NULL AND e.now IS NOT NULL AND (${x.fields.map((f) => w.moved('e', f)).join(' OR ')}))` : ''].filter((y) => y).join(' OR ')})`
    }
    const { needs, holds } = waits(reach, t, (c) => !reach.asksFirst(c))
    const rows = (v: Known, when: When, own = false) => ('its' in v ? (own ? ['now'] : ['was', 'now']).map((r) => `SELECT ${w.was(t, r)(v.its)} ${w.noted(t, true)}${cond(when)}`) : [`SELECT ${'lit' in v ? w.lit(v.lit) : 'given_me()'} ${w.noted(t, true)}${cond(when)}`])
    const hold = (to: Thing, col: string, of: string[], how: string) => `  SELECT count(*) INTO @given_seen FROM (SELECT DISTINCT y.value FROM (${of.join(' UNION ALL ')}) AS y (value) WHERE y.value IS NOT NULL) AS v STRAIGHT_JOIN ${w.q(w.table(to))} AS x FORCE INDEX (${w.by(to, col)}) ON x.${w.q(col)} = v.value FOR ${how} OF x;\n`
    // What it points at has to stay, or two changes could each see that nothing is wrong.
    for (const f of t.fields) if (f.type === 'ref') holding += hold(spec.things.get(f.to)!, 'id', rows({ its: f.name }, { add: true, remove: false, fields: [f.name] }, true), 'SHARE')
    for (const { hold: h, when } of holds) {
      if (!pointsAt(t, h)) holding += hold(h.table, h.col, rows(h.val, when), h.how === 'keep' ? 'SHARE' : 'UPDATE')
      if (!canMiss(t, h)) continue
      lost.add(h.table)
      const own = w.was(t, 'now')((h.val as { its: string }).its)
      holding = `  INSERT IGNORE INTO given_lost (whose, kind, id) SELECT ${w.whose}, ${w.lit(w.table(h.table))}, ${own} ${w.noted(t, true)}${cond(when)} AND e.now IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${w.q(w.table(h.table))} AS x WHERE x.id = ${own});\n` + holding // before they are held, or one could turn up in between
    }
    for (const { need: n, when } of needs) {
      const only = n.only ? ` AND (${n.only.flatMap((s) => [w.wasIn(s, t), w.wasIn(s, t, 'now')]).map((x) => `(${x})`).join(' OR ')})` : ''
      const slots = !n.col ? ['0'] : ('its' in n.val! ? ['was', 'now'].map((r) => w.was(t, r)((n.val as { its: string }).its)) : ['lit' in n.val! ? w.lit(n.val.lit) : 'given_me()']).map((v) => slot(v, w.field(n.table, n.col!)))
      for (const x of slots) asked.push(`JSON_ARRAY(${at(n)}, ${cond(when) || only ? `IF(TRUE${cond(when)}${only}, ${x}, NULL)` : x})`)
    }
    if (asked.length) holding += `  SELECT JSON_MERGE_PRESERVE(@given_wanted, coalesce(JSON_ARRAYAGG(JSON_ARRAY(\n    ${asked.join(',\n    ')})), JSON_ARRAY())) INTO @given_wanted ${w.noted(t, true)};\n`
    if (holding) late += `  IF ${w.touched([t])} THEN\n${holding.replace(/^(?=.)/gm, '  ')}  END IF;\n`
    any ||= asked.length > 0
  }
  if (any) late = `  SET @given_wanted = JSON_ARRAY();\n${late}  IF JSON_LENGTH(@given_wanted) > 0 THEN\n    CALL given_wait(@given_wanted, FALSE);\n  END IF;\n`
  return { families: [...families].map(([a, of]) => ({ at: a, of })), early, late, lost: [...lost] }
}

/**
 * What a COMMIT kept without given_finish. Such a row was never judged by what came with it, and what was locked for it is free again. So
 * all of them are taken back, the last one first, and then done again, the first one first, each as a change of its own by who asked for it. What
 * a sentence refuses then stays as it was. All of that is one transaction, so nobody else sees anything of it in between.
 */
function left(w: MysqlWriter, things: Thing[], lost: boolean): string {
  const at = 'FROM given_undone AS e WHERE e.n = at_n'
  const each = (body: (t: Thing, table: string) => string) => things.map((t, i) => `${i ? '  ELSEIF' : '  IF'} at_kind = ${w.lit(w.table(t))} THEN\n${body(t, w.q(w.table(t)))}`).join('') + '  END IF;\n'
  const put = (t: Thing, table: string, from: string, pad = '    ') => `${pad}INSERT INTO ${table} (${['id', ...t.fields.map((f) => w.q(f.name))].join(', ')}) SELECT ${['e.id', ...t.fields.map((f) => w.past(`e.${from}`, f))].join(', ')} ${at};\n`
  const drop = (table: string, pad = '    ') => `${pad}DELETE ${table} FROM ${table} FORCE INDEX (PRIMARY) WHERE id = at_id;\n`
  /** Something no sentence and no trigger is to see. */
  const quietly = (sql: string, pad = '    ') => `${pad}SET @given_undoes = TRUE;\n${sql}${pad}SET @given_undoes = NULL;\n`
  // Only what this one changed, and only if nobody has changed it again since.
  const set = (t: Thing, table: string, to: string, still: (f: Field) => string) => (t.fields.length ? `    UPDATE ${table} AS x JOIN given_undone AS e ON e.n = at_n SET ${t.fields.map((f) => `x.${w.q(f.name)} = IF(${w.moved('e', f.name)} AND ${still(f)}, ${w.past(`e.${to}`, f)}, x.${w.q(f.name)})`).join(', ')} WHERE x.id = at_id;\n` : '')
  const whose = 'finder = CONNECTION_ID()'
  return `-- Take back one row, whatever it was. What others did to it since that no sentence minds is remembered: seen is how it was found, gone that it
-- was not there, and later what was there instead of what this one removed.
DELIMITER //
CREATE PROCEDURE given_undo(at_n BIGINT)
BEGIN
  DECLARE at_kind VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  DECLARE at_id, there INTEGER;
  DECLARE adds, removes BOOLEAN;
  DECLARE no INTEGER;
  DECLARE state CHAR(5);
  DECLARE said TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    GET DIAGNOSTICS CONDITION 1 state = RETURNED_SQLSTATE, no = MYSQL_ERRNO, said = MESSAGE_TEXT;
    SET @given_undoes = NULL;
    IF state = '40001' OR no = 1205 OR @given_tries < 10 THEN
      RESIGNAL;
    END IF;
    -- Someone got around the triggers. That may not stop everyone else for good, so it stays, and this says so.
    ROLLBACK TO SAVEPOINT given_undo;
    UPDATE given_undone SET why = CONCAT('KEPT, as it could not be taken back: ', said), finder = NULL, seen = NULL, n = NULL WHERE n = at_n;
  END;
  SAVEPOINT given_undo;
  SELECT kind, id, was IS NULL, now IS NULL INTO at_kind, at_id, adds, removes FROM given_undone WHERE n = at_n;
${each((t, table) => `    SELECT count(*) INTO there FROM ${table} FORCE INDEX (PRIMARY) WHERE id = at_id FOR UPDATE;
    UPDATE given_undone AS e LEFT JOIN ${table} AS x ON x.id = at_id SET e.seen = IF(x.id IS NULL, e.now, ${w.whole(t, 'x')}), e.gone = x.id IS NULL AND NOT removes, e.later = IF(removes AND x.id IS NOT NULL, ${w.whole(t, 'x')}, NULL) WHERE e.n = at_n;
${quietly(`    IF adds OR removes THEN\n${drop(table, '      ')}    END IF;\n    IF removes OR (NOT adds AND NOT there) THEN\n${put(t, table, 'was', '      ')}    ELSEIF NOT adds THEN\n${set(t, table, 'was', (f) => `x.${w.q(f.name)} <=> ${w.past('e.now', f)}`).replace(/^(?=.)/gm, '  ') || '      SET there = there;\n'}    END IF;\n`)}`)}END //
-- And do it again, as a change like any other.
CREATE PROCEDURE given_redo(at_n BIGINT)
BEGIN
  DECLARE at_kind VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  DECLARE at_id, asker, there, no INTEGER;
  DECLARE adds, removes, was_gone BOOLEAN;
  DECLARE state CHAR(5);
  DECLARE said TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
  SELECT kind, id, who, was IS NULL, now IS NULL, gone INTO at_kind, at_id, asker, adds, removes, was_gone FROM given_undone WHERE n = at_n;
  UPDATE given_turn FORCE INDEX (PRIMARY) SET who = asker, changed = FALSE, within = FALSE WHERE started = CONNECTION_ID();
  SET @given_refused = NULL;
  SAVEPOINT given_redo;
  BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
      GET DIAGNOSTICS CONDITION 1 state = RETURNED_SQLSTATE, no = MYSQL_ERRNO, said = MESSAGE_TEXT;
      IF state = '40001' OR no = 1205 THEN
        RESIGNAL; -- it got in someone's way, which says nothing about whether it may be
      END IF;
      ROLLBACK TO SAVEPOINT given_redo;
      UPDATE given_undone SET why = coalesce(@given_refused, said) WHERE n = at_n;
    END;
${each((t, table) => `    SELECT count(*) INTO there FROM ${table} FORCE INDEX (PRIMARY) WHERE id = at_id FOR UPDATE;
    IF NOT adds AND NOT there THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'What it changed is not there any more.';
    END IF;
    IF adds THEN
${put(t, table, 'seen', '      ')}    ELSEIF removes THEN
${drop(table, '      ')}    ELSE
${set(t, table, 'now', (f) => `${w.past('e.seen', f)} <=> ${w.past('e.now', f)}`).replace(/^(?=.)/gm, '  ') || '      SET there = there;\n'}    END IF;
`).replace(/^(?=.)/gm, '  ')}    CALL given_settle();
  END;
  -- And what others did to it after.
  BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
      GET DIAGNOSTICS CONDITION 1 state = RETURNED_SQLSTATE, no = MYSQL_ERRNO, said = MESSAGE_TEXT;
      SET @given_undoes = NULL;
      IF state = '40001' OR no = 1205 THEN
        RESIGNAL;
      END IF;
      ROLLBACK TO SAVEPOINT given_after;
      UPDATE given_undone SET why = coalesce(why, CONCAT('What was done to it later could not be done again: ', said)) WHERE n = at_n;
    END;
    SAVEPOINT given_after;
${each((t, table) => `    SELECT count(*) INTO there FROM ${table} FORCE INDEX (PRIMARY) WHERE id = at_id FOR UPDATE;
${quietly(`    IF was_gone THEN\n${drop(table, '      ')}    ELSEIF NOT there AND (SELECT later IS NOT NULL FROM given_undone WHERE n = at_n) THEN\n${put(t, table, 'later', '      ')}      UPDATE given_undone SET later = NULL WHERE n = at_n;\n    END IF;\n`)}`).replace(/^(?=.)/gm, '  ')}  END;
  DELETE FROM given_undone WHERE n = at_n AND why IS NULL;
  UPDATE given_undone SET finder = NULL, seen = NULL, n = NULL WHERE n = at_n;
END //
-- Everything that was left, once. @given_again is what got in the way, if anything did.
CREATE PROCEDURE given_clear()
BEGIN
  DECLARE at_n, at_whose, mine, one BIGINT;
  DECLARE no INTEGER;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    GET DIAGNOSTICS CONDITION 1 no = MYSQL_ERRNO;
    SET @given_undoes = NULL;
    ROLLBACK;
    IF no NOT IN (1062, 1205, 1213, 1451, 1452, 1644) THEN
      RESIGNAL;
    END IF;
    SET @given_again = no;
  END;
  SET @given_again = NULL;
  SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
  START TRANSACTION;
  -- Whoever takes a note has it to do. Someone else who found it too waits here, and then it is gone.
  SELECT max(n) INTO at_n FROM given_changed;
  WHILE at_n IS NOT NULL DO
    SELECT min(whose) INTO at_whose FROM given_changed WHERE n = at_n;
    SELECT count(*) INTO mine FROM given_changed FORCE INDEX (PRIMARY) WHERE whose = at_whose AND n = at_n FOR UPDATE;
    IF mine THEN
      -- Of a change that was stopped halfway only the first is what was asked for. The rest is what that had set off.
      SELECT count(*) INTO one FROM given_changed WHERE whose = at_whose AND n < at_n;
      INSERT INTO given_undone (n, started, who, kind, id, was, now, rest, finder) SELECT n, whose, (SELECT who FROM given_turn WHERE started = at_whose), kind, id, was, now, one > 0, CONNECTION_ID() FROM given_changed WHERE whose = at_whose AND n = at_n;
      DELETE given_changed FROM given_changed FORCE INDEX (PRIMARY) WHERE whose = at_whose AND n = at_n;
      DELETE given_due FROM given_due FORCE INDEX (PRIMARY) WHERE whose = at_whose;
${lost ? '      DELETE given_lost FROM given_lost FORCE INDEX (PRIMARY) WHERE whose = at_whose;\n' : ''}    END IF;
    SELECT max(n) INTO at_n FROM given_changed WHERE n < at_n;
  END WHILE;
  SELECT min(started) INTO at_whose FROM given_turn;
  WHILE at_whose IS NOT NULL DO
    -- Whoever holds on to theirs is using it.
    SELECT count(*) INTO mine FROM given_turn FORCE INDEX (PRIMARY) WHERE started = at_whose FOR UPDATE SKIP LOCKED;
    IF mine THEN
      DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = at_whose;
    END IF;
    SELECT min(started) INTO at_whose FROM given_turn WHERE started > at_whose;
  END WHILE;
  SELECT max(n) INTO at_n FROM given_undone WHERE ${whose};
  IF at_n IS NOT NULL THEN
    DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = CONNECTION_ID();
    INSERT INTO given_turn (started) VALUES (CONNECTION_ID());
    WHILE at_n IS NOT NULL DO
      CALL given_undo(at_n);
      SELECT max(n) INTO at_n FROM given_undone WHERE ${whose} AND n < at_n;
    END WHILE;
    DELETE given_undone FROM given_undone FORCE INDEX (finder) WHERE ${whose} AND rest;
    SELECT min(n) INTO at_n FROM given_undone WHERE ${whose};
    WHILE at_n IS NOT NULL DO
      CALL given_redo(at_n);
      SELECT min(n) INTO at_n FROM given_undone WHERE ${whose} AND n > at_n;
    END WHILE;
    DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = CONNECTION_ID();
  END IF;
  COMMIT;
END //
CREATE PROCEDURE given_clears()
BEGIN
  SET @given_tries = 0;
  REPEAT
    CALL given_clear();
    SET @given_tries = @given_tries + 1;
  UNTIL @given_again IS NULL OR @given_again = 1205 OR @given_tries = 100 END REPEAT;
  SET @given_refused = NULL;
  IF @given_again IS NOT NULL THEN
    ${AGAIN}
  END IF;
END //
DELIMITER ;
`
}

export function mysqlParts(spec: Spec): Parts & { clock: Unit[] } {
  const acts = spec.rules.length + saidOf(spec.guards).length + spec.refuses.length + spec.buttons.length + spec.everys.length + spec.outsides.length > 0 || !!spec.me
  const w = new MysqlWriter(spec, acts)
  const reach = new Reach(spec, w)
  const things = [...spec.things.values()]
  const clock: Unit[] = []
  const { families, early, late, lost } = waiting(w, spec, reach)
  const out = parts(spec, w, reach, SAME + (things.length ? REFUSE(acts) : '') + (acts ? OWN(w, !!spec.me, families) : ''), acts ? early : '', ({ notes, happens, checks }) => {
    if (!acts) return ''
    const refs = things.flatMap((t) => t.fields.flatMap((f) => {
      if (f.type !== 'ref') return []
      const to = tableOf(w, spec, f.to)
      const wrong = (of: Thing, id: string, gone = '') => `  IF ${w.touched([of])} AND EXISTS (SELECT 1 FROM given_changed AS e STRAIGHT_JOIN ${w.q(w.table(t))} AS x ON ${id} = e.id WHERE e.whose = ${w.whose} AND e.kind = ${w.lit(w.table(of))}${gone} AND NOT EXISTS (SELECT 1 FROM ${w.q(to)} AS y WHERE y.id = x.${w.q(f.name)})) THEN\n    ${w.refuse(`The ${f.name} of a ${t.name} has to be one there is.`)}\n  END IF;\n`
      return [wrong(t, 'x.id'), wrong(spec.things.get(f.to)!, `x.${w.q(f.name)}`, ' AND e.now IS NULL')]
    })).join('')
    // One that turns up after all, and not by this change, was added by someone else after it mattered.
    const found = lost.map((t) => `  IF EXISTS (SELECT 1 FROM given_lost AS l JOIN ${w.q(w.table(t))} AS x ON x.id = l.id WHERE l.whose = ${w.whose} AND l.kind = ${w.lit(w.table(t))} AND NOT EXISTS (SELECT 1 ${w.noted(t, false)} AND e.id = l.id)) THEN\n    ${AGAIN}\n  END IF;\n`).join('')
    const pointed = new Set(things.flatMap((t) => t.fields.flatMap((f) => (f.type === 'ref' ? [f.to] : []))))
    // Nothing is noted down that nobody would look at. REPLACE takes a row away after it has judged the one that comes instead.
    const minds = (c: Change) => reach.matters(c).length > 0 || reach.of(c).needs.length + reach.of(c).holds.length > 0 ||
      (c.kind === 'remove' ? pointed.has(c.thing.name) || spec.guards.some((g) => g.act === 'add' && g.thing === c.thing.name) : c.thing.fields.some((f) => f.type === 'ref' && (!c.field || c.field === f.name)))
    const triggers = things.flatMap((t) => {
      const minded = reach.changes().filter((c) => c.thing === t && minds(c))
      if (!minded.length && !spec.guards.some((g) => g.thing === t.name)) return []
      const fields = t.fields.filter((f) => minded.some((c) => c.field === f.name))
      const quiet = !minded.some((c) => c.kind === 'add')
      const note = (was: string, now: string) => `  INSERT INTO given_changed (whose, kind, id, was, now${quiet && !was ? ', quiet' : ''}) VALUES (${w.whose}, ${w.lit(w.table(t))}, ${now || was}.id, ${was ? w.whole(t, was) : 'NULL'}, ${now ? w.whole(t, now) : 'NULL'}${quiet && !was ? ', TRUE' : ''});\n  UPDATE given_turn FORCE INDEX (PRIMARY) SET changed = TRUE WHERE started = ${w.whose};\n`
      const inner = (test: string, body: string) => `  IF ${test} THEN\n${body.replace(/^(?=.)/gm, '  ')}  END IF;\n`
      const turn = '  CALL given_takes_turn();\n'
      const after = { INSERT: turn + (quiet ? inner('@given_within', note('', 'NEW')) : note('', 'NEW')), DELETE: minded.some((c) => c.kind === 'remove') ? turn + note('OLD', '') : '',
        UPDATE: fields.length ? inner(fields.map((f) => w.differs(`OLD.${w.q(f.name)}`, `NEW.${w.q(f.name)}`)).join(' OR '), turn + note('OLD', 'NEW')) : '' }
      return ONS.map((on) => w.trigger(`given_starts_${w.table(t)}_${on.toLowerCase()}`, on, t, turn) + (after[on] && w.trigger(`given_changes_${w.table(t)}_${on.toLowerCase()}`, on, t, after[on], 'AFTER')))
    }).join('')
    const act = happens && `${notes}    IF EXISTS (SELECT 1 FROM given_due WHERE whose = ${w.whose}) THEN\n${happens.replace(/^/gm, '  ').replace(/ +$/, '')}    END IF;\n`
    return `${late && w.routine('given_locks', late, { settles: true })}-- Act on what was changed, and on what that changed, and then see that nothing refuses it.
DELIMITER //
CREATE PROCEDURE given_settle()
BEGIN
  DECLARE rounds INTEGER DEFAULT 0;
  DECLARE given_since, last BIGINT DEFAULT 0;
  UPDATE given_turn FORCE INDEX (PRIMARY) SET within = TRUE WHERE started = ${w.whose};
  SELECT max(n), JSON_OBJECTAGG(IF(quiet, '', kind), 1) INTO last, @given_kinds FROM given_changed WHERE whose = ${w.whose};
  WHILE last IS NOT NULL DO
    SET rounds = rounds + 1;
    IF rounds > 1000 THEN
      ${w.refuse('These sentences keep setting each other off.')}
    END IF;
${late && `    ${w.call('given_locks', true)}\n`}${asides(act)}    SET given_since = last;
    SELECT max(n), JSON_OBJECTAGG(IF(quiet, '', kind), 1) INTO last, @given_kinds FROM given_changed WHERE whose = ${w.whose} AND n > given_since;
  END WHILE;
  IF given_since > 0 THEN
    SET given_since = 0;
    SELECT JSON_OBJECTAGG(IF(quiet, '', kind), 1) INTO @given_kinds FROM given_changed WHERE whose = ${w.whose};
${checks}${asides(refs + found).replace(/^(?=.)/gm, '  ')}    DELETE given_changed FROM given_changed FORCE INDEX (PRIMARY) WHERE whose = ${w.whose};
  END IF;
${lost.length ? `  DELETE given_lost FROM given_lost FORCE INDEX (PRIMARY) WHERE whose = ${w.whose};\n` : ''}  -- What someone else left behind is not kept for sure yet, so nothing may be based on it.
  SELECT EXISTS (SELECT 1 FROM given_changed WHERE whose <> ${w.whose}) INTO last;
  IF last > 0 THEN
    ${AGAIN}
  END IF;
  UPDATE given_turn FORCE INDEX (PRIMARY) SET changed = FALSE, within = FALSE WHERE started = ${w.whose};
END //
CREATE PROCEDURE given_finish()
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;
  CALL given_here();
  CALL given_settle();
  DELETE given_turn FROM given_turn FORCE INDEX (PRIMARY) WHERE started = ${w.whose};
  COMMIT;
END //
DELIMITER ;
${left(w, things, lost.length > 0)}${triggers}`
  }, {
    note: `CALL given_start(${spec.me ? 'who' : ''}); CALL ?; CALL given_finish();`, needs: '  DECLARE EXIT HANDLER FOR SQLEXCEPTION\n  BEGIN\n    ROLLBACK; -- or half of it could be kept\n    RESIGNAL;\n  END;\n  CALL given_here();\n  CALL given_takes_turn();\n',
    begins: `  UPDATE given_turn FORCE INDEX (PRIMARY) SET within = TRUE WHERE started = ${w.whose};\n`,
    ends: '  CALL given_settle();\n', // a COMMIT after this keeps all of it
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
