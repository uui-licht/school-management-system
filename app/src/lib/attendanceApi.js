import { call } from './api';

const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString();

export const attendanceApi = {
  loadClass: (f) => call('GET', `/api/attendance/class?${qs(f)}`),
  saveClass: (date, records) => call('PUT', '/api/attendance/class', { date, records }),
  scan: (code) => call('POST', '/api/attendance/scan', { code }),
  register: (f) => call('GET', `/api/attendance/register?${qs(f)}`),
  summary: (date) => call('GET', `/api/attendance/summary?${qs({ date })}`),
};

export const STATUS = {
  present: { label: 'Present', short: 'P', on: 'bg-kpi-green text-white', text: 'text-kpi-green' },
  absent: { label: 'Absent', short: 'A', on: 'bg-kpi-red text-white', text: 'text-kpi-red' },
  late: { label: 'Late', short: 'L', on: 'bg-kpi-amber text-white', text: 'text-[#B7791F]' },
  leave: { label: 'Leave', short: 'Lv', on: 'bg-kpi-blue text-white', text: 'text-kpi-blue' },
};
