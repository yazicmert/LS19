// asteroit yansıma spektrumları (Mahlke, Carry & Mattei 2022; scripts/tayflar.mjs üretir): numaralı cisimler numarasıyla, numarasızlar
// tasarımıyla aranır. Dönen nesne: ızgara (µm) ve göreli yansıtırlık dizileri (eksik noktalar null), normalleştirme dalga boyu, sınıf, künye.
import DATA from '@/data/spectra.json';

export const SPEC_SOURCE = DATA.source;
// Veri kümesinden sonra numara almış cisim orada eski geçici gösterimiyle durur: öbür gösterimlere (altDes) de bakılır.
export function spectrumOf(o) {
  if (!o) return null;
  const key = [o.number, o.des, ...(o.altDes || [])].find((k) => k != null && Object.hasOwn(DATA.objects, String(k)));
  if (key == null) return null;
  const s = DATA.objects[String(key)];
  const w = DATA.grid.slice(s.i0, s.i0 + s.r.length);
  return { w, r: s.r, norm: s.norm, cls: s.cls, survey: s.survey, nirOnly: w[0] > 0.6 };
}
