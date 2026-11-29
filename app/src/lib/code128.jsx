// Code 128 (code set B) barcode encoder, drawn as SVG bars. Used on identity cards so the
// QR/Barcode attendance scanner (and any USB barcode scanner) can read the admission number.

// Bar/space widths for symbol values 0–106 (each sums to 11 modules; 106 = stop, 13 modules).
const P = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 '
  + '123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 '
  + '111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 '
  + '231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 '
  + '141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 '
  + '124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 '
  + '311141 411131 211412 211214 211232 2331112').split(' ');
const START_B = 104;
const STOP = 106;

/** Module widths (bar, space, bar, …) for `text` (printable ASCII 32–126). Throws on other characters. */
export function code128Widths(text) {
  const values = [START_B];
  for (const ch of String(text)) {
    const c = ch.charCodeAt(0);
    if (c < 32 || c > 126) throw new Error('Code 128-B supports printable ASCII only');
    values.push(c - 32);
  }
  const check = values.reduce((sum, v, i) => sum + v * (i === 0 ? 1 : i), 0) % 103;
  values.push(check, STOP);
  return values.flatMap((v) => P[v].split('').map(Number));
}

/** SVG barcode. Quiet zone of 10 modules on each side, as the standard requires. */
export function Barcode({ value, height = 40, className = '' }) {
  let widths;
  try { widths = code128Widths(value); } catch { return null; }
  const quiet = 10;
  const total = widths.reduce((a, b) => a + b, 0) + quiet * 2;
  let x = quiet;
  const bars = [];
  widths.forEach((w, i) => {
    if (i % 2 === 0) bars.push(<rect key={i} x={x} y={0} width={w} height={height} />);
    x += w;
  });
  return (
    <svg viewBox={`0 0 ${total} ${height}`} preserveAspectRatio="none" className={className} role="img" aria-label={`Barcode ${value}`} shapeRendering="crispEdges">
      <rect width={total} height={height} fill="#fff" />
      <g fill="#000">{bars}</g>
    </svg>
  );
}
