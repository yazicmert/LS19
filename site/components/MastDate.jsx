'use client';
// künyedeki tarih: basınca takvim günü ↔ Değiştirilmiş Jülyen Tarihi (MJD). Başlıktaki ve kayınca çubukta görünen tarih aynı seçimi paylaşır;
// seçim sayfa değiştirince de sürer (bellekte tutulur, depolamaya yazılmaz).
import { useSyncExternalStore } from 'react';

let jul = false;
const subs = new Set();
const sub = (f) => { subs.add(f); return () => subs.delete(f); };
const flip = () => { jul = !jul; subs.forEach((f) => f()); };

export default function MastDate({ day, mjd, toMjd, toDay }) {
  const on = useSyncExternalStore(sub, () => jul, () => false), txt = on ? `MJD ${mjd}` : day, hint = on ? toDay : toMjd;
  return <button type="button" className="mast__date" onClick={flip} title={hint} aria-label={`${txt}. ${hint}`}>{txt}</button>;
}
