import { call } from './api';

const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString();

export const studentsApi = {
  list: (filters) => call('GET', `/api/students?${qs(filters)}`),
  stats: () => call('GET', '/api/students/stats'),
  nextAdmissionNo: () => call('GET', '/api/students/next-admission-no'),
  get: (id) => call('GET', `/api/students/${id}`),
  create: (data) => call('POST', '/api/students', data),
  update: (id, data) => call('PUT', `/api/students/${id}`, data),
  setPhoto: (id, photo) => call('PUT', `/api/students/${id}/photo`, { photo }),
  remove: (id) => call('DELETE', `/api/students/${id}`),
  promote: (body) => call('POST', '/api/students/promote', body),
};

/** URL for a student's private photo (cookie-authenticated). */
export const photoUrl = (s) => (s.hasPhoto ? `/api/students/${s.id}/photo?v=${encodeURIComponent(s.photoVersion || '')}` : null);

/** Read an image file and downscale it to max 600px JPEG so uploads stay small. */
export function readPhoto(file, max = 600) {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg'].includes(file.type)) return reject(new Error('Only PNG or JPG images.'));
    if (file.size > 8 * 1024 * 1024) return reject(new Error('Image is too large (max 8MB).'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this image.')); };
    img.src = url;
  });
}
