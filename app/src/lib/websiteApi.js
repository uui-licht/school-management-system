// My Website: Blogs & News and Photo Gallery (ERP) + public read-only endpoints for the school website.
import { call } from './api';

export const websiteApi = {
  posts: () => call('GET', '/api/website/posts'),
  addPost: (d) => call('POST', '/api/website/posts', d),
  updatePost: (id, d) => call('PUT', `/api/website/posts/${id}`, d),
  removePost: (id) => call('DELETE', `/api/website/posts/${id}`),
  albums: () => call('GET', '/api/website/albums'),
  album: (id) => call('GET', `/api/website/albums/${id}`),
  addAlbum: (d) => call('POST', '/api/website/albums', d),
  updateAlbum: (id, d) => call('PUT', `/api/website/albums/${id}`, d),
  removeAlbum: (id) => call('DELETE', `/api/website/albums/${id}`),
  addPhoto: (albumId, image, caption) => call('POST', `/api/website/albums/${albumId}/photos`, { image, caption }),
  captionPhoto: (id, caption) => call('PUT', `/api/website/photos/${id}`, { caption }),
  removePhoto: (id) => call('DELETE', `/api/website/photos/${id}`),
};

export const siteApi = {
  posts: (schoolId, category) => call('GET', `/api/site/${schoolId}/posts${category ? `?category=${category}` : ''}`),
  post: (schoolId, id) => call('GET', `/api/site/${schoolId}/posts/${id}`),
  albums: (schoolId) => call('GET', `/api/site/${schoolId}/albums`),
  album: (schoolId, id) => call('GET', `/api/site/${schoolId}/albums/${id}`),
};

export const POST_CATEGORIES = { news: 'News', event: 'Event', blog: 'Blog' };

/**
 * Reads an image file and re-encodes it as JPEG, at most `max` px on the long side.
 * Keeps uploads small and drops camera metadata (including GPS location) from phone photos.
 */
export function resizeImage(file, max = 1600, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { reject(new Error(`${file.name}: only JPG, PNG or WebP images.`)); return; }
    const img = new Image();
    const src = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); // PNG transparency → white
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(src);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(src); reject(new Error(`${file.name} could not be read as an image.`)); };
    img.src = src;
  });
}
