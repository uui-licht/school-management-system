import { useEffect, useRef, useState } from 'react';
import { Camera, CameraSlash, Barcode, CheckCircle, WarningCircle, Info } from '@phosphor-icons/react';
import { attendanceApi } from '../../../lib/attendanceApi';
import { PageHead, StudentAvatar, btn, inputCls } from '../students/common';

// Codes are students' admission numbers (e.g. ADM-0001). They will be printed as QR/barcodes
// on Identity Cards; until then any QR/barcode containing the admission number works.
const hasDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;

function beep(ok) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = ok ? 880 : 220;
    g.gain.value = 0.08;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (ok ? 0.12 : 0.35));
    o.onended = () => ctx.close();
  } catch { /* sound is optional */ }
}

export default function QrScanner() {
  const inputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const lastRef = useRef({ code: '', at: 0 });
  const [code, setCode] = useState('');
  const [log, setLog] = useState([]);
  const [camera, setCamera] = useState(false);
  const [camError, setCamError] = useState('');

  async function submit(raw) {
    const c = String(raw || '').trim();
    if (!c) return;
    const now = Date.now();
    if (lastRef.current.code === c && now - lastRef.current.at < 3000) return; // same card held in front of camera
    lastRef.current = { code: c, at: now };
    const r = await attendanceApi.scan(c);
    const entry = { key: `${now}-${c}`, time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), code: c };
    if (r.ok) {
      beep(true);
      setLog((l) => [{ ...entry, ok: true, already: r.data.already, student: r.data.student }, ...l].slice(0, 50));
    } else {
      beep(false);
      setLog((l) => [{ ...entry, ok: false, error: r.data.error }, ...l].slice(0, 50));
    }
  }

  // Camera scanning with the browser's BarcodeDetector (Chrome/Edge on Android, ChromeOS, macOS).
  useEffect(() => {
    if (!camera) return undefined;
    let stop = false;
    let timer;
    (async () => {
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_128', 'code_39', 'ean_13'] });
        streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stop) return;
        videoRef.current.srcObject = streamRef.current;
        await videoRef.current.play();
        const tick = async () => {
          if (stop) return;
          try {
            const found = await detector.detect(videoRef.current);
            if (found[0]?.rawValue) await submit(found[0].rawValue);
          } catch { /* frame not ready */ }
          timer = setTimeout(tick, 300);
        };
        tick();
      } catch (e) {
        setCamError(e.name === 'NotAllowedError' ? 'Camera permission was denied.' : 'Could not start the camera.');
        setCamera(false);
      }
    })();
    return () => {
      stop = true;
      clearTimeout(timer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const marked = log.filter((x) => x.ok && !x.already).length;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHead group="Attendance" title="QR / Barcode Scanner">
        {hasDetector && (
          <button onClick={() => { setCamError(''); setCamera(!camera); }} className={camera ? btn.danger : btn.primary}>
            {camera ? <><CameraSlash size={16} /> Stop camera</> : <><Camera size={16} /> Use camera</>}
          </button>
        )}
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <section className="card space-y-4 p-5">
          <form onSubmit={(e) => { e.preventDefault(); submit(code); setCode(''); }}>
            <label className="block">
              <span className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide"><Barcode size={16} /> Scan or type admission number</span>
              <input
                ref={inputRef}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                // keep a USB scanner's "typing" landing here, but don't steal focus from other inputs
                onBlur={() => setTimeout(() => { if (document.activeElement === document.body) inputRef.current?.focus(); }, 150)}
                placeholder="e.g. ADM-0001"
                autoComplete="off"
                className={`${inputCls} py-3 text-lg font-bold tracking-wide`}
              />
            </label>
          </form>
          <p className="flex gap-2 text-xs muted">
            <Info size={16} className="shrink-0" />
            <span>
              A USB or Bluetooth barcode scanner works here directly: keep this box focused and scan. Each scan marks the student
              <b> present for today</b>; scanning the same card again does nothing.
            </span>
          </p>
          {hasDetector ? (
            camera ? (
              <video ref={videoRef} muted playsInline className="aspect-video w-full rounded-xl bg-black object-cover" />
            ) : (
              <p className="rounded-lg bg-page p-3 text-xs muted dark:bg-slate-800">Or press <b>Use camera</b> to scan with this device's camera.</p>
            )
          ) : (
            <p className="rounded-lg bg-page p-3 text-xs muted dark:bg-slate-800">This browser can't read codes from the camera. Use a barcode scanner, or open this page in Chrome on an Android phone.</p>
          )}
          {camError && <p className="text-sm font-semibold text-kpi-red">{camError}</p>}
        </section>

        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3 dark:border-slate-800">
            <h3 className="card-title">Scans this session</h3>
            <span className="text-xs font-bold text-kpi-green">{marked} marked present</span>
          </div>
          {log.length === 0 ? (
            <p className="p-8 text-center text-sm muted">No scans yet.</p>
          ) : (
            <ul className="max-h-[480px] divide-y divide-line overflow-y-auto dark:divide-slate-800">
              {log.map((x) => (
                <li key={x.key} className="flex items-center gap-3 px-4 py-2.5">
                  {x.ok ? <StudentAvatar s={x.student} size={34} /> : <WarningCircle size={34} weight="fill" className="text-kpi-red" />}
                  <div className="min-w-0 flex-1">
                    {x.ok ? (
                      <>
                        <p className="truncate font-semibold">{x.student.name}</p>
                        <p className="truncate text-xs muted">{x.student.className}{x.student.section ? ` – ${x.student.section}` : ''} · {x.student.admissionNo}</p>
                      </>
                    ) : (
                      <p className="text-sm font-semibold text-kpi-red">{x.error}</p>
                    )}
                  </div>
                  <div className="text-right">
                    {x.ok && (x.already
                      ? <span className="text-xs font-bold muted">Already {x.status}</span>
                      : <span className="flex items-center gap-1 text-xs font-bold text-kpi-green"><CheckCircle size={14} weight="fill" /> Present</span>)}
                    <p className="text-[11px] muted">{x.time}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
