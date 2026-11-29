// Kept in sync with server/src/routes/students.js (CLASSES, SECTIONS).
// Replaced by real classes once the Classes module exists.
export const CLASSES = ['Playgroup', 'Nursery', 'Prep', ...Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`)];
export const SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F'];
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const classLabel = (s) => (s.section ? `${s.className} – ${s.section}` : s.className);
