// Fallback branding, used only before the school's details load. The real name, logo and colours come from
// the server (Settings → Design Center).
export const brand = {
  schoolName: 'Your School',           // shown in the ERP profile block and header
  schoolTagline: 'Your tagline here',
  logoUrl: null,                       // e.g. '/logo.png'; null = text logo
  currency: 'Rs.',
  user: { name: 'User Name', role: 'Principal', initials: 'AV', photoUrl: null },
};

/** Signed-in school and user, falling back to the static brand values. */
export function useCurrentSchool() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem('session')); } catch { /* ignore */ }
  const name = s?.name ?? brand.user.name;
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || brand.user.initials;
  return { schoolName: s?.schoolName ?? brand.schoolName, userName: name, initials, schoolId: s?.schoolId };
}
