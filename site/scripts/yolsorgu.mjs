// görev yollarının Horizons sorguları (yollar.mjs kullanır): araç listesi, aracın cisme göre konumu, Güneş'in cisme göre konumu
import { hasTable, vecRows } from './horizons.mjs';

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const hzDate = (s) => { const m = /(\d{4})-([A-Z]{3})-(\d{2}) (\d{2}):(\d{2})/.exec(s); return m ? Date.UTC(+m[1], MON.indexOf(m[2]), +m[3], +m[4], +m[5]) : null; };
const fmt = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
export const span = (t0, t1, n) => ({ START_TIME: `'${fmt(t0)}'`, STOP_TIME: `'${fmt(t1)}'`, STEP_SIZE: `'${n}'` });
const NO_CENTER = /Cannot find central body/, STAGE = /stage|centaur|booster/i, SUN = 10, MIN = 60_000;

export function queries(hz, { CODE, isSmall, planeOf, smallCmd }) {
  const vecTable = (cmd, center, place, when) => hz({ COMMAND: `'${cmd}'`, CENTER: `'500@${center}'`, EPHEM_TYPE: 'VECTORS', VEC_TABLE: "'1'", CSV_FORMAT: 'YES', OUT_UNITS: "'KM-S'", REF_PLANE: planeOf(place), ...when });
  // cisim merkez olarak tanımlı değilse: Güneş merkezli iki vektörün farkı. diff işareti: en yakın nokta sonra GCAT'e göre düzeltilir
  async function sunCentred(id, body, place, when) {
    const a = await vecTable(id, SUN, place, when), b = await vecTable(body, SUN, place, when);
    if (!hasTable(a) || !hasTable(b)) return null;
    const A = vecRows(a), B = vecRows(b); if (A.length !== B.length) return null;
    return Object.assign(A.map((q, i) => ({ t: q.t, x: q.x - B[i].x, y: q.y - B[i].y, z: q.z - B[i].z })), { diff: true });
  }
  return {
    // Horizons'un uzay aracı listesi: COSPAR parça kimliği → { id, name }
    async spacecraft() {
      const t = await hz({ COMMAND: "'MB'", MAKE_EPHEM: 'NO' }, { table: false }), map = new Map();
      for (const l of t.split('\n')) { const id = /^\s*(-\d+)\s+(.*?)\s{2,}/.exec(l), p = /(\d{4}-\d{3}[A-Z]+)/.exec(l); if (id && p && !map.has(p[1])) map.set(p[1], { id: id[1], name: id[2] }); }
      if (map.size < 50) throw new Error(`Horizons uzay aracı listesi okunamadı (${map.size} satır)`);
      return map;
    },
    // aracın konumu: [{ t (ms), x, y, z (km) }]; kapsama dışına taşan aralık Horizons'un bildirdiği sınıra kırpılır. Yanıt bozuksa hata (çağıran
    // önceki dosyayı korur); null yalnız "bu aralıkta ya da merkezde yok" demektir. body: merkez tanımsızsa farkı alınacak cismin komutu
    async vectors(id, place, t0, t1, n = 1500, body = null) {
      for (let k = 0; k < 3 && t1 > t0; k++) {
        const when = span(t0, t1, n), res = await vecTable(id, CODE[place], place, when);
        const before = /No ephemeris for target .* prior to A\.D\. (\S+ \S+)/.exec(res), after = /No ephemeris for target .* after A\.D\. (\S+ \S+)/.exec(res);
        if (before) t0 = hzDate(before[1]) + MIN;
        else if (after) t1 = hzDate(after[1]) - MIN;
        else if (NO_CENTER.test(res)) return body ? sunCentred(id, body, place, when) : null;
        else return hasTable(res) ? vecRows(res) : null;
      }
      return null;
    },
    // Güneş'in cisme göre konumu. Horizons kimi cismi merkez olarak tanımaz: küçük cisimde cismin Güneş merkezli vektörünün tersi (aynı çerçeve:
    // ekliptik), uyduda gezegenininki (fark milyarda birkaç)
    async sunFrom(place, when) {
      const v = await vecTable(SUN, CODE[place], place, when);
      if (!NO_CENTER.test(v)) return vecRows(v);
      if (isSmall(place)) return vecRows(await vecTable(smallCmd(place), SUN, place, when)).map((p) => ({ t: p.t, x: -p.x, y: -p.y, z: -p.z }));
      return vecRows(await vecTable(SUN, CODE[place.split('/')[0]], place, when));
    },
  };
}

// aracın Horizons kimlikleri, denenecek sırayla: yerdeki iniş aracının kendisi (ör. Huygens Titan'da; ana araçla aynı adlı olan önce), sonra ana
// araç, sonra öteki parçalar. Roket kademeleri dışarıda (MSL "Descent stage" adı "MSL Centaur Stage"e gitmesin)
export function idsFor(c, place, list) {
  const out = [], add = (id, name = null) => { if (!out.some((o) => o.id === id)) out.push({ id, name }); };
  const lands = c.landings.filter((l) => l.at === place && /^(L|LA|LP|P|RO|LR)$/.test(l.type || '') && !STAGE.test(l.name || '')).sort((a, b) => (b.name === c.main) - (a.name === c.main));
  for (const l of lands) {
    const w = (l.name || '').toLowerCase().split(' ')[0]; if (w.length < 3) continue;
    const m = [...list].find(([p, v]) => p.startsWith(c.tags[0]) && v.name.toLowerCase().includes(w) && !STAGE.test(v.name));
    if (m) add(m[1].id, l.name);
  }
  for (const p of [...c.nssdc, ...c.parts.map((x) => x.piece)]) { const v = list.get(p); if (v && !STAGE.test(v.name)) add(v.id); }
  return out;
}
