import { call } from './api';

const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString();

export const staffApi = {
  list: (f) => call('GET', `/api/staff?${qs(f)}`),
  stats: () => call('GET', '/api/staff/stats'),
  nextNo: () => call('GET', '/api/staff/next-no'),
  get: (id) => call('GET', `/api/staff/${id}`),
  create: (d) => call('POST', '/api/staff', d),
  update: (id, d) => call('PUT', `/api/staff/${id}`, d),
  attendance: (date) => call('GET', `/api/staff/attendance?${qs({ date })}`),
  saveAttendance: (date, records) => call('PUT', '/api/staff/attendance', { date, records }),
  attendanceRegister: (month) => call('GET', `/api/staff/attendance/register?${qs({ month })}`),
  saveAttendanceSettings: (d) => call('PUT', '/api/staff/attendance/settings', d),
  payroll: (month) => call('GET', `/api/staff/payroll?${qs({ month })}`),
  generatePayroll: (month, deductAbsences) => call('POST', '/api/staff/payroll/generate', { month, deductAbsences }),
  updateSlip: (id, d) => call('PUT', `/api/staff/payroll/${id}`, d),
  paySlip: (id, d) => call('POST', `/api/staff/payroll/${id}/pay`, d),
  removeSlip: (id) => call('DELETE', `/api/staff/payroll/${id}`),
};

export const DESIGNATIONS = {
  teacher: ['Teacher', 'Senior Teacher', 'Head Teacher', 'Vice Principal', 'Coordinator', 'Lab Instructor'],
  other: ['Accountant', 'Clerk', 'Receptionist', 'Librarian', 'IT Officer', 'Driver', 'Security Guard', 'Peon', 'Cleaner', 'Gardener'],
};
