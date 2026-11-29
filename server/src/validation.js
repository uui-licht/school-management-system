// Server-side copy of the registration rules (the browser checks are only a convenience).
export const SCHOOL_ID_RE = /^S-\d{8}$/;
export const SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+\d{1,4} \d{7,12}$/;
const RESERVED = new Set(['www', 'app', 'api', 'admin', 'mail', 'static', 'assets']);

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function validateRegistration(body) {
  const d = {
    schoolId: str(body.schoolId, 10).toUpperCase(),
    schoolName: str(body.schoolName, 120),
    subdomain: str(body.subdomain, 32).toLowerCase(),
    contactName: str(body.contactName, 120),
    country: str(body.country, 80),
    state: str(body.state, 80),
    city: str(body.city, 80),
    address: str(body.address, 300),
    email: str(body.email, 160).toLowerCase(),
    mobile: str(body.mobile, 20),
    whatsapp: str(body.whatsapp, 20),
    password: typeof body.password === 'string' ? body.password : '',
    logo: typeof body.logo === 'string' ? body.logo : '',
  };
  const e = {};
  if (!SCHOOL_ID_RE.test(d.schoolId)) e.schoolDigits = 'ID must be 8 digits';
  if (!d.schoolName) e.schoolName = 'Required.';
  if (!SUBDOMAIN_RE.test(d.subdomain)) e.subdomain = '3–32 lowercase letters, numbers or hyphens.';
  else if (RESERVED.has(d.subdomain)) e.subdomain = 'This subdomain is reserved.';
  if (!d.contactName) e.contactName = 'Required.';
  for (const k of ['country', 'state', 'city', 'address']) if (!d[k]) e[k] = 'Required.';
  if (!EMAIL_RE.test(d.email)) e.email = 'Enter a valid email.';
  if (!PHONE_RE.test(d.mobile)) e.mobile = 'Enter a valid number.';
  if (!PHONE_RE.test(d.whatsapp)) e.whatsapp = 'Enter a valid number.';
  if (d.password.length < 8 || d.password.length > 128) e.password = 'At least 8 characters.';

  // Logo: data URL, PNG or JPEG, max 2 MB, checked by magic bytes, not just the label.
  let logo = null;
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(d.logo);
  if (!m) e.logo = 'School logo is required (PNG or JPG).';
  else {
    const buf = Buffer.from(m[2], 'base64');
    const isPng = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (buf.length > 2 * 1024 * 1024) e.logo = 'Logo must be 2MB or smaller.';
    else if (!(isPng || isJpg)) e.logo = 'Only PNG or JPG images.';
    else logo = { buf, ext: isPng ? 'png' : 'jpg' };
  }
  return { data: d, logo, errors: e };
}
