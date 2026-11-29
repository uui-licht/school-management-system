// Academics: Academic Mapping, Curriculum Timeline, Syllabus Progress.
import { call } from './api';

export const syllabusApi = {
  mapping: () => call('GET', '/api/syllabus/mapping'),
  setMapping: (d) => call('PUT', '/api/syllabus/mapping', d),
  pairs: () => call('GET', '/api/syllabus/pairs'),
  topics: (classId, subjectId) => call('GET', `/api/syllabus/topics?classId=${classId}&subjectId=${subjectId}`),
  addTopics: (classId, subjectId, items) => call('POST', '/api/syllabus/topics', { classId, subjectId, items }),
  updateTopic: (id, d) => call('PUT', `/api/syllabus/topics/${id}`, d),
  removeTopic: (id) => call('DELETE', `/api/syllabus/topics/${id}`),
  order: (classId, subjectId, ids) => call('PUT', '/api/syllabus/order', { classId, subjectId, ids }),
  copy: (from, to) => call('POST', '/api/syllabus/copy', { from, to }),
  progress: () => call('GET', '/api/syllabus/progress'),
  mark: (id, covered, coveredOn, note) => call('PUT', `/api/syllabus/topics/${id}/progress`, { covered, coveredOn, note }),
};

export const PROGRESS_STATUS = {
  done: ['Completed', 'bg-[#DFF5E6] text-kpi-green'], on_track: ['On track', 'bg-brand/10 text-brand'],
  behind: ['Behind', 'bg-[#FDE2E4] text-kpi-red'], no_plan: ['No plan yet', 'bg-slate-100 text-slate-500'],
};
