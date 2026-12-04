// çizilmiş simgeler (tek çizgi kalınlığı, currentColor)
export function ArrowOut({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className="ic">
      <path d="M5 3h8v8M13 3 3 13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}
export function ArrowRight({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className="ic">
      <path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}
export function ChevronDown({ size = 12 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className="ic">
      <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}
// Play metnin önünde durur (ic--lead); oklar metnin ardında
export function Play({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className="ic ic--lead">
      <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
    </svg>
  );
}
// element bloklarının simge sütunu için ikonlar (ElementBlock: simge "i:<ad>"): ölçü olmayan, metin satırları (üretici, ülke, tarih, yer…).
// Ölçülebilir büyüklükler ikon değil, harf gösterimiyle (m, ε, Δv…) yazılır. 16 birimlik kutu, tek çizgi kalınlığı, currentColor.
const C = { cx: 8, cy: 8 };
const EL_ICONS = {
  tag: [['path', 'M2 2h6l6 6-6 6-6-6z'], ['circle', { cx: 5.3, cy: 5.3, r: 1.1 }]],
  cal: [['rect', { x: 2, y: 3, width: 12, height: 11 }], ['path', 'M2 6.5h12M5 1.5v3M11 1.5v3']],
  clock: [['circle', { ...C, r: 6.2 }], ['path', 'M8 4.5V8l2.6 1.6']],
  factory: [['path', 'M1.5 14.5V7.5l4 2.5V7.5l4 2.5V3h3.5v11.5z']],
  flag: [['path', 'M3.5 15V1.5M3.5 2.5h9l-2 3 2 3h-9']],
  globe: [['circle', { ...C, r: 6.2 }], ['ellipse', { ...C, rx: 2.6, ry: 6.2 }], ['path', 'M1.8 8h12.4']],
  box: [['path', 'M8 1.5 14 4.5v7L8 14.5 2 11.5v-7zM2 4.5 8 7.5l6-3M8 7.5v7']],
  motor: [['path', 'M5 1.5h6v3l2 5.5H3l2-5.5zM6 12.5 8 15l2-2.5']],
  rocket: [['path', 'M8 1c2.6 2 3.6 4.6 3.6 8.2L10 11.2H6L4.4 9.2C4.4 5.6 5.4 3 8 1zM6 11.2l-1.8 3.3M10 11.2l1.8 3.3'], ['circle', { cx: 8, cy: 6, r: 1.2 }]],
  pin: [['path', 'M8 15s-5-4.8-5-8.5a5 5 0 0 1 10 0C13 10.2 8 15 8 15z'], ['circle', { cx: 8, cy: 6.5, r: 1.8 }]],
  orbit: [['ellipse', { ...C, rx: 6.6, ry: 3.1, transform: 'rotate(-25 8 8)' }], ['circle', { ...C, r: 1.7, fill: 'currentColor' }]],
  status: [['circle', { ...C, r: 6.2 }], ['circle', { ...C, r: 2.2, fill: 'currentColor' }]],
  warn: [['path', 'M8 1.8 15 14H1zM8 6.3v3.9M8 11.8v.4']],
  eye: [['path', 'M1 8s2.6-4.6 7-4.6S15 8 15 8s-2.6 4.6-7 4.6S1 8 1 8z'], ['circle', { ...C, r: 2 }]],
  doc: [['path', 'M3.5 1.5h6l3 3v10h-9zM9.5 1.5v3h3M5.5 8h5M5.5 10.8h5']],
  users: [['circle', { cx: 6, cy: 5, r: 2.2 }], ['path', 'M1.5 14.5c0-2.6 2-4.3 4.5-4.3s4.5 1.7 4.5 4.3M10.6 2.9a2.2 2.2 0 0 1 0 4.3M12.2 10.4c1.5.5 2.3 2 2.3 4.1']],
  person: [['circle', { cx: 8, cy: 5, r: 2.6 }], ['path', 'M3 14.8c0-3 2.2-5 5-5s5 2 5 5']],
  cloud: [['path', 'M4.6 12.8H12a3 3 0 0 0 .2-6 4.2 4.2 0 0 0-8-.6 3.3 3.3 0 0 0 .4 6.6z']],
  landing: [['path', 'M8 1.5v8.5M4.5 6.8 8 10.3l3.5-3.5M2 14h12']],
  reuse: [['path', 'M13.2 6.2A5.6 5.6 0 0 0 3.1 4.8M3 1.8v3.2h3.2M2.8 9.8a5.6 5.6 0 0 0 10.1 1.4M13 14.2V11H9.8']],
};
export function ElIcon({ name, size = 15 }) {
  const parts = EL_ICONS[name]; if (!parts) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false" className="ic ic--el">
      {parts.map(([tag, a], k) => {
        const p = typeof a === 'string' ? { d: a } : a, T = tag;
        return <T key={k} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" {...p} />;
      })}
    </svg>
  );
}
export const EL_ICON_NAMES = Object.keys(EL_ICONS);
