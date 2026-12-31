// asteroit yansıma spektrumları (Mahlke, Carry & Mattei 2022; scripts/tayflar.mjs üretir): numaralı cisimler numarasıyla, numarasızlar
// tasarımıyla aranır. Dönen nesne: ızgara (µm) ve göreli yansıtırlık dizileri (eksik noktalar null), normalleştirme dalga boyu, sınıf, künye.
import DATA from '@/data/spectra.json';
import MOON from '@/data/moon-spectra.json';

export const SPEC_SOURCE = DATA.source;
// Veri kümesinden sonra numara almış cisim orada eski geçici gösterimiyle durur: öbür gösterimlere (altDes) de bakılır.
export function spectrumOf(o) {
  if (!o) return null;
  const key = [o.number, o.des, ...(o.altDes || [])].find((k) => k != null && Object.hasOwn(DATA.objects, String(k)));
  if (key == null) return null;
  const s = DATA.objects[String(key)];
  const w = DATA.grid.slice(s.i0, s.i0 + s.r.length);
  const dolu = w.filter((_, k) => s.r[k] != null);                           // ölçümü olan ilk ve son dalga boyu (grafiğin sözlü anlatımı)
  return { w, r: s.r, range: [dolu[0], dolu.at(-1)], norm: s.norm, cls: s.cls, survey: s.survey, nirOnly: w[0] > 0.6 };
}
// Satürn'ün beş uydusu (Filacchione ve ark. 2022, Cassini VIMS; scripts/uydu_tayflari.mjs): kendi dalga boyları, ölçüm belirsizliği (err) ve
// normalleştirme noktasındaki albedo ile; başka uyduda null
export function moonSpectrumOf(planet, moon) {
  const s = planet === 'saturn' && Object.hasOwn(MOON.objects, moon) ? MOON.objects[moon] : null;
  return s && { w: MOON.w, r: s.r, err: s.s, range: [MOON.w[0], MOON.w.at(-1)], norm: MOON.norm, albedo: s.albedo };
}
