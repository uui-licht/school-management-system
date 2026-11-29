import { call } from './api';

export const classesApi = {
  list: () => call('GET', '/api/classes'),
  get: (id) => call('GET', `/api/classes/${id}`),
  create: (d) => call('POST', '/api/classes', d),
  update: (id, d) => call('PUT', `/api/classes/${id}`, d),
  remove: (id) => call('DELETE', `/api/classes/${id}`),
  setSubjects: (id, items) => call('PUT', `/api/classes/${id}/subjects`, { items }),
  subjects: () => call('GET', '/api/classes/subjects'),
  addSubject: (d) => call('POST', '/api/classes/subjects', d),
  updateSubject: (id, d) => call('PUT', `/api/classes/subjects/${id}`, d),
  removeSubject: (id) => call('DELETE', `/api/classes/subjects/${id}`),
  periods: () => call('GET', '/api/classes/periods'),
  savePeriods: (items) => call('PUT', '/api/classes/periods', { items }),
  timetable: (id) => call('GET', `/api/classes/${id}/timetable`),
  setCell: (id, d) => call('PUT', `/api/classes/${id}/timetable/cell`, d),
  availability: (day, periodIdx) => call('GET', `/api/classes/availability?day=${day}&periodIdx=${periodIdx}`),
  engagement: () => call('GET', '/api/classes/engagement'),
  teacher: (staffId) => call('GET', `/api/classes/teacher/${staffId}`),
};

/** Today as 1 (Mon) … 6 (Sat); Sunday falls back to Monday. */
export const todayDay = () => { const d = new Date().getDay(); return d === 0 ? 1 : d; };
