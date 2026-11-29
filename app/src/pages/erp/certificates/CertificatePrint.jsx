import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Printer, SpinnerGap, ArrowLeft } from '@phosphor-icons/react';
import { certificatesApi } from '../../../lib/api';
import { brand } from '../../../config/brand';
import { currentTheme } from '../../../lib/theme';
import { btn, fmtDate } from '../students/common';

// ---------- wording helpers ----------
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen',
  'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const ORD = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth',
  'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth', 'Twenty First', 'Twenty Second', 'Twenty Third',
  'Twenty Fourth', 'Twenty Fifth', 'Twenty Sixth', 'Twenty Seventh', 'Twenty Eighth', 'Twenty Ninth', 'Thirtieth', 'Thirty First'];
const below100 = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const yearWords = (y) => {
  const th = Math.floor(y / 1000); const rest = y % 1000; const h = Math.floor(rest / 100); const r = rest % 100;
  return [th && `${ONES[th]} Thousand`, h && `${ONES[h]} Hundred`, r && below100(r)].filter(Boolean).join(' ');
};
/** "2015-03-07" → "Seventh March Two Thousand Fifteen" (date of birth in words, as on Pakistani SLCs). */
export function dateInWords(d) {
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  const month = new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long' });
  return `${ORD[day]} ${month} ${yearWords(y)}`;
}
const pron = (g) => (g === 'female' ? { he: 'she', He: 'She', his: 'her', His: 'Her', him: 'her', so: 'd/o' } : { he: 'he', He: 'He', his: 'his', His: 'His', him: 'him', so: 's/o' });

// ---------- shared pieces ----------
function SchoolHeader({ school, center = true }) {
  return (
    <div className={`${center ? 'text-center' : ''}`}>
      {(currentTheme().logo || brand.logoUrl) && <img src={currentTheme().logo || brand.logoUrl} alt="" className="mx-auto mb-2 h-16" />}
      <p className="text-2xl font-black uppercase tracking-wide">{school?.name}</p>
      <p className="text-xs">{[school?.address, school?.city].filter(Boolean).join(', ')}</p>
      <p className="text-xs">{[school?.phone && `Phone: ${school.phone}`, school?.email].filter(Boolean).join(' · ')}</p>
    </div>
  );
}
const Sign = ({ label }) => <div className="w-48 border-t border-black pt-1 text-center text-xs font-bold">{label}</div>;
const B = ({ children }) => <b className="font-bold">{children || '________'}</b>;

// ---------- formal documents (A4 portrait) ----------
function DocBody({ c }) {
  const s = c.subject; const d = c.details; const p = pron(s.gender);
  switch (c.type) {
    case 'slc':
      return (
        <>
          <p>Certified that <B>{s.name}</B> {p.so} <B>{s.fatherName}</B> was a bonafide student of this school. {p.He} was admitted on <B>{fmtDate(s.admissionDate)}</B> under
            Admission No. <B>{s.admissionNo}</B> and left the school on <B>{fmtDate(d.leavingDate)}</B> while studying in <B>{d.classStudying}</B>.</p>
          <table className="my-5 w-full border-collapse text-sm">
            <tbody>
              {[
                ['Date of birth (figures)', fmtDate(s.dob)],
                ['Date of birth (words)', dateInWords(s.dob)],
                ['B-Form / CNIC No.', s.bform || '—'],
                ['Class at the time of leaving', d.classStudying],
                ['Reason for leaving', d.reason],
                ['Conduct', d.conduct],
                ['School dues', d.duesCleared ? 'Cleared' : 'Not cleared'],
                ...(d.remarks ? [['Remarks', d.remarks]] : []),
              ].map(([k, v]) => <tr key={k}><td className="w-1/2 border border-black px-3 py-1.5 font-semibold">{k}</td><td className="border border-black px-3 py-1.5">{v}</td></tr>)}
            </tbody>
          </table>
          <p>We wish {p.him} every success in life.</p>
        </>
      );
    case 'character':
      return (
        <>
          <p>This is to certify that <B>{s.name}</B> {p.so} <B>{s.fatherName}</B>, Admission No. <B>{s.admissionNo}</B>, has been a student of this school since
            <B> {fmtDate(s.admissionDate)}</B> and is enrolled in <B>{s.classLabel}</B>.</p>
          <p className="mt-4">To the best of my knowledge {p.he} bears a <B>{d.conduct?.toLowerCase()}</B> moral character. {p.He} has not been involved in any activity
            against the discipline of the school.</p>
          {d.remarks && <p className="mt-4">{d.remarks}</p>}
          <p className="mt-4">We wish {p.him} every success in life.</p>
        </>
      );
    case 'provisional':
      return (
        <>
          <p>Certified that <B>{s.name}</B> {p.so} <B>{s.fatherName}</B>, Admission No. <B>{s.admissionNo}</B>, has passed the <B>{d.passedClass}</B> examination
            {d.session ? <> of session <B>{d.session}</B></> : null} from this school
            {d.totalMarks ? <>, securing <B>{d.marksObtained}</B> out of <B>{d.totalMarks}</B> marks ({Math.round((d.marksObtained / d.totalMarks) * 1000) / 10}%)</> : null}
            {d.grade ? <> with grade <B>{d.grade}</B></> : null}.</p>
          <p className="mt-4">{p.His} date of birth according to school record is <B>{fmtDate(s.dob)}</B>.</p>
          {d.remarks && <p className="mt-4">{d.remarks}</p>}
          <p className="mt-4">This provisional certificate is issued pending the issue of the regular certificate / result card.</p>
        </>
      );
    case 'bonafide':
      return (
        <>
          <p>This is to certify that <B>{s.name}</B> {p.so} <B>{s.fatherName}</B> is a bonafide student of this school, studying in <B>{s.classLabel}</B>
            {d.session ? <> in session <B>{d.session}</B></> : null}. {p.His} Admission No. is <B>{s.admissionNo}</B> and {p.his} date of birth according to school record is <B>{fmtDate(s.dob)}</B>.</p>
          <p className="mt-4">This certificate is issued on request{d.purpose ? <> for the purpose of <B>{d.purpose}</B></> : null}.</p>
        </>
      );
    case 'experience':
      return (
        <>
          <p>This is to certify that <B>{s.name}</B> {p.so} <B>{s.fatherName}</B>{s.cnic ? <>, CNIC No. <B>{s.cnic.replace(/^(\d{5})(\d{7})(\d)$/, '$1-$2-$3')}</B></> : null}, has worked
            in this school as <B>{s.designation}</B> from <B>{fmtDate(d.fromDate)}</B> {d.toDate ? <>to <B>{fmtDate(d.toDate)}</B></> : 'till date'}.</p>
          {d.duties && <p className="mt-4">{p.His} duties included {d.duties}.</p>}
          <p className="mt-4">During this period we found {p.him} hardworking and sincere, and {p.his} conduct was <B>{d.conduct?.toLowerCase()}</B>.</p>
          {d.remarks && <p className="mt-4">{d.remarks}</p>}
          <p className="mt-4">We wish {p.him} success in {p.his} future endeavours.</p>
        </>
      );
    default: return null;
  }
}

function DocCertificate({ c, school }) {
  return (
    <div className="relative flex min-h-[270mm] flex-col bg-white p-10 text-[15px] leading-relaxed text-black">
      {c.status === 'cancelled' && <Cancelled />}
      <SchoolHeader school={school} />
      <div className="my-4 border-b-4 border-double border-black" />
      <div className="flex justify-between text-sm"><span>Serial No: <b>{c.serial}</b></span><span>Date: <b>{fmtDate(c.issuedOn)}</b></span></div>
      <h2 className="my-8 text-center text-2xl font-black uppercase underline underline-offset-8">{c.label}</h2>
      <div className="text-justify"><DocBody c={c} /></div>
      <div className="mt-auto flex items-end justify-between pt-24">
        <Sign label={c.type === 'experience' ? 'Administrator' : 'Class Teacher'} />
        <div className="grid h-24 w-24 place-items-center rounded-full border-2 border-dashed border-slate-400 text-[10px] text-slate-500">School stamp</div>
        <Sign label="Principal" />
      </div>
    </div>
  );
}

// ---------- awards (A4 landscape) ----------
function AwardCertificate({ c, school }) {
  const s = c.subject; const p = pron(s.gender);
  const line = c.subject.classLabel ? `${p.so} ${s.fatherName} · ${s.classLabel}` : `${s.designation}`;
  return (
    <div className="relative h-[186mm] bg-white p-3 text-black">
      {c.status === 'cancelled' && <Cancelled />}
      <div className="flex h-full flex-col items-center border-[10px] border-double border-[#1E3A8A] p-8 text-center" style={{ outline: '2px solid #D4A017', outlineOffset: '-22px' }}>
        <p className="text-xl font-black uppercase tracking-[0.2em] text-[#1E3A8A]">{school?.name}</p>
        <p className="text-[11px] text-slate-600">{[school?.address, school?.city].filter(Boolean).join(', ')}</p>
        <h2 className="mt-5 font-script text-5xl text-[#B8860B]">{c.title || c.label}</h2>
        <p className="mt-5 text-sm uppercase tracking-[0.3em] text-slate-600">This certificate is proudly presented to</p>
        <p className="mt-3 min-w-[60%] border-b-2 border-[#D4A017] pb-1 text-4xl font-black text-[#1E3A8A]">{s.name}</p>
        <p className="mt-2 text-sm text-slate-700">{line}</p>
        <p className="mx-auto mt-5 max-w-[80%] text-lg italic">{c.reason}</p>
        {c.details?.period && <p className="mt-1 text-sm font-bold">{c.details.period}</p>}
        <div className="mt-auto flex w-full items-end justify-between px-6">
          <div className="text-left text-xs"><p>Date: <b>{fmtDate(c.issuedOn)}</b></p><p>No: <b>{c.serial}</b></p></div>
          <div className="flex gap-16"><Sign label={c.subject.classLabel ? 'Class Teacher' : 'Administrator'} /><Sign label="Principal" /></div>
        </div>
      </div>
    </div>
  );
}

const Cancelled = () => (
  <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
    <span className="-rotate-12 rounded border-8 border-red-600 px-8 py-2 text-6xl font-black uppercase text-red-600 opacity-60">Cancelled</span>
  </div>
);

export default function CertificatePrint() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const ids = (params.get('ids') || '').split(',').filter(Boolean);
  useEffect(() => {
    certificatesApi.print(ids).then((r) => (r.ok ? setData(r.data) : setError(r.data.error)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const landscape = data?.items.length > 0 && data.items.every((c) => c.kind === 'award');

  return (
    <div className="mx-auto max-w-5xl">
      {/* Page orientation for printing: awards landscape, documents portrait. */}
      <style>{`@media print { @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: ${landscape ? '8mm' : '10mm'}; } }`}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <button onClick={() => nav(-1)} className={btn.ghost}><ArrowLeft size={16} /> Back</button>
        <button disabled={!data?.items.length} onClick={() => window.print()} className={btn.primary}><Printer size={16} /> Print {data?.items.length || 0} certificate(s)</button>
      </div>
      {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
      {!data && !error && <SpinnerGap size={22} className="animate-spin text-brand" />}
      {data && (
        <div className="print-area space-y-6">
          {data.items.map((c, i) => (
            <div key={c.id} className={`overflow-x-auto shadow-card print:shadow-none ${i < data.items.length - 1 ? 'page-break' : ''}`}>
              <div className={landscape ? 'min-w-[900px]' : 'min-w-[700px]'}>
                {c.kind === 'award' ? <AwardCertificate c={c} school={data.school} /> : <DocCertificate c={c} school={data.school} />}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
