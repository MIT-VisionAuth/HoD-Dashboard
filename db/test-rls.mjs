// Runs schema.sql in an embedded PostgreSQL and checks department isolation.
// npm i @electric-sql/pglite && node test-rls.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
await db.exec(`create role anon; create role authenticated;
  create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to authenticated; grant execute on function auth.uid to authenticated;`);
await db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

const id = n => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const [D1, D2, HOD1, HOD2, OUTSIDER, S1, S2, S3, F2] = [1, 2, 11, 12, 13, 21, 22, 23, 32].map(id);
await db.exec(`insert into departments values ('${D1}','CE'),('${D2}','ME');
  insert into user_roles values ('${HOD1}','hod','${D1}'),('${HOD2}','hod','${D2}'),('${OUTSIDER}','faculty','${D1}');
  insert into students values ('${S1}','${D1}','A','P1','a@x'),('${S2}','${D2}','B','P2','b@x'),('${S3}','${D1}','C','P3','c@x');
  insert into enrollments (student_id,department_id,academic_year,year_of_study,eligible) values ('${S1}','${D1}','2026-27',2,true),('${S2}','${D2}','2026-27',2,true),('${S3}','${D1}','2026-27',2,false);
  insert into faculty values ('${F2}','${D2}','F','R2','f@x','Professor','2020-01-01',null,'Active');`);

let passed = 0;
const as = async (uid, sql) => {
  await db.exec(`set test.uid = '${uid}'; set role authenticated`);
  try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); }
};
const test = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };
const denied = (uid, sql) => assert.rejects(as(uid, sql));

await test('HOD sees only own department', async () => assert.deepEqual((await as(HOD1, 'select prn from students order by prn')).map(r => r.prn), ['P1', 'P3']));
await test('asking for another department returns nothing', async () => assert.equal((await as(HOD1, `select * from students where department_id = '${D2}'`)).length, 0));
await test('a non-HOD sees nothing', async () => assert.equal((await as(OUTSIDER, 'select * from students')).length, 0));
await test('no direct writes to students, attendance, roles or audit', async () => {
  await denied(HOD1, "update students set name = 'x'");
  await denied(HOD1, 'update attendance_summary set attended = 1');
  await denied(HOD1, 'delete from audit_log');
  await denied(HOD1, `insert into user_roles values ('${HOD1}','admin',null)`);
});
await test('cannot promote another department’s student', () => denied(HOD1, `select promote_students(array['${S2}']::uuid[], '2026-27', '2027-28')`));
await test('bulk promotion is all or nothing', async () => {
  await denied(HOD1, `select promote_students(array['${S1}','${S3}']::uuid[], '2026-27', '2027-28')`);
  assert.equal((await as(HOD1, 'select * from promotions')).length, 0);
});
await test('eligible student is promoted and audited', async () => {
  await as(HOD1, `select promote_students(array['${S1}']::uuid[], '2026-27', '2027-28')`);
  assert.ok((await as(HOD1, "select * from audit_log where module = 'promotions'")).length === 1);
  assert.equal((await as(HOD2, 'select * from audit_log where user_id is not null')).length, 0);
});
await test('non-promotion needs own student and own evidence folder', async () => {
  await denied(HOD1, `select record_non_promotion('${S2}','2026-27','Long enough reason','${D1}/a.pdf')`);
  await denied(HOD1, `select record_non_promotion('${S3}','2026-27','Long enough reason','${D2}/a.pdf')`);
  await as(HOD1, `select record_non_promotion('${S3}','2026-27','Long enough reason','${D1}/a.pdf')`);
});
await test('faculty is added to the HOD’s own department', async () => {
  await as(HOD1, "select add_faculty('N','R9','n@x','Professor','2025-01-01')");
  assert.equal((await as(HOD2, "select * from faculty where reg_id = 'R9'")).length, 0);
});
await test('cannot assign using another department’s faculty', () => denied(HOD1, `select save_assignment('${id(99)}','${id(98)}','${F2}')`));
console.log(`${passed} passed`);
