// HR & Payroll: staff records (teachers + other staff), staff attendance, salary (payslips).
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm } from '../perms.js';
import { staffAttendanceSettings, saveStaffAttendanceSettings } from './myattendance.js';

const r = Router();
// Staff attendance needs "attendance"; payroll is principal-only; everything else needs "hr".
r.use('/attendance', requirePerm('attendance'));
r.use('/payroll', requirePerm(null));
r.use((req, res, next) => (req.path.startsWith('/attendance') || req.path.startsWith('/payroll') ? next() : requirePerm('hr')(req, res, next)));
// Salary data is sensitive: only the principal may see or change payroll.
const principalOnly = (req, res, next) => (req.user.role === 'principal' ? next() : res.status(403).json({ error: 'Only the principal can manage salaries.' }));

const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isMonth = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const money = (v) => { const n = Number(v ?? 0); return Number.isInteger(n) && n >= 0 && n <= 10_000_000 ? n : null; };
const PHONE_RE = /^\+\d{1,4} \d{7,12}$/;
const STATUSES = ['present', 'absent', 'late', 'leave'];

// ================= Staff records =================
function validate(b) {
  const d = {
    staff_no: str(b.staffNo, 30), type: b.type === 'teacher' ? 'teacher' : b.type === 'other' ? 'other' : '',
    name: str(b.name, 120), guardian_name: str(b.guardianName, 120) || null, gender: str(b.gender, 10),
    cnic: str(b.cnic, 20).replace(/\D/g, '') || null, dob: str(b.dob, 10) || null, phone: str(b.phone, 20),
    email: str(b.email, 160).toLowerCase() || null, address: str(b.address, 300) || null,
    designation: str(b.designation, 80), subjects: str(b.subjects, 200) || null, qualification: str(b.qualification, 120) || null,
    joining_date: str(b.joiningDate, 10), basic_salary: money(b.basicSalary), allowances: money(b.allowances),
    bank_account: str(b.bankAccount, 40) || null, status: b.status === 'left' ? 'left' : 'active',
  };
  const e = {};
  if (!d.type) e.type = 'Select staff type.';
  if (!d.name) e.name = 'Required.';
  if (!['male', 'female'].includes(d.gender)) e.gender = 'Select gender.';
  if (d.cnic && d.cnic.length !== 13) e.cnic = 'CNIC must be 13 digits.';
  if (d.dob && (!isDate(d.dob) || d.dob > localDate())) e.dob = 'Enter a valid date.';
  if (!PHONE_RE.test(d.phone)) e.phone = 'Enter a valid number.';
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) e.email = 'Enter a valid email.';
  if (!d.designation) e.designation = 'Required.';
  if (!isDate(d.joining_date)) e.joiningDate = 'Enter a valid date.';
  if (d.basic_salary === null) e.basicSalary = 'Enter a valid amount.';
  if (d.allowances === null) e.allowances = 'Enter a valid amount.';
  return { d, e };
}
const out = (s, showPay) => s && ({
  id: s.id, staffNo: s.staff_no, type: s.type, name: s.name, guardianName: s.guardian_name, gender: s.gender, cnic: s.cnic, dob: s.dob,
  phone: s.phone, email: s.email, address: s.address, designation: s.designation, subjects: s.subjects, qualification: s.qualification,
  joiningDate: s.joining_date, status: s.status,
  ...(showPay && { basicSalary: s.basic_salary, allowances: s.allowances, bankAccount: s.bank_account }),
});
const nextNo = (schoolId) => {
  const max = db.prepare("SELECT staff_no FROM staff WHERE school_id = ? AND staff_no LIKE 'EMP-%'").all(schoolId)
    .reduce((m, x) => Math.max(m, Number(x.staff_no.slice(4)) || 0), 0);
  return `EMP-${String(max + 1).padStart(4, '0')}`;
};
const getOwn = (req, id) => db.prepare('SELECT * FROM staff WHERE id = ? AND school_id = ?').get(Number(id), req.user.schoolId);
const isPrincipal = (req) => req.user.role === 'principal';

r.get('/', (req, res) => {
  const where = ['school_id = ?']; const args = [req.user.schoolId];
  if (['teacher', 'other'].includes(req.query.type)) { where.push('type = ?'); args.push(req.query.type); }
  const st = req.query.status ?? 'active';
  if (['active', 'left'].includes(st)) { where.push('status = ?'); args.push(st); }
  const q = str(req.query.q, 80).replace(/[%_]/g, '');
  if (q) { where.push('(name LIKE ? OR staff_no LIKE ? OR designation LIKE ? OR phone LIKE ? OR subjects LIKE ?)'); args.push(...Array(5).fill(`%${q}%`)); }
  const rows = db.prepare(`SELECT * FROM staff WHERE ${where.join(' AND ')} ORDER BY type DESC, name`).all(...args);
  res.json({ items: rows.map((s) => out(s, isPrincipal(req))), total: rows.length });
});

r.get('/stats', (req, res) => {
  const one = (sql) => db.prepare(sql).get(req.user.schoolId).n;
  res.json({
    teachers: one("SELECT COUNT(*) AS n FROM staff WHERE school_id = ? AND status = 'active' AND type = 'teacher'"),
    other: one("SELECT COUNT(*) AS n FROM staff WHERE school_id = ? AND status = 'active' AND type = 'other'"),
  });
});

r.get('/next-no', (req, res) => res.json({ staffNo: nextNo(req.user.schoolId) }));

// ================= Staff attendance =================  (before /:id routes)
r.get('/attendance', (req, res) => {
  const date = req.query.date;
  if (!isDate(date)) return res.status(400).json({ error: 'Select a date.' });
  const staff = db.prepare("SELECT * FROM staff WHERE school_id = ? AND status = 'active' ORDER BY type DESC, name").all(req.user.schoolId);
  const marks = new Map(db.prepare('SELECT staff_id, status, check_in, check_out, method FROM staff_attendance WHERE school_id = ? AND date = ?')
    .all(req.user.schoolId, date).map((m) => [m.staff_id, m]));
  res.json({ date, saved: staff.some((s) => marks.has(s.id)), settings: staffAttendanceSettings(req.user.schoolId),
    staff: staff.map((s) => { const m = marks.get(s.id); return { ...out(s, false), mark: m?.status ?? null, checkIn: m?.check_in ?? null, checkOut: m?.check_out ?? null, method: m?.method ?? null }; }) });
});

r.put('/attendance', (req, res) => {
  const date = req.body?.date;
  const records = Array.isArray(req.body?.records) ? req.body.records : [];
  if (!isDate(date)) return res.status(400).json({ error: 'Select a date.' });
  if (date > localDate()) return res.status(400).json({ error: 'Attendance cannot be marked for a future date.' });
  if (!records.length || records.length > 1000) return res.status(400).json({ error: 'Nothing to save.' });
  if (records.some((x) => !Number.isInteger(x?.staffId) || !STATUSES.includes(x?.status))) return res.status(400).json({ error: 'Invalid attendance data.' });
  const own = new Set(db.prepare("SELECT id FROM staff WHERE school_id = ? AND status = 'active'").all(req.user.schoolId).map((s) => s.id));
  if (records.some((x) => !own.has(x.staffId))) return res.status(400).json({ error: 'Unknown staff member in the list.' });
  tx(() => {
    const up = db.prepare(`INSERT INTO staff_attendance (school_id, staff_id, date, status, marked_by) VALUES (?,?,?,?,?)
      ON CONFLICT (school_id, staff_id, date) DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by, marked_at = datetime('now')`);
    for (const x of records) up.run(req.user.schoolId, x.staffId, date, x.status, req.user.uid);
  });
  res.json({ ok: true, saved: records.length });
});

// Self check-in settings (principal only to change).
r.put('/attendance/settings', (req, res) => {
  if (req.user.role !== 'principal') return res.status(403).json({ error: 'Only the principal can change these settings.' });
  const out2 = saveStaffAttendanceSettings(req.user.schoolId, req.body);
  if (out2.error) return res.status(400).json({ error: out2.error });
  res.json(out2.settings);
});

// Monthly register: every active staff member × every day of the month, with totals.
r.get('/attendance/register', (req, res) => {
  const month = isMonth(req.query.month) ? req.query.month : localDate().slice(0, 7);
  const staff = db.prepare("SELECT id, staff_no, name, designation, type FROM staff WHERE school_id = ? AND status = 'active' ORDER BY type DESC, name").all(req.user.schoolId);
  const marks = db.prepare('SELECT staff_id, date, status, check_in, check_out FROM staff_attendance WHERE school_id = ? AND substr(date,1,7) = ?').all(req.user.schoolId, month);
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const byStaff = new Map();
  for (const x of marks) {
    if (!byStaff.has(x.staff_id)) byStaff.set(x.staff_id, {});
    byStaff.get(x.staff_id)[Number(x.date.slice(8))] = { status: x.status, checkIn: x.check_in, checkOut: x.check_out };
  }
  res.json({ month, days, staff: staff.map((s) => {
    const d = byStaff.get(s.id) || {};
    const totals = { present: 0, absent: 0, late: 0, leave: 0 };
    Object.values(d).forEach((x) => { totals[x.status]++; });
    return { id: s.id, staffNo: s.staff_no, name: s.name, designation: s.designation, days: d, totals };
  }) });
});

// ================= Payroll (principal only) =================
const slipOut = (p) => {
  const gross = p.basic + p.allowances;
  return {
    id: p.id, staffId: p.staff_id, month: p.month, basic: p.basic, allowances: p.allowances, gross,
    absentDays: p.absent_days, absentDeduction: p.absent_deduction, deductions: p.deductions,
    net: gross - p.absent_deduction - p.deductions, note: p.note, status: p.status, paidOn: p.paid_on, method: p.method,
    ...(p.s_name !== undefined && { staff: { name: p.s_name, staffNo: p.s_no, designation: p.s_desig, type: p.s_type, bankAccount: p.s_bank, cnic: p.s_cnic } }),
  };
};
const SLIP_JOIN = `SELECT p.*, s.name AS s_name, s.staff_no AS s_no, s.designation AS s_desig, s.type AS s_type, s.bank_account AS s_bank, s.cnic AS s_cnic
                   FROM payslips p JOIN staff s ON s.id = p.staff_id`;

r.get('/payroll', principalOnly, (req, res) => {
  const month = req.query.month;
  if (!isMonth(month)) return res.status(400).json({ error: 'Select a month.' });
  const slips = db.prepare(`${SLIP_JOIN} WHERE p.school_id = ? AND p.month = ? ORDER BY s.type DESC, s.name`).all(req.user.schoolId, month).map(slipOut);
  const without = db.prepare(`SELECT COUNT(*) AS n FROM staff s WHERE s.school_id = ? AND s.status = 'active'
                              AND NOT EXISTS (SELECT 1 FROM payslips p WHERE p.staff_id = s.id AND p.month = ?)`).get(req.user.schoolId, month).n;
  const sum = (k) => slips.reduce((a, s) => a + s[k], 0);
  res.json({ month, slips, notGenerated: without, totals: { gross: sum('gross'), net: sum('net'), paid: slips.filter((s) => s.status === 'paid').reduce((a, s) => a + s.net, 0) } });
});

// Generate payslips for every active staff member who doesn't have one this month.
// body { month, deductAbsences: boolean } — absence deduction = basic ÷ days in month × absent days.
r.post('/payroll/generate', principalOnly, (req, res) => {
  const month = req.body?.month;
  if (!isMonth(month)) return res.status(400).json({ error: 'Select a month.' });
  const deduct = req.body?.deductAbsences === true;
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const created = tx(() => {
    const staff = db.prepare(`SELECT * FROM staff s WHERE s.school_id = ? AND s.status = 'active'
                              AND NOT EXISTS (SELECT 1 FROM payslips p WHERE p.staff_id = s.id AND p.month = ?)`).all(req.user.schoolId, month);
    const absences = db.prepare("SELECT COUNT(*) AS n FROM staff_attendance WHERE school_id = ? AND staff_id = ? AND status = 'absent' AND substr(date,1,7) = ?");
    const ins = db.prepare(`INSERT INTO payslips (school_id, staff_id, month, basic, allowances, absent_days, absent_deduction) VALUES (?,?,?,?,?,?,?)`);
    for (const s of staff) {
      const absent = absences.get(req.user.schoolId, s.id, month).n;
      const ded = deduct ? Math.min(Math.round((s.basic_salary / daysInMonth) * absent), s.basic_salary + s.allowances) : 0;
      ins.run(req.user.schoolId, s.id, month, s.basic_salary, s.allowances, absent, ded);
    }
    return staff.length;
  });
  res.json({ ok: true, created });
});

// Edit an unpaid payslip: { allowances, deductions, absentDeduction, note }
r.put('/payroll/:id', principalOnly, (req, res) => {
  const p = db.prepare('SELECT * FROM payslips WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!p) return res.status(404).json({ error: 'Payslip not found.' });
  if (p.status === 'paid') return res.status(409).json({ error: 'This salary is already paid and cannot be changed.' });
  const allowances = money(req.body?.allowances ?? p.allowances);
  const deductions = money(req.body?.deductions ?? p.deductions);
  const absentDeduction = money(req.body?.absentDeduction ?? p.absent_deduction);
  if ([allowances, deductions, absentDeduction].includes(null)) return res.status(400).json({ error: 'Enter valid amounts.' });
  if (deductions + absentDeduction > p.basic + allowances) return res.status(400).json({ error: 'Deductions cannot be more than the gross salary.' });
  db.prepare('UPDATE payslips SET allowances = ?, deductions = ?, absent_deduction = ?, note = ? WHERE id = ?')
    .run(allowances, deductions, absentDeduction, str(req.body?.note, 200) || null, p.id);
  res.json(slipOut(db.prepare(`${SLIP_JOIN} WHERE p.id = ?`).get(p.id)));
});

// Mark paid: { paidOn, method }
r.post('/payroll/:id/pay', principalOnly, (req, res) => {
  const p = db.prepare('SELECT * FROM payslips WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!p) return res.status(404).json({ error: 'Payslip not found.' });
  if (p.status === 'paid') return res.status(409).json({ error: 'Already paid.' });
  const paidOn = str(req.body?.paidOn, 10);
  const method = ['cash', 'bank', 'online'].includes(req.body?.method) ? req.body.method : null;
  if (!isDate(paidOn) || paidOn > localDate()) return res.status(400).json({ error: 'Enter a valid payment date (not in the future).' });
  if (!method) return res.status(400).json({ error: 'Select a payment method.' });
  db.prepare("UPDATE payslips SET status = 'paid', paid_on = ?, method = ? WHERE id = ?").run(paidOn, method, p.id);
  res.json(slipOut(db.prepare(`${SLIP_JOIN} WHERE p.id = ?`).get(p.id)));
});

// Remove an unpaid payslip (e.g. generated by mistake), so it can be regenerated.
r.delete('/payroll/:id', principalOnly, (req, res) => {
  const p = db.prepare('SELECT * FROM payslips WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!p) return res.status(404).json({ error: 'Payslip not found.' });
  if (p.status === 'paid') return res.status(409).json({ error: 'A paid salary cannot be removed.' });
  db.prepare('DELETE FROM payslips WHERE id = ?').run(p.id);
  res.json({ ok: true });
});

// ================= Single staff member =================
r.get('/:id', (req, res) => {
  const s = getOwn(req, req.params.id);
  if (!s) return res.status(404).json({ error: 'Staff member not found.' });
  const month = localDate().slice(0, 7);
  const att = {};
  for (const x of db.prepare('SELECT status, COUNT(*) AS n FROM staff_attendance WHERE staff_id = ? AND school_id = ? AND substr(date,1,7) = ? GROUP BY status').all(s.id, req.user.schoolId, month)) att[x.status] = x.n;
  const slips = isPrincipal(req)
    ? db.prepare('SELECT * FROM payslips WHERE staff_id = ? AND school_id = ? ORDER BY month DESC LIMIT 12').all(s.id, req.user.schoolId).map(slipOut)
    : undefined;
  res.json({ ...out(s, isPrincipal(req)), attendanceThisMonth: att, payslips: slips });
});

r.post('/', (req, res) => {
  const { d, e } = validate(req.body || {});
  if (Object.keys(e).length) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: e });
  // Only the principal sets pay; staff users adding a record leave it at 0.
  if (!isPrincipal(req)) { d.basic_salary = 0; d.allowances = 0; d.bank_account = null; }
  const result = tx(() => {
    const no = d.staff_no || nextNo(req.user.schoolId);
    if (db.prepare('SELECT 1 FROM staff WHERE school_id = ? AND staff_no = ?').get(req.user.schoolId, no)) return { taken: true };
    const info = db.prepare(`INSERT INTO staff (school_id, staff_no, type, name, guardian_name, gender, cnic, dob, phone, email, address, designation,
        subjects, qualification, joining_date, basic_salary, allowances, bank_account, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(req.user.schoolId, no, d.type, d.name, d.guardian_name, d.gender, d.cnic, d.dob, d.phone, d.email, d.address, d.designation,
        d.subjects, d.qualification, d.joining_date, d.basic_salary, d.allowances, d.bank_account, d.status);
    return { id: Number(info.lastInsertRowid) };
  });
  if (result.taken) return res.status(409).json({ error: 'Please fix the highlighted fields.', fields: { staffNo: 'This staff number is already used.' } });
  res.status(201).json(out(getOwn(req, result.id), isPrincipal(req)));
});

r.put('/:id', (req, res) => {
  const cur = getOwn(req, req.params.id);
  if (!cur) return res.status(404).json({ error: 'Staff member not found.' });
  const { d, e } = validate({ ...req.body, staffNo: req.body?.staffNo || cur.staff_no });
  if (Object.keys(e).length) return res.status(400).json({ error: 'Please fix the highlighted fields.', fields: e });
  if (!isPrincipal(req)) { d.basic_salary = cur.basic_salary; d.allowances = cur.allowances; d.bank_account = cur.bank_account; }
  if (d.staff_no !== cur.staff_no && db.prepare('SELECT 1 FROM staff WHERE school_id = ? AND staff_no = ? AND id <> ?').get(req.user.schoolId, d.staff_no, cur.id)) {
    return res.status(409).json({ error: 'Please fix the highlighted fields.', fields: { staffNo: 'This staff number is already used.' } });
  }
  db.prepare(`UPDATE staff SET staff_no=?, type=?, name=?, guardian_name=?, gender=?, cnic=?, dob=?, phone=?, email=?, address=?, designation=?,
      subjects=?, qualification=?, joining_date=?, basic_salary=?, allowances=?, bank_account=?, status=?, updated_at=datetime('now') WHERE id=? AND school_id=?`)
    .run(d.staff_no, d.type, d.name, d.guardian_name, d.gender, d.cnic, d.dob, d.phone, d.email, d.address, d.designation, d.subjects,
      d.qualification, d.joining_date, d.basic_salary, d.allowances, d.bank_account, d.status, cur.id, req.user.schoolId);
  res.json(out(getOwn(req, cur.id), isPrincipal(req)));
});

export default r;
