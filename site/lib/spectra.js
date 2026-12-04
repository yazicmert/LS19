// asteroit yansıma spektrumları (Mahlke, Carry & Mattei 2022; scripts/tayflar.mjs üretir): numaralı cisimler numarasıyla, numarasızlar
// tasarımıyla aranır. Dönen nesne: ızgara (µm) ve göreli yansıtırlık dizileri (eksik noktalar null), normalleştirme dalga boyu, sınıf, künye.
import DATA from '@/data/spectra.json';

export const SPEC_SOURCE = DATA.source;
export function spectrumOf(o) {
  if (!o) return null;
  const key = o.number != null ? String(o.number) : o.des ? String(o.des) : null, s = key ? DATA.objects[key] : null;
  if (!s) return null;
  const w = DATA.grid.slice(s.i0, s.i0 + s.r.length);
  return { w, r: s.r, norm: s.norm, cls: s.cls, survey: s.survey, nirOnly: w[0] > 0.6 };
}
