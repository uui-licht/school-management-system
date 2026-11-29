import { call } from './api';

export const examsApi = {
  list: () => call('GET', '/api/exams'),
  get: (id) => call('GET', `/api/exams/${id}`),
  create: (d) => call('POST', '/api/exams', d),
  update: (id, d) => call('PUT', `/api/exams/${id}`, d),
  publish: (id, published) => call('PUT', `/api/exams/${id}`, { published }),
  remove: (id) => call('DELETE', `/api/exams/${id}`),
  setPapers: (id, classId, items) => call('PUT', `/api/exams/${id}/papers`, { classId, items }),
  marks: (paperId) => call('GET', `/api/exams/papers/${paperId}/marks`),
  saveMarks: (paperId, records) => call('PUT', `/api/exams/papers/${paperId}/marks`, { records }),
  results: (id, classId) => call('GET', `/api/exams/${id}/results?classId=${classId}`),
  grading: () => call('GET', '/api/exams/grading'),
  saveGrading: (items) => call('PUT', '/api/exams/grading', { items }),
};
