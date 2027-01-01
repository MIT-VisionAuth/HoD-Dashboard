/* FICTIONAL demo data and an in-memory stand-in for the HOD backend. Loaded only in demo mode.
   It enforces the same rules the real backend must enforce; reload resets everything. */
export const YEARS = ['FY', 'SY', 'TY', 'Final Year'];
const CURRENT = '2026-27', PREVIOUS = '2025-26', NEXT = '2027-28';
const DEPT = { id: 'demo-ce', name: 'Computer Engineering' };

let seed = 11;
const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const pick = a => a[Math.floor(rand() * a.length)];
const FIRST = ['Aarav', 'Aditi', 'Ananya', 'Arjun', 'Devika', 'Ishaan', 'Kabir', 'Kavya', 'Meera', 'Neel', 'Omkar', 'Pranav', 'Riya', 'Rohan', 'Sakshi', 'Saniya', 'Shreyas', 'Tanvi', 'Vedant', 'Zoya'];
const LAST = ['Bhosale', 'Chavan', 'Deshpande', 'Gaikwad', 'Iyer', 'Jadhav', 'Joshi', 'Kale', 'Kulkarni', 'More', 'Pawar', 'Patil', 'Shaikh', 'Shinde', 'Wagh'];

const FACULTY_NAMES = ['Dr. Meera Joshi', 'Prof. Sameer Patil', 'Prof. Nikhil Rao', 'Dr. Farah Shaikh', 'Prof. Anita Deshpande', 'Prof. Rohan Kale', 'Dr. Vivek Kulkarni', 'Prof. Sneha Pawar', 'Prof. Amit Jadhav', 'Dr. Priya Nair', 'Prof. Kiran More', 'Prof. Leena Gokhale'];
const CURRICULUM = {
  FY: [['Programming Fundamentals', 'Theory'], ['Engineering Mathematics', 'Theory'], ['Digital Logic', 'Theory'], ['Programming Laboratory', 'Lab']],
  SY: [['Data Structures', 'Theory'], ['Discrete Mathematics', 'Theory'], ['Computer Organisation', 'Theory'], ['Data Structures Laboratory', 'Lab']],
  TY: [['Operating Systems', 'Theory'], ['Computer Networks', 'Theory'], ['Theory of Computation', 'Theory'], ['Networks Laboratory', 'Lab']],
  'Final Year': [['Distributed Systems', 'Theory'], ['Information Security', 'Theory'], ['Software Project Management', 'Theory'], ['Security Laboratory', 'Lab']]
};

function buildYear(ay, prefix) {
  const divisions = [], batches = [], students = [], subjects = [], assignments = [], attendance = [], incomplete = [];
  YEARS.forEach((year, yi) => ['A', 'B'].forEach((name, di) => {
    const id = `${prefix}D${yi}${name}`;
    divisions.push({ id, academicYear: ay, year, name, classTeacherId: `F${yi * 2 + di + 1}`, status: 'Active' });
    for (let b = 1; b <= 3; b++) batches.push({ id: `${id}${b}`, divisionId: id, name: `${name}${b}` });
    for (let i = 0; i < 24; i++) {
      const first = pick(FIRST), last = pick(LAST), n = students.length + 1;
      const ex = rand() < .12 ? { type: pick(['Medical', 'OD', 'Leave']), status: rand() < .7 ? 'approved' : 'pending' } : null;
      students.push({ id: `${prefix}S${n}`, name: `${first} ${last}`, prn: `DEMO${2026 - yi}CE${String(n).padStart(4, '0')}`,
        email: `${first}.${last}${n}@college.example`.toLowerCase(), academicYear: ay, year, divisionId: id, batchId: `${id}${(i % 3) + 1}`,
        status: 'Active', exception: ex, ability: rand() < .14 ? .5 + rand() * .2 : .74 + rand() * .24 });
    }
  }));
  YEARS.forEach((year, yi) => {
    const divs = divisions.filter(d => d.year === year);
    const add = (name, type, divisionIds, k) => subjects.push({ id: `${prefix}J${yi}${k}`, code: `DEMO-CE${yi + 1}0${k + 1}`, name, description: '', academicYear: ay, semester: 'Odd', year, type,
      credits: type === 'Lab' ? 1 : 3, divisionIds, batchIds: type === 'Lab' ? batches.filter(b => divisionIds.includes(b.divisionId)).map(b => b.id) : [], status: 'Active' });
    CURRICULUM[year].forEach(([n, t], k) => add(n, t, divs.map(d => d.id), k));
    if (year === 'TY') { add('Data Science Elective', 'Theory', [divs[0].id], 4); add('Cloud Computing Elective', 'Theory', [divs[1].id], 5); }
  });
  const held = new Map();
  subjects.forEach((s, si) => s.divisionIds.forEach((divId, di) => {
    const targets = s.type === 'Lab' ? batches.filter(b => b.divisionId === divId).map(b => b.id) : [null];
    targets.forEach((batchId, bi) => {
      const facultyId = `F${((si * 2 + di + bi) % FACULTY_NAMES.length) + 1}`;
      // A few current-year classes are left unassigned so that assigning can be demonstrated.
      if (!(ay === CURRENT && s.year === 'FY' && s.code.endsWith('03'))) assignments.push({ id: `${prefix}A${assignments.length + 1}`, subjectId: s.id, divisionId: divId, batchId, facultyId, assignedOn: `${ay.slice(0, 4)}-07-08` });
      held.set(`${s.id}|${batchId || divId}`, s.type === 'Lab' ? 10 + Math.floor(rand() * 4) : 30 + Math.floor(rand() * 10));
    });
    if (rand() < .12) incomplete.push({ subjectId: s.id, divisionId: divId, pendingSessions: 1 + Math.floor(rand() * 3) });
  }));
  students.forEach(st => {
    const hard = rand();
    subjects.filter(s => s.divisionIds.includes(st.divisionId)).forEach(s => {
      const conducted = held.get(`${s.id}|${s.type === 'Lab' ? st.batchId : st.divisionId}`);
      const drag = s.name === 'Discrete Mathematics' || s.name === 'Theory of Computation' ? .1 : 0;
      const p = Math.max(0, Math.min(1, st.ability - drag + (rand() - .5) * .12 - (hard < .03 ? .1 : 0)));
      attendance.push({ studentId: st.id, subjectId: s.id, conducted, attended: Math.round(conducted * p) });
    });
    delete st.ability;
  });
  return { divisions, batches, students, subjects, assignments, attendance, incomplete, semester: 'Odd semester (Jul–Dec)' };
}

const db = {
  profile: { name: 'Dr. Sunita Deshmukh', email: 'hod.ce@college.example', designation: 'Head of Department', department: DEPT, currentYear: CURRENT, nextYear: NEXT, years: [CURRENT, PREVIOUS], institutionDomain: 'college.example' },
  years: { [CURRENT]: buildYear(CURRENT, 'n'), [PREVIOUS]: buildYear(PREVIOUS, 'p') },
  faculty: FACULTY_NAMES.map((name, i) => ({ id: `F${i + 1}`, name, regId: `DEMO-FAC-${101 + i}`, email: `${name.split(' ').slice(1).join('.').toLowerCase()}@college.example`,
    designation: i % 4 === 0 ? 'Associate Professor' : 'Assistant Professor', joiningDate: `${2014 + i}-07-01`, phone: `90000 001${String(i).padStart(2, '0')}`, status: i === 11 ? 'On leave' : 'Active' })),
  promotions: [], nonPromotions: [],
  audit: [
    { at: '2026-07-08T11:20:00', user: 'Dr. Sunita Deshmukh', action: 'Assignment added', module: 'Teaching Assignments', recordId: 'nA1', description: 'Initial allocation for the odd semester', before: '', after: 'Dr. Meera Joshi' },
    { at: '2026-07-02T15:05:00', user: 'Dr. Sunita Deshmukh', action: 'Faculty added', module: 'Faculty', recordId: 'F12', description: 'Added Prof. Leena Gokhale', before: '', after: 'DEMO-FAC-112' }
  ],
  notifications: [
    { id: 1, title: 'Attendance records incomplete', body: 'Some classes have sessions not yet finalised.', link: '#/attendance', read: false },
    { id: 2, title: 'Students below requirement', body: 'Review the below-threshold list before promotion.', link: '#/reports?type=below', read: false },
    { id: 3, title: 'Unassigned classes', body: 'Some FY classes have no faculty assigned.', link: '#/assignments', read: false }
  ],
  prefs: { attendanceAlerts: true, assignmentAlerts: true, email: false },
  tickets: []
};

const fail = message => { throw Object.assign(new Error(message), { kind: 'client' }); };
const clone = v => structuredClone(v);
const uid = p => `${p}${Math.random().toString(36).slice(2, 8)}`;
const log = (action, module, recordId, description, before = '', after = '') =>
  db.audit.unshift(Object.freeze({ at: new Date().toISOString(), user: db.profile.name, action, module, recordId, description, before, after }));
const cur = () => db.years[CURRENT];
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const byId = (list, id, what) => list.find(x => x.id === id) || fail(`${what} was not found in your department.`);

export const handlers = {
  profile: () => db.profile,
  snapshot: ({ year }) => ({ ...(db.years[year] || fail('Academic year not available.')), faculty: db.faculty, promotions: db.promotions, nonPromotions: db.nonPromotions }),
  audit_log: () => db.audit,
  notifications: () => db.notifications,
  read_notifications: () => { db.notifications.forEach(n => { n.read = true; }); },
  preferences: () => db.prefs,
  save_preferences: p => Object.assign(db.prefs, p),
  support_request: ({ message }) => { const id = `SUP-${101 + db.tickets.length}`; db.tickets.push({ id, message }); return { id }; },

  promote_students: ({ studentIds, eligible }) => {
    // The real backend decides eligibility itself; the demo receives the ids computed by the same rule.
    const list = studentIds.map(id => byId(cur().students, id, 'Student'));
    for (const s of list) {
      if (s.year === 'Final Year') fail('Final Year students cannot be promoted further.');
      if (db.promotions.some(p => p.studentId === s.id)) fail(`${s.name} is already promoted.`);
      if (db.nonPromotions.some(p => p.studentId === s.id)) fail(`${s.name} has a non-promotion record.`);
      if (eligible && !eligible.includes(s.id)) fail(`${s.name} is not eligible.`);
    }
    for (const s of list) { // all checks passed: apply together
      const to = YEARS[YEARS.indexOf(s.year) + 1];
      db.promotions.unshift({ studentId: s.id, name: s.name, prn: s.prn, from: s.year, to, academicYear: NEXT, at: new Date().toISOString(), by: db.profile.name, remarks: '' });
      s.status = 'Promoted';
      log('Student promoted', 'Student Promotion', s.id, `${s.name} (${s.prn})`, `${s.year} ${CURRENT}`, `${to} ${NEXT}`);
    }
    return { count: list.length };
  },
  record_non_promotion: ({ studentId, reason, remarks, fileName }) => {
    const s = byId(cur().students, studentId, 'Student');
    if (!reason || reason.trim().length < 10 || !fileName) fail('A reason and a supporting document are required.');
    if (db.promotions.some(p => p.studentId === s.id) || db.nonPromotions.some(p => p.studentId === s.id)) fail('A promotion decision is already recorded.');
    db.nonPromotions.unshift({ studentId, name: s.name, prn: s.prn, year: s.year, reason, remarks, fileName, at: new Date().toISOString(), by: db.profile.name });
    s.status = 'Not promoted';
    log('Non-promotion recorded', 'Student Promotion', s.id, `${s.name}: ${reason}`, s.year, s.year);
  },

  save_subject: v => {
    const y = cur(), old = v.id ? byId(y.subjects, v.id, 'Subject') : null;
    if (y.subjects.some(s => s.id !== v.id && same(s.code, v.code))) fail('That subject code already exists for this academic year.');
    if (!v.divisionIds.length || v.divisionIds.some(id => byId(y.divisions, id, 'Division').year !== v.year)) fail('Choose divisions that belong to the selected year of study.');
    if (v.batchIds.some(id => !v.divisionIds.includes(byId(y.batches, id, 'Batch').divisionId))) fail('Batches must belong to the selected divisions.');
    const used = old ? y.assignments.filter(a => a.subjectId === old.id) : [];
    if (used.some(a => !v.divisionIds.includes(a.divisionId) || (a.batchId && !v.batchIds.includes(a.batchId)) || (v.type === 'Lab') !== Boolean(a.batchId))) fail('Remove the teaching assignments for the divisions, batches or type you are changing first.');
    const row = { ...old, ...v, id: old?.id || uid('J'), academicYear: CURRENT };
    old ? Object.assign(old, row) : y.subjects.push(row);
    log(old ? 'Subject updated' : 'Subject created', 'Subjects', row.id, row.name, old ? used.length + ' assignment(s) kept' : '', row.code);
  },
  save_division: v => {
    const y = cur(), old = v.id ? byId(y.divisions, v.id, 'Division') : null;
    const year = old?.year || v.year;
    if (y.divisions.some(d => d.id !== v.id && d.year === year && same(d.name, v.name))) fail('This year of study already has a division with that name.');
    const before = old ? `${old.name}, ${old.status}` : '';
    const row = { ...old, ...v, year, id: old?.id || uid('D'), academicYear: CURRENT };
    old ? Object.assign(old, row) : y.divisions.push(row);
    log(old ? 'Division updated' : 'Division created', 'Divisions', row.id, `${year} ${row.name}`, before, `${row.name}, ${row.status}`);
  },
  save_batch: v => {
    const y = cur(), old = v.id ? byId(y.batches, v.id, 'Batch') : null;
    const divisionId = old?.divisionId || byId(y.divisions, v.divisionId, 'Division').id;
    if (y.batches.some(b => b.id !== v.id && b.divisionId === divisionId && same(b.name, v.name))) fail('This division already has a batch with that name.');
    const before = old?.name || '';
    const row = { id: old?.id || uid('B'), divisionId, name: v.name };
    old ? Object.assign(old, row) : y.batches.push(row);
    log(old ? 'Batch updated' : 'Batch created', 'Batches', row.id, row.name, before, row.name);
  },
  assign_batch_students: ({ batchId, studentIds }) => {
    const y = cur(), b = byId(y.batches, batchId, 'Batch');
    const list = studentIds.map(id => byId(y.students, id, 'Student'));
    if (list.some(s => s.divisionId !== b.divisionId)) fail('Students must belong to the batch’s division.');
    list.forEach(s => { s.batchId = batchId; });
    log('Students moved to batch', 'Batches', batchId, `${list.length} student(s) moved to ${b.name}`, '', list.map(s => s.prn).join(', '));
  },
  save_assignment: v => {
    const y = cur(), s = byId(y.subjects, v.subjectId, 'Subject'), f = byId(db.faculty, v.facultyId, 'Faculty member');
    const old = v.id ? byId(y.assignments, v.id, 'Assignment') : null;
    if (!s.divisionIds.includes(v.divisionId)) fail('This subject is not offered to that division.');
    const batchId = s.type === 'Lab' ? v.batchId : null;
    if (s.type === 'Lab' && (!s.batchIds.includes(batchId) || byId(y.batches, batchId, 'Batch').divisionId !== v.divisionId)) fail('Choose a batch of this division for a lab.');
    if (y.assignments.some(a => a.id !== v.id && a.subjectId === s.id && a.divisionId === v.divisionId && a.batchId === batchId && a.facultyId === f.id)) fail('This faculty member is already assigned to that class.');
    const before = old ? db.faculty.find(x => x.id === old.facultyId).name : '';
    const row = { id: old?.id || uid('A'), subjectId: s.id, divisionId: v.divisionId, batchId, facultyId: f.id, assignedOn: old?.assignedOn || new Date().toISOString().slice(0, 10) };
    old ? Object.assign(old, row) : y.assignments.push(row);
    log(old ? 'Assignment updated' : 'Assignment added', 'Teaching Assignments', row.id, s.name, before, f.name);
  },
  remove_assignment: ({ id }) => {
    const y = cur(), a = byId(y.assignments, id, 'Assignment');
    y.assignments.splice(y.assignments.indexOf(a), 1);
    log('Assignment removed', 'Teaching Assignments', id, y.subjects.find(s => s.id === a.subjectId).name, db.faculty.find(f => f.id === a.facultyId).name, '');
  },
  add_faculty: v => {
    if (db.faculty.some(f => same(f.regId, v.regId))) fail('That registration ID is already in use.');
    if (db.faculty.some(f => same(f.email, v.email))) fail('That email address is already in use.');
    if (!v.email.toLowerCase().endsWith(`@${db.profile.institutionDomain}`)) fail(`Use a college email ending in @${db.profile.institutionDomain}.`);
    const row = { name: v.name, regId: v.regId, email: v.email, designation: v.designation, joiningDate: v.joiningDate, phone: v.phone, id: uid('F'), status: 'Active' };
    db.faculty.push(row);
    log('Faculty added', 'Faculty', row.id, `Added ${row.name}`, '', row.regId);
  },
  update_faculty: ({ id, designation, phone, status }) => {
    const f = byId(db.faculty, id, 'Faculty member');
    const before = `${f.designation}, ${f.phone || 'no phone'}, ${f.status}`;
    Object.assign(f, { designation, phone, status });
    log('Faculty details changed', 'Faculty', id, f.name, before, `${designation}, ${phone || 'no phone'}, ${status}`);
  }
};

export async function call(name, args = {}) {
  await new Promise(r => setTimeout(r, 120));
  if (!handlers[name]) fail('Not permitted.'); // there is deliberately no attendance or role mutation
  const out = handlers[name](args);
  return out === undefined ? null : clone(out);
}
