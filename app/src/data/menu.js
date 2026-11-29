// Principal ERP sidebar: sidebar groups and labels.
import {
  SquaresFour, Student, UsersThree, ChalkboardTeacher, BookOpen, Chalkboard,
  CalendarCheck, CurrencyDollar, Certificate, Wallet, Receipt, Globe,
  ChatsCircle, ShareNetwork, Question, Gear,
} from '@phosphor-icons/react';

const items = (prefix, labels) =>
  labels.map(([id, label]) => ({ id: `${prefix}_${id}`, label }));

export const menu = [
  { id: 'dashboard', label: 'Dashboard', icon: SquaresFour },
  { id: 'students', label: 'Students', icon: Student, children: items('students', [
    ['directory', 'Student Register'], ['admissions', 'New Admissions'], ['form_builder', 'Form Builder'],
    ['credentials', 'App Logins'], ['idcards', 'Identity Cards'], ['gallery', 'Student Photos'],
    ['documents', 'Documents'], ['promotion', 'Promote Students'],
  ]) },
  { id: 'parents', label: 'Parents', icon: UsersThree, children: items('parents', [
    ['directory', 'Parent Register'], ['communication', 'Communication'], ['settings', 'Matching Settings'],
  ]) },
  { id: 'teachers', label: 'Teachers', icon: ChalkboardTeacher, children: items('teachers', [
    ['directory', 'Teacher Register'], ['add', 'Add Teacher'], ['credentials', 'App Logins'],
  ]) },
  { id: 'academics', label: 'Academics', icon: BookOpen, children: items('academics', [
    ['courses', 'Academic Mapping'], ['timeline', 'Curriculum Timeline'], ['progress', 'Syllabus Progress'],
    ['subjects', 'Subjects'], ['exams', 'Exams & Results'], ['homework', 'Homework & Classwork'], ['resources', 'Study Resources'], ['quizzes', 'Live Quizzes'],
  ]) },
  { id: 'classes', label: 'Classes', icon: Chalkboard, children: items('classes', [
    ['all', 'All Classes'], ['add', 'Add Class'], ['timetable', 'Timetable'],
    ['availability', 'Teacher Availability'], ['engagement', 'Period Engagement'],
  ]) },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck, children: items('attendance', [
    ['manual', 'Manual Entry'], ['qr', 'QR/Barcode Scanner'], ['face', 'Face Recognition'],
    ['staff', 'Staff Attendance'], ['register', 'Attendance Register'], ['leaves', 'Leave Requests'],
  ]) },
  { id: 'fees', label: 'Finance', icon: CurrencyDollar, children: items('fees', [
    ['dashboard', 'Fee Dashboard'], ['generate', 'Fee Generation'], ['collect', 'Collect Fee'],
    ['remaining', 'Remaining Fees'], ['paid', 'Paid Fees'], ['bulk_print', 'Bulk Challan Print'],
    ['partial', 'Partial Fees'], ['due', 'Due Fees'], ['ledger', 'Ledger'], ['structure', 'Fee Structure'],
  ]) },
  { id: 'certificates', label: 'Certificates', icon: Certificate, children: items('cert', [
    ['slc', 'Leaving Certificate (SLC)'], ['character', 'Character Certificate'],
    ['provisional', 'Provisional Certificate'], ['bonafide', 'Bonafide Student'],
    ['merit', 'Merit & Excellence'], ['high_achiever', 'High Achiever'],
    ['student_of_month', 'Student of Month'], ['full_attendance', '100% Attendance'],
    ['punctuality', 'Punctuality'], ['sports', 'Sports Certificate'], ['cocurricular', 'Co-Curricular'],
    ['appreciation', 'Appreciation'], ['experience', 'Experience'],
    ['teacher_of_month', 'Teacher of Month'], ['staff_appreciation', 'Staff Appreciation'],
  ]) },
  { id: 'hr_payroll', label: 'HR & Payroll', icon: Wallet, children: items('hr', [
    ['staff', 'Staff Register'], ['add_staff', 'Add Other Staff'], ['payroll', 'Salary Management'],
    ['credentials', 'Staff App Logins'], ['access', 'Staff Access'], ['documents', 'Staff Documents'],
  ]) },
  { id: 'expenses', label: 'Expenses', icon: Receipt, children: items('expenses', [
    ['daily', 'Daily Log'], ['recurring', 'Recurring'],
  ]) },
  { id: 'website', label: 'My Website', icon: Globe, children: items('website', [
    ['builder', 'Website Editor'], ['blogs', 'Blogs & News'], ['gallery', 'Photo Gallery'],
    ['admissions', 'Online Admissions'],
  ]) },
  { id: 'communication', label: 'Communication', icon: ChatsCircle },
  { id: 'social_media', label: 'Social Media', icon: ShareNetwork },
  { id: 'help_support', label: 'Help & Support', icon: Question },
  { id: 'settings', label: 'Settings', icon: Gear, children: items('settings', [
    // No "Subscription & Billing": this ERP is owned by the school (one-time sale), not rented.
    ['design', 'Design Center'],
  ]) },
];

export function findMenuLabel(id) {
  for (const m of menu) {
    if (m.id === id) return { label: m.label };
    const c = m.children?.find((x) => x.id === id);
    if (c) return { label: c.label, group: m.label };
  }
  return null;
}

// ---- Access control (mirrors server/src/perms.js) ----
// Which permission each menu group needs. null = principal only. undefined = everyone signed in.
const GROUP_PERM = {
  dashboard: undefined, students: 'students', parents: 'students', teachers: 'hr', academics: 'academics',
  classes: 'classes', attendance: 'attendance', fees: 'fees', certificates: 'certificates', hr_payroll: 'hr',
  expenses: 'expenses', website: 'website', communication: 'communication', social_media: 'communication',
  help_support: undefined, settings: null,
};
// Individual items that are stricter than their group.
const ITEM_PERM = { hr_payroll: null, hr_credentials: null, hr_access: null, teachers_credentials: null, students_credentials: null, parents_directory: null };
const ITEM_PERM_OVERRIDE = { attendance_staff: 'attendance', parents_communication: 'communication', academics_homework: 'homework', academics_progress: 'homework', academics_resources: 'homework', academics_quizzes: 'homework' };

function permFor(id) {
  if (id in ITEM_PERM_OVERRIDE) return ITEM_PERM_OVERRIDE[id];
  if (id in ITEM_PERM) return ITEM_PERM[id];
  if (id in GROUP_PERM) return GROUP_PERM[id];
  const g = menu.find((m) => m.children?.some((c) => c.id === id));
  return g ? GROUP_PERM[g.id] : null;
}

/** Can this session open the menu item / module id? */
export function canOpen(id, session) {
  if (!session) return false;
  if (session.role === 'principal') return true;
  const p = permFor(id);
  if (p === undefined) return true;
  if (p === null) return false;
  return (session.permissions || []).includes(p);
}

/** Menu filtered for the signed-in user (groups with no visible items are dropped). */
export function menuFor(session) {
  return menu
    .map((m) => (m.children ? { ...m, children: m.children.filter((c) => canOpen(c.id, session)) } : m))
    .filter((m) => (m.children ? m.children.length > 0 : canOpen(m.id, session)));
}
