// Finance module: Fee Structure, Fee Generation, Collect Fee, fee lists, Ledger, Fee Dashboard.
// Money is whole rupees (integers). Every query is scoped to req.user.schoolId.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm } from '../perms.js';
import { CLASSES, SECTIONS } from './students.js';

const r = Router();
r.use(requirePerm('fees'));

const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isMonth = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const money = (v) => (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 10_000_000 ? Number(v) : null);
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const balanceSql = '(c.gross - c.discount - c.paid)';
const challanOut = (c) => c && ({
  id: c.id, challanNo: c.challan_no, studentId: c.student_id, month: c.month, className: c.class_name, section: c.section,
  items: JSON.parse(c.items), gross: c.gross, discount: c.discount, paid: c.paid, balance: c.gross - c.discount - c.paid,
  issueDate: c.issue_date, dueDate: c.due_date,
  status: c.gross - c.discount - c.paid === 0 ? 'paid' : c.paid > 0 ? 'partial' : 'unpaid',
  overdue: c.gross - c.discount - c.paid > 0 && c.due_date < localDate(),
  ...(c.s_name !== undefined && {
    student: { name: c.s_name, fatherName: c.s_father, admissionNo: c.s_adm, rollNo: c.s_roll, guardianPhone: c.s_phone },
  }),
});
const JOIN = `SELECT c.*, s.name AS s_name, s.father_name AS s_father, s.admission_no AS s_adm, s.roll_no AS s_roll, s.guardian_phone AS s_phone
              FROM challans c JOIN students s ON s.id = c.student_id`;

// ================= Fee Structure =================
r.get('/structure', (req, res) => {
  const rows = db.prepare('SELECT class_name AS className, head, amount FROM fee_structure WHERE school_id = ? ORDER BY id').all(req.user.schoolId);
  res.json(rows);
});

// Replace the heads of one class: body { className, items: [{head, amount}] }
r.put('/structure', (req, res) => {
  const className = str(req.body?.className, 30);
  if (!CLASSES.includes(className)) return res.status(400).json({ error: 'Select a class.' });
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length > 20) return res.status(400).json({ error: 'Too many fee heads (max 20).' });
  const clean = [];
  const seen = new Set();
  for (const it of items) {
    const head = str(it?.head, 60);
    const amount = money(it?.amount);
    if (!head) return res.status(400).json({ error: 'Every fee head needs a name.' });
    if (amount === null) return res.status(400).json({ error: `Invalid amount for "${head}".` });
    if (seen.has(head.toLowerCase())) return res.status(400).json({ error: `"${head}" is listed twice.` });
    seen.add(head.toLowerCase());
    clean.push({ head, amount });
  }
  tx(() => {
    db.prepare('DELETE FROM fee_structure WHERE school_id = ? AND class_name = ?').run(req.user.schoolId, className);
    const ins = db.prepare('INSERT INTO fee_structure (school_id, class_name, head, amount) VALUES (?,?,?,?)');
    for (const it of clean) ins.run(req.user.schoolId, className, it.head, it.amount);
  });
  res.json({ ok: true, className, items: clean });
});

// ================= Fee Generation =================
function buildGeneration(schoolId, { month, classes }) {
  const structure = db.prepare('SELECT class_name, head, amount FROM fee_structure WHERE school_id = ? ORDER BY id').all(schoolId);
  const byClass = new Map();
  for (const s of structure) {
    if (!byClass.has(s.class_name)) byClass.set(s.class_name, []);
    byClass.get(s.class_name).push({ head: s.head, amount: s.amount });
  }
  const students = db.prepare("SELECT id, class_name, section FROM students WHERE school_id = ? AND status = 'active'").all(schoolId)
    .filter((s) => !classes.length || classes.includes(s.class_name));
  const existing = new Set(db.prepare('SELECT student_id FROM challans WHERE school_id = ? AND month = ?').all(schoolId, month).map((x) => x.student_id));

  const plan = [];
  let skippedExisting = 0;
  const noStructure = new Set();
  for (const s of students) {
    if (existing.has(s.id)) { skippedExisting++; continue; }
    const items = byClass.get(s.class_name);
    if (!items?.length) { noStructure.add(s.class_name); continue; }
    plan.push({ student: s, items, gross: items.reduce((a, b) => a + b.amount, 0) });
  }
  return { plan, skippedExisting, noStructure: [...noStructure] };
}

function readGenBody(body) {
  const month = str(body?.month, 7);
  const dueDate = str(body?.dueDate, 10);
  const classes = Array.isArray(body?.classes) ? body.classes.filter((c) => CLASSES.includes(c)) : [];
  const e = [];
  if (!isMonth(month)) e.push('Select a month.');
  if (!isDate(dueDate)) e.push('Select a due date.');
  return { month, dueDate, classes, error: e[0] };
}

r.post('/generate/preview', (req, res) => {
  const b = readGenBody(req.body);
  if (b.error && !(b.error === 'Select a due date.' && isMonth(b.month))) return res.status(400).json({ error: b.error });
  const g = buildGeneration(req.user.schoolId, b);
  res.json({ count: g.plan.length, total: g.plan.reduce((a, p) => a + p.gross, 0), skippedExisting: g.skippedExisting, noStructure: g.noStructure });
});

r.post('/generate', (req, res) => {
  const b = readGenBody(req.body);
  if (b.error) return res.status(400).json({ error: b.error });
  const result = tx(() => {
    const g = buildGeneration(req.user.schoolId, b);
    let no = db.prepare('SELECT COALESCE(MAX(challan_no), 0) AS n FROM challans WHERE school_id = ?').get(req.user.schoolId).n;
    const ins = db.prepare(`INSERT INTO challans (school_id, challan_no, student_id, month, class_name, section, items, gross, issue_date, due_date)
                            VALUES (?,?,?,?,?,?,?,?,?,?)`);
    const issue = localDate();
    for (const p of g.plan) {
      ins.run(req.user.schoolId, ++no, p.student.id, b.month, p.student.class_name, p.student.section, JSON.stringify(p.items), p.gross, issue, b.dueDate);
    }
    return { created: g.plan.length, total: g.plan.reduce((a, p) => a + p.gross, 0), skippedExisting: g.skippedExisting, noStructure: g.noStructure };
  });
  res.json(result);
});

// ================= Challan lists =================
// status: unpaid|partial|paid|outstanding (balance>0)|due (balance>0 and past due date)
r.get('/challans', (req, res) => {
  const where = ['c.school_id = ?'];
  const args = [req.user.schoolId];
  if (isMonth(req.query.month)) { where.push('c.month = ?'); args.push(req.query.month); }
  if (CLASSES.includes(req.query.className)) { where.push('c.class_name = ?'); args.push(req.query.className); }
  if (SECTIONS.includes(req.query.section)) { where.push('c.section = ?'); args.push(req.query.section); }
  if (Number.isInteger(Number(req.query.studentId)) && req.query.studentId) { where.push('c.student_id = ?'); args.push(Number(req.query.studentId)); }
  const st = req.query.status;
  if (st === 'paid') where.push(`${balanceSql} = 0`);
  if (st === 'unpaid') where.push(`c.paid = 0 AND ${balanceSql} > 0`);
  if (st === 'partial') where.push(`c.paid > 0 AND ${balanceSql} > 0`);
  if (st === 'outstanding') where.push(`${balanceSql} > 0`);
  if (st === 'due') { where.push(`${balanceSql} > 0 AND c.due_date < ?`); args.push(localDate()); }
  const q = str(req.query.q, 80).replace(/[%_]/g, '');
  if (q) {
    where.push('(s.name LIKE ? OR s.father_name LIKE ? OR s.admission_no LIKE ? OR CAST(c.challan_no AS TEXT) = ?)');
    args.push(`%${q}%`, `%${q}%`, `%${q}%`, q);
  }
  const w = where.join(' AND ');
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 2000);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const totals = db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(c.gross - c.discount),0) AS net, COALESCE(SUM(c.paid),0) AS paid,
                             COALESCE(SUM(${balanceSql}),0) AS balance FROM challans c JOIN students s ON s.id = c.student_id WHERE ${w}`).get(...args);
  const rows = db.prepare(`${JOIN} WHERE ${w} ORDER BY c.month DESC, c.class_name, s.name LIMIT ? OFFSET ?`).all(...args, limit, (page - 1) * limit);
  res.json({ items: rows.map(challanOut), total: totals.n, sums: { net: totals.net, paid: totals.paid, balance: totals.balance }, page, limit });
});

r.get('/challans/:id', (req, res) => {
  const c = db.prepare(`${JOIN} WHERE c.id = ? AND c.school_id = ?`).get(Number(req.params.id), req.user.schoolId);
  if (!c) return res.status(404).json({ error: 'Challan not found.' });
  const pays = db.prepare('SELECT * FROM payments WHERE challan_id = ? AND school_id = ? ORDER BY id').all(c.id, req.user.schoolId);
  res.json({ ...challanOut(c), payments: pays.map(payOut) });
});

// Principal: cancel a challan that has no payments (e.g. generated by mistake).
r.delete('/challans/:id', (req, res) => {
  if (req.user.role !== 'principal') return res.status(403).json({ error: 'Only the principal can cancel challans.' });
  const c = db.prepare('SELECT * FROM challans WHERE id = ? AND school_id = ?').get(Number(req.params.id), req.user.schoolId);
  if (!c) return res.status(404).json({ error: 'Challan not found.' });
  if (c.paid > 0) return res.status(409).json({ error: 'This challan has payments and cannot be cancelled.' });
  db.prepare('DELETE FROM challans WHERE id = ?').run(c.id);
  res.json({ ok: true });
});

// ================= Collect Fee =================
const payOut = (p) => ({ id: p.id, receiptNo: p.receipt_no, challanId: p.challan_id, studentId: p.student_id, amount: p.amount, method: p.method, paidOn: p.paid_on, note: p.note });

// body { challanId, amount, discount?, method, paidOn, note? }
r.post('/payments', (req, res) => {
  const challanId = Number(req.body?.challanId);
  const amount = money(req.body?.amount);
  const discount = money(req.body?.discount ?? 0);
  const method = ['cash', 'bank', 'online'].includes(req.body?.method) ? req.body.method : null;
  const paidOn = str(req.body?.paidOn, 10);
  const note = str(req.body?.note, 200) || null;
  if (!Number.isInteger(challanId)) return res.status(400).json({ error: 'Select a challan.' });
  if (amount === null || discount === null) return res.status(400).json({ error: 'Enter a valid amount.' });
  if (amount === 0 && discount === 0) return res.status(400).json({ error: 'Enter an amount or a discount.' });
  if (!method) return res.status(400).json({ error: 'Select a payment method.' });
  if (!isDate(paidOn) || paidOn > localDate()) return res.status(400).json({ error: 'Enter a valid payment date (not in the future).' });

  const result = tx(() => {
    const c = db.prepare('SELECT * FROM challans WHERE id = ? AND school_id = ?').get(challanId, req.user.schoolId);
    if (!c) return { status: 404, error: 'Challan not found.' };
    const balance = c.gross - c.discount - c.paid;
    if (discount + amount > balance) return { status: 400, error: `Amount plus discount is more than the balance (Rs. ${balance}).` };
    if (discount) db.prepare('UPDATE challans SET discount = discount + ? WHERE id = ?').run(discount, c.id);
    let payment = null;
    if (amount > 0) {
      const no = db.prepare('SELECT COALESCE(MAX(receipt_no), 0) + 1 AS n FROM payments WHERE school_id = ?').get(req.user.schoolId).n;
      const info = db.prepare(`INSERT INTO payments (school_id, receipt_no, challan_id, student_id, amount, method, paid_on, note, received_by)
                               VALUES (?,?,?,?,?,?,?,?,?)`).run(req.user.schoolId, no, c.id, c.student_id, amount, method, paidOn, note, req.user.uid);
      db.prepare('UPDATE challans SET paid = paid + ? WHERE id = ?').run(amount, c.id);
      payment = payOut(db.prepare('SELECT * FROM payments WHERE id = ?').get(Number(info.lastInsertRowid)));
    }
    return { payment, challan: challanOut(db.prepare(`${JOIN} WHERE c.id = ?`).get(c.id)) };
  });
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.status(201).json(result);
});

r.get('/payments', (req, res) => {
  const where = ['p.school_id = ?'];
  const args = [req.user.schoolId];
  if (isDate(req.query.from)) { where.push('p.paid_on >= ?'); args.push(req.query.from); }
  if (isDate(req.query.to)) { where.push('p.paid_on <= ?'); args.push(req.query.to); }
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 500);
  const rows = db.prepare(`SELECT p.*, s.name AS s_name, s.class_name AS s_class, c.month AS c_month FROM payments p
                           JOIN students s ON s.id = p.student_id JOIN challans c ON c.id = p.challan_id
                           WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT ?`).all(...args, limit);
  res.json(rows.map((p) => ({ ...payOut(p), studentName: p.s_name, className: p.s_class, month: p.c_month })));
});

// ================= Ledger =================
r.get('/ledger/:studentId', (req, res) => {
  const sid = Number(req.params.studentId);
  const s = db.prepare('SELECT id, name, father_name, admission_no, class_name, section FROM students WHERE id = ? AND school_id = ?').get(sid, req.user.schoolId);
  if (!s) return res.status(404).json({ error: 'Student not found.' });
  const ch = db.prepare('SELECT * FROM challans WHERE student_id = ? AND school_id = ?').all(sid, req.user.schoolId);
  const pays = db.prepare('SELECT * FROM payments WHERE student_id = ? AND school_id = ?').all(sid, req.user.schoolId);
  const entries = [
    ...ch.map((c) => ({ date: c.issue_date, sort: `${c.issue_date}|0|${c.id}`, type: 'challan', ref: `Challan #${c.challan_no}`, description: `Fee for ${c.month}`, debit: c.gross, credit: 0 })),
    ...ch.filter((c) => c.discount > 0).map((c) => ({ date: c.issue_date, sort: `${c.issue_date}|1|${c.id}`, type: 'discount', ref: `Challan #${c.challan_no}`, description: `Discount (${c.month})`, debit: 0, credit: c.discount })),
    ...pays.map((p) => ({ date: p.paid_on, sort: `${p.paid_on}|2|${p.id}`, type: 'payment', ref: `Receipt #${p.receipt_no}`, description: `Payment (${p.method})`, debit: 0, credit: p.amount })),
  ].sort((a, b) => a.sort.localeCompare(b.sort));
  let bal = 0;
  for (const e of entries) { bal += e.debit - e.credit; e.balance = bal; delete e.sort; }
  res.json({
    student: { id: s.id, name: s.name, fatherName: s.father_name, admissionNo: s.admission_no, className: s.class_name, section: s.section },
    entries,
    totals: { billed: ch.reduce((a, c) => a + c.gross, 0), discount: ch.reduce((a, c) => a + c.discount, 0), paid: pays.reduce((a, p) => a + p.amount, 0), balance: bal },
  });
});

// ================= Fee Dashboard =================
r.get('/summary', (req, res) => {
  const s = req.user.schoolId;
  const month = isMonth(req.query.month) ? req.query.month : localDate().slice(0, 7);
  const today = localDate();
  const m = db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(gross - discount),0) AS net, COALESCE(SUM(paid),0) AS paid,
                        COALESCE(SUM(gross - discount - paid),0) AS balance,
                        SUM(CASE WHEN gross - discount - paid = 0 THEN 1 ELSE 0 END) AS paidCount,
                        SUM(CASE WHEN paid > 0 AND gross - discount - paid > 0 THEN 1 ELSE 0 END) AS partialCount,
                        SUM(CASE WHEN paid = 0 AND gross - discount - paid > 0 THEN 1 ELSE 0 END) AS unpaidCount
                        FROM challans WHERE school_id = ? AND month = ?`).get(s, month);
  const collectedThisMonth = db.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM payments WHERE school_id = ? AND substr(paid_on,1,7) = ?").get(s, month).n;
  const collectedToday = db.prepare('SELECT COALESCE(SUM(amount),0) AS n FROM payments WHERE school_id = ? AND paid_on = ?').get(s, today).n;
  const overdue = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(gross - discount - paid),0) AS amt FROM challans WHERE school_id = ? AND gross - discount - paid > 0 AND due_date < ?').get(s, today);
  const byClass = db.prepare(`SELECT class_name AS className, SUM(gross - discount) AS net, SUM(paid) AS paid FROM challans
                              WHERE school_id = ? AND month = ? GROUP BY class_name`).all(s, month);
  const order = (c) => CLASSES.indexOf(c.className);
  res.json({
    month,
    billed: { count: m.n, net: m.net, paid: m.paid, balance: m.balance, paidCount: m.paidCount || 0, partialCount: m.partialCount || 0, unpaidCount: m.unpaidCount || 0 },
    collectedThisMonth, collectedToday,
    overdue: { count: overdue.n, amount: overdue.amt },
    byClass: byClass.sort((a, b) => order(a) - order(b)),
  });
});

export default r;
