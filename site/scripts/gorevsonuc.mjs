// GCAT'ten görev sonuçları (gezegenler.mjs kullanır; ağ yok, Node'da sınanır: site/test/test_gezegen.mjs): bir dünyaya giden fırlatmalar, orada ne
// oldukları, en yakın geçiş ve yörünge. Kaynak: lprcat (etki alanı olayları) ve landercat (iniş ve çarpmalar).
//   landercat durum harfleri (planet4589.org/space/gcat/web/cat/landercols.html): F yakınına ulaşamadı, I çarptı/yok oldu, L indi ve çalıştı,
//   O inmeden yanından geçti, R yörüngesi bozulup düştü; ikinci harf C "iniş aracının yükü" demektir (gezici, giysi, yükselme aracı), "çalışıyor" değil.
//   Hâlâ çalışan: çalışmanın bittiği tarih (OffDate) yıldız.
import { closedEvents, isPass } from './yolkesit.mjs';

export const txt = (v) => { const s = String(v ?? '').trim(); return s && s !== '-' ? s : null; };
// GCAT sayıları: yükseklikler km ("-", "Inf" ya da boş → null; eksi uzak nokta = hiperbolik yörünge)
export const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[?~]/g, '')); return Number.isFinite(n) ? n : null; };
export const km = (v) => (/inf/i.test(String(v)) ? null : num(v));
// fırlatmanın parçaları aynı uluslararası tanıtıcı tabanını taşır: '2020-052A' → '2020-052'; eski biçim '1962 A RHO 1' → '1962 A RHO' (sondaki parça no.)
export const pieceBase = (p) => { const s = String(p || '').trim(), m = /^\d{4}-\d{3}/.exec(s); if (m) return m[0]; const t = s.split(/\s+/); if (t.length > 2 && /^\d+$/.test(t[t.length - 1])) t.pop(); return t.join(' ') || null; };
export const isPayload = (r) => /^P/.test(String(r.Type || '').trim());

// GCAT parça adı verir ("LM 5 DS", "SA Veneri-4"); sayfada görevin adı. main: puanlama başka parçayı seçerse görevin asıl aracı
export const MISSION = {
  '1961 GAM': { name: 'Venera-1' }, '1962 B NU': { name: 'Mars-1' }, '1964-016': { name: 'Zond-1' }, '1965-044': { name: 'Luna-6' }, '1966-073': { name: 'Lunar Orbiter 1' },
  '1969-043': { name: 'Apollo 10' }, '1969-059': { name: 'Apollo 11' }, '1969-099': { name: 'Apollo 12' }, '1970-029': { name: 'Apollo 13' },
  '1971-008': { name: 'Apollo 14' }, '1971-063': { name: 'Apollo 15' }, '1972-031': { name: 'Apollo 16' }, '1972-096': { name: 'Apollo 17' },
  '1975-075': { name: 'Viking 1' }, '1975-083': { name: 'Viking 2' }, '1978-078': { name: 'Pioneer Venus Multiprobe', main: /multiprobe|bus/i },
  '1989-084': { name: 'Galileo', main: /^Galileo$/ }, '1994-004': { name: 'Clementine' }, '1996-068': { name: 'Mars Pathfinder' }, '1997-061': { name: 'Cassini', main: /^Cassini$/ }, '1997-086': { name: 'AsiaSat 3 (HGS-1)' },
  '2003-027': { name: 'Mars Exploration Rover Spirit' }, '2003-032': { name: 'Mars Exploration Rover Opportunity' }, '2006-047': { name: 'STEREO', twin: true }, '2007-004': { name: 'THEMIS / ARTEMIS' },
  '2011-046': { name: 'GRAIL' }, '2018-042': { name: 'InSight' }, '2018-045': { name: 'Queqiao', main: /Queqiao/i }, '2018-080': { name: 'BepiColombo' }, '2019-009': { name: 'Beresheet' },
  '2020-047': { name: 'Emirates Mars Mission (Hope)' }, '2020-049': { name: 'Tianwen-1' }, '2020-087': { name: 'Chang\'e-5' }, '2024-083': { name: 'Chang\'e-6' },
  '2023-098': { name: 'Chandrayaan-3', main: /Vikram/ }, '2025-038': { name: 'IM-2' },
};
// adlandırma eşlemesi yoksa: Deep Impact'in geçiş aracı "DIF"; Sovyet "otomatik istasyon"/iniş aracı ekleri atılır (ALS Luna-9, Luna-16 KT (E-8-5 No. 406))
export const cleanName = (n) => (n === 'DIF' ? 'Deep Impact' : n.replace(/^(AMS|ALS) /, '').replace(/ (KT|SA|ALS|DAS|MAS 1)(?= \(|$)/, '').replace(/^(Luna-\d+|Lunokhod-\d+) \(E-.*\)$/, '$1').replace(/^E-\S+ No\.? ?\d+ \((Luna-\d+)\)$/, '$1'));

// GCAT'in olay kodlarından çıkmayan sonuçlar. NSSDCA zaman çizelgeleri (nssdc.gsfc.nasa.gov/planetary/chronology_venus.html, chronology_mars.html,
// lunar/lunartimeline.html): "Flyby (Contact Lost)" → silent; "Flyby (Attempted … Orbiter)" → noOrbit; "Attempted Mars Orbiter (Contact Lost)" → lost
export const SONUC = {
  '1961 GAM|Venus': ['silent'], '1964-016|Venus': ['silent'], '1965-091|Venus': ['silent'], '1962 B NU|Mars': ['silent'], '1964-078|Mars': ['silent'],
  '1973-047|Mars': ['noOrbit'], '1998-041|Mars': ['noOrbit'], '1966-058|Luna': ['noOrbit'], '1988-058|Mars': ['missed'], '1973-053|Mars': ['missed'], '1992-063|Mars': ['lost'],
};

const LANDER = /^(L|LA|LP|LI|LR|RO)$/, ROVER = /^(RO|LR)$/, OK = /^L/, GONE = /^[IR]/;
// görevde sayılmayan kayıtlar: roket kademesi, kargo, yükselme aracı, astronot giysisi
const EXTRA = /^(R|C|AV|H)$/;
// gezici hiç bırakılmadı ya da yüzeyde çalışmadı (PROP-M, Minerva, IM-2'nin gezicileri): gezici sayılmaz
export const idle = (l) => ROVER.test(l.type || '') && OK.test(l.status || '') && (!l.dur || /not deployed/i.test(l.note || '')) && !l.active;
// iniş kaydının sonucu
export function landKind(l, orbited) {
  const s = l.status || '', t = l.type || '', note = l.note || '';
  if (EXTRA.test(t)) return null;
  if (s[0] === 'O') return 'missed';
  if (s[0] === 'F') return 'failed';
  // atmosferde ezilene ya da yere varana dek veri gönderen Venüs sondaları "I" ile kayıtlı; Mars-6 "L" ama bağlantı inişte kesildi
  if (/crushed during descent|LOS at touchdown/i.test(note)) return 'probe';
  if (/contact lost on landing/i.test(note)) return 'landFail';
  if (/^(P|AX)$/.test(t)) return 'probe';
  if (OK.test(s)) return ROVER.test(t) ? (idle(l) ? null : 'rover') : t === 'O' || t === 'I' ? null : 'landed';
  if (GONE.test(s)) return LANDER.test(t) ? 'landFail' : t === 'I' || orbited ? 'impact' : 'lost';
  return null;
}
const ORDER = ['orbit', 'rover', 'landed', 'impact', 'probe', 'landFail', 'lost', 'missed', 'failed', 'flyby', 'silent', 'noOrbit'];
// parça adı değil araç adı olanlar ("Ne oldu" etiketinde gösterilir): Sovyet iniş aracı kısaltmaları ve Ay modülü parçaları dışında
const NAMED = (n) => n && !/^(SA|KT|AZ|LM|MAS|Spuskaemiy|AMS|ALS|PROP|Ranger Capsule)\b|\b(DS|KT|Memorial Station|Descent stage)\b/i.test(n);

// en yakın geçiş ve yörünge: ana aracın kendi olaylarından (names: GCAT'teki bütün adları; ISEE 3 sonradan ICE); orada geçişi ya da kapalı yörüngesi yoksa
// öteki parçalardan (Viking 1'de yörünge aracının). Yakın noktası yüzeyin altında olan evre iniş ya da çarpma yoludur, yörünge değil
export function encounter(events, names, at = events[0] && events[0].at) {
  const ev = events.filter((e) => e.at === at && !e.plan), own = ev.filter((e) => names.includes(e.who)), fly = (own.length ? own : ev).filter(isPass);
  const last = (list) => closedEvents(list, at, null).filter((e) => e.peri == null || e.peri > 0).pop(), o = last(own) || (own.some(isPass) ? null : last(ev));
  return { close: fly.length ? Math.min(...fly.map((e) => e.peri)) || null : null, orb: o ? { peri: o.peri, apo: o.apo, inc: o.inc, d: o.d } : null };
}

// lpr, land: çözümlenmiş GCAT satırları; iso: GCAT tarihi → YYYY-AA-GG; updated: kataloğun güncellendiği gün (sonrası planlanan olay)
export function gorevler({ lpr, land, iso, orgName = (x) => [x], updated }) {
  const event = (r) => { const d = iso(r.SDate); return d ? { d, s: txt(r.Status), who: txt(r.Name), end: iso(r.DDate), peri: km(r.Perigee), apo: km(r.Apogee), inc: num(r.Inc), ...(updated && d >= updated ? { plan: true } : {}) } : null; };
  // iniş kaydı: hâlâ çalışanın süresi GCAT'te seyrek yenilenir, iniş gününden kataloğun gününe hesaplanır
  const landing = (l) => {
    const active = /^\*/.test(String(l.OffDate || '').trim()), landed = iso(l.LandDate), type = txt(l.LType), note = txt(l.Comment), name = txt(l.Name);
    const dur = active && landed && updated ? Math.round((Date.parse(updated) - Date.parse(landed)) / 864e5) : +l.Dur || null;
    const x = { name: type === 'H' && note ? `${name} (${note})` : name, type, status: txt(l.Status), landed, off: active ? null : iso(l.OffDate), dur, ...(active ? { active: true } : {}), site: txt(l.LSite), lat: num(l.Lat), lon: num(l.Lon), note };
    return idle(x) ? { ...x, idle: true } : x;
  };
  function missionsFor(world, byMass = false) {   // byMass: ana araç en ağır parça (küçük cisimlerde iniş aracı ve küp uydular küçük)
    if (!world) return [];
    const byTag = new Map(), ownerOf = new Map();
    for (const r of lpr) {
      if (txt(r.Primary) !== world || !isPayload(r)) continue;
      const tag = pieceBase(r.Piece) || txt(r.JCAT), m = byTag.get(tag) || { tag, launch: iso(r.LDate), parts: new Map(), events: [], landings: [] };
      const sub = String(r.Type || '').trim()[1] === 'X', name = txt(r.Name), e = event(r);
      if (!m.parts.has(name)) m.parts.set(name, { name, sub, jcat: txt(r.JCAT), mass: num(r.Mass) || 0 });
      if (e) m.events.push({ ...e, at: world });
      ownerOf.set(tag, ownerOf.get(tag) || txt(r.Owner)); byTag.set(tag, m);
    }
    for (const l of land) {
      if (txt(l.World) !== world) continue;
      const jc = txt(l.JCAT), base = pieceBase(l.Piece), m = byTag.get(base) || [...byTag.values()].find((x) => [...x.parts.values()].some((p) => p.jcat === jc)), rec = landing(l);
      if (m) m.landings.push(rec);
      else if (!/^(C|R|AV|H)$/.test(rec.type || '')) { const tag = base || `L:${jc}`; byTag.set(tag, { tag, launch: iso(l.LaunchDate), parts: new Map([[rec.name, { name: rec.name, sub: false, jcat: jc }]]), events: [], landings: [rec] }); ownerOf.set(tag, txt(l.Owner)); }
    }
    // not: Ay'dan kalkan yükselme araçları (Chang'e-5/6 Shangsheng Qi) farklı tanıtıcı taşır; ayrı görev olarak listelenmez
    return [...byTag.values()].map((m) => {
      const parts = [...m.parts.values()], X = MISSION[m.tag] || {}, done = m.events.filter((e) => !e.plan);
      // ana araç (puanla): iniş aracı +3, yörüngeye giren +2, ana yük +1; iniş kapsülü, ısı kalkanı, seyir kademesi ve eşlikçi küp uydu −5
      // iniş aracı yalnız başarılıysa öne çıkar (Mars Express + düşen Beagle 2: görevin adı Mars Express)
      const landerN = new Set(m.landings.filter((x) => LANDER.test(x.type || '') && OK.test(x.status || '')).map((x) => x.name)), orbN = new Set(done.filter((e) => e.s === 'O' || e.s === 'OI').map((e) => e.who));
      const score = (p) => (landerN.has(p.name) ? 3 : 0) + (orbN.has(p.name) ? 2 : 0) + (p.sub ? 0 : 1) - (/^(SA |Spuskaemiy|Teplozashch|MarCO)|Capsule|Cruise|Stage|cap$|Aft Cover|despin|Deceleration/i.test(p.name) ? 5 : 0);
      const main = (X.main && parts.find((p) => X.main.test(p.name))) || [...parts].sort((a, b) => (byMass ? b.mass - a.mass : 0) || score(b) - score(a))[0];
      // ne oldu: tür → onu yapan araçlar
      const by = new Map(), add = (k, who) => { if (!by.has(k)) by.set(k, new Set()); by.get(k).add(who); };
      // EO + kapalı yörünge: bir süre dolandı, sonra ayrıldı (Rosetta 67P'de)
      for (const e of done) if (e.s === 'O' || e.s === 'OI' || (e.s === 'EO' && e.apo > 0)) add('orbit', e.who);
      const same = (a, b) => { const x = cleanName(a), y = cleanName(b); return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `); };
      for (const l of m.landings) { const k = landKind(l, by.has('orbit')); if (k) add(k, l.name); }
      // "ulaşamadı" yalnız başka hiçbir şey olmadıysa; etki alanından geçtiyse ıskalamıştır (Luna-1)
      if (by.has('failed')) { const f = by.get('failed'); by.delete('failed'); if (!by.size) by.set(done.length ? 'missed' : 'failed', f); }
      if (!by.size && done.some((e) => e.s === 'R' || e.s === 'D')) add('lost', main.name);
      if (!by.size) add('flyby', main.name);
      const fix = SONUC[`${m.tag}|${world}`]; if (fix) { by.clear(); for (const k of fix) by.set(k, new Set([main.name])); }
      const name = X.name || cleanName(main.name), names = X.twin ? parts.map((p) => p.name) : parts.filter((p) => p === main || (p.jcat && p.jcat === main.jcat)).map((p) => p.name);
      const kinds = ORDER.filter((k) => by.has(k)), who = {};
      // sonuç ana aracın değilse yapanın adı (LRO'yla giden LCROSS'un çarpması LRO'nun sanılmasın)
      for (const k of kinds) if (![...by.get(k)].some((n) => names.includes(n) || same(n, main.name))) { const n = [...by.get(k)].filter(NAMED); if (n.length) who[k] = n.slice(0, 2).join(', ') + (n.length > 2 ? '…' : ''); }
      const ev = m.events.sort((a, b) => (a.d < b.d ? -1 : 1)), arrive = ev.length ? ev[0].d : (m.landings[0] && m.landings[0].landed) || null;
      const others = parts.map((p) => p.name).filter((n) => n !== main.name || cleanName(n) !== name);
      return {
        tag: m.tag, tags: [m.tag], name, main: main.name, ...encounter(m.events, names, world), parts: others.map((n) => n.replace(/^AMS /, '')).slice(0, 12), owner: orgName(ownerOf.get(m.tag)), launch: m.launch, arrive, kinds,
        ...(Object.keys(who).length ? { who } : {}), inOrbit: done.some((e) => e.s === 'O' && !e.end),
        // parçalar (ısı kalkanı, roket kademesi) sayfada kullanılmaz; atılır ki 12 sınırı ana aracı kesmesin
        landings: m.landings.filter((x) => !/^(C|R)$/.test(x.type || '')).slice(0, 12),
      };
    }).filter((m) => m.launch && !/Shangsheng Qi|ascent stage/i.test(m.main)).reduce((acc, m) => {
      const o = acc.find((x) => x.main === m.main);                     // aynı araçlı ikinci grup (Ay'dan kalkış: yeni tanıtıcı) birincisine katılır
      if (!o) return [...acc, m];
      o.parts = [...new Set([...o.parts, ...m.parts])]; o.tags = [...o.tags, m.tag]; o.landings = [...o.landings, ...m.landings].slice(0, 12); o.inOrbit = o.inOrbit || m.inOrbit;
      return acc;
    }, []).sort((a, b) => (a.launch < b.launch ? -1 : a.launch > b.launch ? 1 : 0));
  }
  return { missionsFor, event, landing };
}
// Horizons yolundan (site/public/yol) sonraki yörünge: GCAT çoğu yörünge aracında ilk yakalanma yörüngesini tutar (MRO 278 × 44 568 km; bugün ~240 × 305).
// Son kesitin merkeze en yakın ve en uzak noktası; kayıtlı yörüngeden belirgin farklıysa döner. Yakın
// noktanın çevresi seyrek örneklenmişse (Juno: 115 dakikada bir) en yakın mesafe okunamaz: null
export function laterOrbit(seg, R, orb) {
  const s = (seg || []).filter((x) => x.kind === 'science').pop(); if (!s || !orb) return null;
  let lo = Infinity, hi = 0, j = 0; const at = (i) => s.p.slice(3 * i, 3 * i + 3), n = s.p.length / 3;
  for (let i = 0; i < n; i++) { const r = Math.hypot(...at(i)); if (r < lo) { lo = r; j = i; } hi = Math.max(hi, r); }
  const a = at(Math.max(0, j - 1)), b = at(Math.min(n - 1, j + 1)), cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
  if (cos < 0.2) return null;
  const peri = Math.round((lo - 1) * R), apo = Math.round((hi - 1) * R), far = (a, b) => Math.abs(a - b) > 0.15 * (R + b);
  return far(peri, orb.peri) || far(apo, orb.apo) ? { peri, apo, d: s.t0.slice(0, 10) } : null;
}
