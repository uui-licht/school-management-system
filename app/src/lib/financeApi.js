import { call } from './api';

const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString();

export const financeApi = {
  structure: () => call('GET', '/api/finance/structure'),
  saveStructure: (className, items) => call('PUT', '/api/finance/structure', { className, items }),
  previewGenerate: (body) => call('POST', '/api/finance/generate/preview', body),
  generate: (body) => call('POST', '/api/finance/generate', body),
  challans: (filters) => call('GET', `/api/finance/challans?${qs(filters)}`),
  challan: (id) => call('GET', `/api/finance/challans/${id}`),
  cancelChallan: (id) => call('DELETE', `/api/finance/challans/${id}`),
  pay: (body) => call('POST', '/api/finance/payments', body),
  payments: (filters) => call('GET', `/api/finance/payments?${qs(filters)}`),
  ledger: (studentId) => call('GET', `/api/finance/ledger/${studentId}`),
  summary: (month) => call('GET', `/api/finance/summary?${qs({ month })}`),
};

export const rs = (n) => `Rs. ${Number(n || 0).toLocaleString('en-PK')}`;

const pad = (n) => String(n).padStart(2, '0');
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const thisMonth = () => localToday().slice(0, 7);
export const monthLabel = (m) => (m ? new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : '');
/** Default due date: the 10th of the billing month. */
export const defaultDue = (m) => `${m}-10`;
