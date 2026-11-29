// Public school website content: DEFAULTS. When the website is linked to a school (schoolId), the text and
// images saved in the ERP (My Website → Website Editor) replace these at load time. Text marked SAMPLE is placeholder copy.
export const site = {
  // Filled in at load time from the server (GET /api/school): the one school this installation serves.
  schoolId: null,
  heroImage: null, // put your school photo in /public (e.g. '/hero.jpg'); null = navy gradient
  heroTitle: 'Welcome to Your School',
  heroSubtitle: 'Empowering the future through quality education.',
  whatsapp: null, // e.g. '923001234567'; null hides the floating WhatsApp button

  // The three cards below the hero (sample text; replace in the Website Editor)
  features: [
    { icon: 'GraduationCap', title: 'Quality Education', text: 'We provide a nurturing environment that fosters academic excellence and personal growth.' },
    { icon: 'BookOpenText', title: 'Experienced Faculty', text: 'Our dedicated teachers inspire students to achieve their full potential every day.' },
    { icon: 'Trophy', title: 'Bright Future', text: "We prepare our students with the skills and values they need to succeed in tomorrow's world." },
  ],

  contact: {
    address: 'SAMPLE: Street, Area, City',
    phone: 'SAMPLE: +92 300 0000000',
    email: 'info@yourschool.edu.pk',
    hours: 'Mon – Sat, 8:00 AM – 2:00 PM',
  },

  about: {
    intro: 'SAMPLE: Write a short history of your school, its mission and its values here.',
    mission: 'SAMPLE: Our mission statement.',
    vision: 'SAMPLE: Our vision statement.',
  },

  academics: [
    { level: 'Pre-School', classes: 'Playgroup – Prep', text: 'SAMPLE: Describe this level.' },
    { level: 'Primary', classes: 'Class 1 – 5', text: 'SAMPLE: Describe this level.' },
    { level: 'Middle', classes: 'Class 6 – 8', text: 'SAMPLE: Describe this level.' },
    { level: 'Secondary', classes: 'Class 9 – 10', text: 'SAMPLE: Describe this level.' },
  ],

  gallery: [], // e.g. [{ src: '/gallery/1.jpg', caption: 'Sports Day' }]

  news: [
    { date: '2026-11-01', title: 'SAMPLE: Sports Day', text: 'SAMPLE: Short news text.' },
    { date: '2026-10-15', title: 'SAMPLE: Parent–Teacher Meeting', text: 'SAMPLE: Short news text.' },
  ],

  admissions: {
    status: 'Admissions Open',
    text: 'SAMPLE: Admission criteria, required documents and fee information.',
    steps: ['Visit the school or apply online', 'Submit required documents', 'Entry test / interview', 'Confirmation and fee payment'],
  },

  faq: [
    { q: 'SAMPLE: What are the school timings?', a: 'SAMPLE: Answer.' },
    { q: 'SAMPLE: How do I apply for admission?', a: 'SAMPLE: Answer.' },
    { q: 'SAMPLE: How can parents check attendance and fees?', a: 'SAMPLE: Through the student & parent app.' },
  ],
};

const isEmpty = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/** Applies content saved in the Website Editor over the defaults above (empty fields keep the default). */
export function applyLiveContent(c) {
  if (!c) return;
  site.schoolName = c.schoolName || null;
  site.logo = c.logo || null;
  for (const k of ['heroTitle', 'heroSubtitle', 'heroImage', 'whatsapp', 'features', 'academics', 'faq']) if (!isEmpty(c[k])) site[k] = c[k];
  for (const k of ['about', 'contact', 'admissions']) {
    if (!c[k]) continue;
    for (const [kk, v] of Object.entries(c[k])) if (!isEmpty(v)) site[k] = { ...site[k], [kk]: v };
  }
}
