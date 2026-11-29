// Expenses: Daily Log, Recurring (monthly templates) and a summary for the dashboard.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requirePerm, currentUser, can } from '../perms.js';

const r = Router();

export const CATEGORIES = {
  utilities: 'Utilities (electricity, gas, water)', rent: 'Rent', maintenance: 'Repairs & maintenance', stationery: 'Stationery & printing',
  transport: 'Transport & fuel', internet: 'Internet & phone', cleaning: 'Cleaning & supplies', events: 'Events & functions',
  furniture: 'Furniture & equipment', food: 'Tea & refreshments', other: 'Other',
};
const pad = (n) => String(n).padStart(2, '0');
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isMonth = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sid = (req) => req.user.schoolId;
const METHODS = ['cash', 'bank', 'online'];

// The dashboard summary is readable by anyone with "expenses" or "fees" (the finance dashboard uses it);
// everything else needs "expenses".
r.use((req, res, next) => {
  if (req.method === 'GET' && req.path === '/summary') {
    const u = currentUser(req);
    if (!u) return res.status(401).json({ error: 'Not signed in.' });
    if (!can(u, 'expenses') && !can(u, 'fees')) return res.status(403).json({ error: "You don't have access to this section." });
    req.user = u;
    return next();
  }
  return requirePerm('expenses')(req, res, next);
});

r.get('/categories', (req, res) => res.json(Object.entries(CATEGORIES).map(([key, label]) => ({ key, label }))));

// ================= Daily Log =================
const out = (e) => ({ id: e.id, date: e.date, category: e.category, description: e.description, amount: e.amount, method: e.method,
  paidTo: e.paid_to, reference: e.reference, recurringId: e.recurring_id, by: e.by_name, createdBy: e.created_by });
const SELECT = 'SELECT e.*, u.name AS by_name FROM expenses e LEFT JOIN users u ON u.id = e.created_by';

r.get('/', (req, res) => {
  const where = ['e.school_id = ?']; const args = [sid(req)];
  const from = isDate(req.query.from) ? req.query.from : `${localDate().slice(0, 7)}-01`;
  const to = isDate(req.query.to) ? req.query.to : localDate();
  where.push('e.date BETWEEN ? AND ?'); args.push(from, to);
  if (CATEGORIES[req.query.category]) { where.push('e.category = ?'); args.push(req.query.category); }
  const q = str(req.query.q, 80).replace(/[%_]/g, '');
  if (q) { where.push('(e.description LIKE ? OR e.paid_to LIKE ? OR e.reference LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const rows = db.prepare(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY e.date DESC, e.id DESC LIMIT 1000`).all(...args);
  const byCategory = {};
  for (const e of rows) byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
  res.json({ from, to, total: rows.reduce((a, e) => a + e.amount, 0), byCategory, items: rows.map((e) => ({ ...out(e), canEdit: req.user.role === 'principal' || e.created_by === req.user.uid })) });
});

function readExpense(b) {
  const d = { date: str(b?.date, 10) || localDate(), category: str(b?.category, 20), description: str(b?.description, 200), amount: Number(b?.amount),
    method: METHODS.includes(b?.method) ? b.method : null, paidTo: str(b?.paidTo, 120) || null, reference: str(b?.reference, 60) || null };
  if (!isDate(d.date)) return { error: 'Enter a valid date.' };
  if (d.date > localDate()) return { error: 'An expense cannot be in the future.' };
  if (!CATEGORIES[d.category]) return { error: 'Choose a category.' };
  if (!d.description) return { error: 'Describe the expense.' };
  if (!(Number.isInteger(d.amount) && d.amount > 0 && d.amount <= 10_000_000)) return { error: 'Enter the amount in whole rupees.' };
  if (!d.method) return { error: 'Choose how it was paid.' };
  return { d };
}

r.post('/', (req, res) => {
  const { d, error } = readExpense(req.body);
  if (error) return res.status(400).json({ error });
  const info = db.prepare('INSERT INTO expenses (school_id, date, category, description, amount, method, paid_to, reference, created_by) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(sid(req), d.date, d.category, d.description, d.amount, d.method, d.paidTo, d.reference, req.user.uid);
  res.status(201).json(out(db.prepare(`${SELECT} WHERE e.id = ?`).get(Number(info.lastInsertRowid))));
});

const own = (req) => db.prepare(`${SELECT} WHERE e.id = ? AND e.school_id = ?`).get(Number(req.params.id), sid(req));
const mayEdit = (req, e) => req.user.role === 'principal' || e.created_by === req.user.uid;

r.put('/:id', (req, res) => {
  const e = own(req);
  if (!e) return res.status(404).json({ error: 'Expense not found.' });
  if (!mayEdit(req, e)) return res.status(403).json({ error: 'Only the person who recorded it (or the principal) can change it.' });
  const { d, error } = readExpense(req.body);
  if (error) return res.status(400).json({ error });
  db.prepare('UPDATE expenses SET date=?, category=?, description=?, amount=?, method=?, paid_to=?, reference=? WHERE id=?')
    .run(d.date, d.category, d.description, d.amount, d.method, d.paidTo, d.reference, e.id);
  res.json(out(own(req)));
});

r.delete('/:id', (req, res) => {
  const e = own(req);
  if (!e) return res.status(404).json({ error: 'Expense not found.' });
  if (!mayEdit(req, e)) return res.status(403).json({ error: 'Only the person who recorded it (or the principal) can delete it.' });
  db.prepare('DELETE FROM expenses WHERE id = ?').run(e.id);
  res.json({ ok: true });
});

// ================= Recurring =================
const recOut = (x, month) => ({ id: x.id, category: x.category, description: x.description, amount: x.amount, dayOfMonth: x.day_of_month, paidTo: x.paid_to,
  method: x.method, active: !!x.active, recordedThisMonth: !!x.recorded, recordedExpenseId: x.recorded_id ?? null, month });

function recurringList(req, month) {
  return db.prepare(`SELECT r.*, e.id AS recorded_id, CASE WHEN e.id IS NULL THEN 0 ELSE 1 END AS recorded FROM recurring_expenses r
                     LEFT JOIN expenses e ON e.recurring_id = r.id AND e.month_key = ? WHERE r.school_id = ? ORDER BY r.active DESC, r.day_of_month, r.description`)
    .all(month, sid(req)).map((x) => recOut(x, month));
}

r.get('/recurring', (req, res) => {
  const month = isMonth(req.query.month) ? req.query.month : localDate().slice(0, 7);
  res.json(recurringList(req, month));
});

function readRecurring(b) {
  const d = { category: str(b?.category, 20), description: str(b?.description, 200), amount: Number(b?.amount), dayOfMonth: Number(b?.dayOfMonth),
    paidTo: str(b?.paidTo, 120) || null, method: METHODS.includes(b?.method) ? b.method : 'cash', active: b?.active !== false };
  if (!CATEGORIES[d.category]) return { error: 'Choose a category.' };
  if (!d.description) return { error: 'Describe the expense.' };
  if (!(Number.isInteger(d.amount) && d.amount > 0 && d.amount <= 10_000_000)) return { error: 'Enter the amount in whole rupees.' };
  if (!(Number.isInteger(d.dayOfMonth) && d.dayOfMonth >= 1 && d.dayOfMonth <= 28)) return { error: 'Day of month must be 1–28.' };
  return { d };
}

r.post('/recurring', (req, res) => {
  const { d, error } = readRecurring(req.body);
  if (error) return res.status(400).json({ error });
  db.prepare('INSERT INTO recurring_expenses (school_id, category, description, amount, day_of_month, paid_to, method, active) VALUES (?,?,?,?,?,?,?,?)')
    .run(sid(req), d.category, d.description, d.amount, d.dayOfMonth, d.paidTo, d.method, d.active ? 1 : 0);
  res.status(201).json(recurringList(req, localDate().slice(0, 7)));
});

r.put('/recurring/:id', (req, res) => {
  const x = db.prepare('SELECT * FROM recurring_expenses WHERE id = ? AND school_id = ?').get(Number(req.params.id), sid(req));
  if (!x) return res.status(404).json({ error: 'Not found.' });
  const { d, error } = readRecurring(req.body);
  if (error) return res.status(400).json({ error });
  db.prepare('UPDATE recurring_expenses SET category=?, description=?, amount=?, day_of_month=?, paid_to=?, method=?, active=? WHERE id=?')
    .run(d.category, d.description, d.amount, d.dayOfMonth, d.paidTo, d.method, d.active ? 1 : 0, x.id);
  res.json({ ok: true });
});

r.delete('/recurring/:id', (req, res) => {
  const x = db.prepare('SELECT * FROM recurring_expenses WHERE id = ? AND school_id = ?').get(Number(req.params.id), sid(req));
  if (!x) return res.status(404).json({ error: 'Not found.' });
  db.prepare('DELETE FROM recurring_expenses WHERE id = ?').run(x.id); // expenses already recorded are kept
  res.json({ ok: true });
});

// Record recurring expenses for a month: { month, ids?: [] } (default: all active not yet recorded).
// The date is the template's day in that month (or today if that day is still in the future).
r.post('/recurring/record', (req, res) => {
  const month = isMonth(req.body?.month) ? req.body.month : localDate().slice(0, 7);
  if (month > localDate().slice(0, 7)) return res.status(400).json({ error: "You can't record expenses for a future month." });
  const only = Array.isArray(req.body?.ids) ? new Set(req.body.ids.map(Number)) : null;
  const created = tx(() => {
    let n = 0;
    const list = db.prepare('SELECT * FROM recurring_expenses WHERE school_id = ? AND active = 1').all(sid(req)).filter((x) => !only || only.has(x.id));
    const ins = db.prepare(`INSERT OR IGNORE INTO expenses (school_id, date, category, description, amount, method, paid_to, recurring_id, month_key, created_by)
                            VALUES (?,?,?,?,?,?,?,?,?,?)`);
    for (const x of list) {
      let date = `${month}-${pad(x.day_of_month)}`;
      if (date > localDate()) date = localDate();
      n += Number(ins.run(sid(req), date, x.category, x.description, x.amount, x.method, x.paid_to, x.id, month, req.user.uid).changes);
    }
    return n;
  });
  res.json({ ok: true, created, items: recurringList(req, month) });
});

// ================= Summary (dashboard) =================
r.get('/summary', (req, res) => {
  const month = isMonth(req.query.month) ? req.query.month : localDate().slice(0, 7);
  const s = sid(req);
  const monthTotal = db.prepare('SELECT COALESCE(SUM(amount),0) AS n FROM expenses WHERE school_id = ? AND substr(date,1,7) = ?').get(s, month).n;
  const today = db.prepare('SELECT COALESCE(SUM(amount),0) AS n FROM expenses WHERE school_id = ? AND date = ?').get(s, localDate()).n;
  // Salaries paid this month (from Salary Management) count as an expense too.
  const salaries = db.prepare(`SELECT COALESCE(SUM(basic + allowances - absent_deduction - deductions),0) AS n FROM payslips
                               WHERE school_id = ? AND status = 'paid' AND substr(paid_on,1,7) = ?`).get(s, month).n;
  const salariesToday = db.prepare(`SELECT COALESCE(SUM(basic + allowances - absent_deduction - deductions),0) AS n FROM payslips
                                    WHERE school_id = ? AND status = 'paid' AND paid_on = ?`).get(s, localDate()).n;
  const byCategory = db.prepare('SELECT category, SUM(amount) AS amount FROM expenses WHERE school_id = ? AND substr(date,1,7) = ? GROUP BY category ORDER BY amount DESC').all(s, month);
  const pendingRecurring = db.prepare(`SELECT COUNT(*) AS n FROM recurring_expenses r WHERE r.school_id = ? AND r.active = 1
                                       AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.recurring_id = r.id AND e.month_key = ?)`).get(s, month).n;
  // Salary figures are principal-only (as in Salary Management).
  const showPay = req.user.role === 'principal';
  res.json({ month, logged: monthTotal, salaries: showPay ? salaries : null, total: monthTotal + (showPay ? salaries : 0),
    today: today + (showPay ? salariesToday : 0), byCategory, pendingRecurring });
});

export default r;
