// Fırlatma veritabanının (firlatma_db.mjs) yükleri: GCAT nesne kataloglarından fırlatma başına yük kayıtları (alanların anlamı: js/payloads.js),
// fırlatmanın ana amacı ve yıl dosyaları (web/data/payloads/<yıl>.json).
import { dash, deg, dizin, num, ondaBir, tsv, vdate } from './firlatma_gcat.mjs';
import { evreDurumu, guncelDurum } from './firlatma_durum.mjs';

const NESNE = ['satcat', 'satcat100k', 'auxcat', 'ftocat'], AMAC = ['psatcat', 'psatcat100k', 'pauxcat', 'pftocat'];
export const KALABALIK = 12;                                               // bundan çok yüklü fırlatmada tek tek adlar aranmaz

// yük tabloları: ad → tsv. oku: firlatma_gcat.mjs gcatOkuyucu
export const tablolariOku = async (oku) => Object.fromEntries(await Promise.all([...NESNE, ...AMAC, 'currentcat', 'active'].map(async (k) => [k, tsv(await oku(k))])));

// tablo satırının alan okuyucusu: "-" ve satır yoksa ''
const alan = (tablo, satir) => (k) => (satir ? dash(tablo.get(satir, k)) : '');
const doluAlanlar = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
const kutle = (s) => { const v = num(s, 10); return v === null ? null : v / 10; };

// kuruluş kodu → [kısa ad, tam ad (kısa adla aynıysa ''), ülke]; ortak sahiplikte kısa adlar " / " ile
function sahipOkuyucu(orgs) {
  const orgBy = dizin(orgs, 'Code');
  const ad = (code) => {
    const g = alan(orgs, orgBy.get(code));
    return orgBy.has(code) ? [g('ShortName') || code, g('EName') || g('Name')] : [code.replace(/\?$/, ''), ''];
  };
  return (code, state) => {
    if (!code) return null;
    if (!orgBy.has(code)) return [code.split('/').map((k) => ad(k)[0]).join(' / '), '', state];
    const [s, n] = ad(code);
    return [s, n !== s ? n : '', state];
  };
}
// NORAD numarasının sahibi (fırlatma etiketi): ana katalogda JCAT'i S + numara olan nesne. Yardımcı katalogda başka fırlatmanın numarasını taşıyan kayıt GCAT'in yazım
// hatasıdır (ör. BETSU 1994-015: 23025 yerine 23205; Dier-11 2026-274: Proves-Taygeta'nın 101555'i): numara yazılmaz, yoksa "3B'de izle" yanlış uyduya giderdi
function noradSahipleri(kataloglar) {
  const sahip = new Map();
  for (const c of kataloglar) for (const r of c.rows) {
    const m = /^S0*(\d+)$/.exec(c.get(r, 'JCAT'));
    if (m) sahip.set(+m[1], c.get(r, 'Launch_Tag'));
  }
  return sahip;
}
function say(degerler) {
  const n = new Map();
  for (const x of degerler) n.set(x, (n.get(x) || 0) + 1);
  return n;
}

// yörünge: hâlâ Dünya yörüngesindeyse güncel, değilse ilk (nesne kataloğu) değerleri
function yorunge(g, guncel) {
  const pe = num(g('Perigee')), ap = num(g('Apogee')), inc = deg(g('Inc'));
  return { ...(pe !== null && ap !== null && { pe, ap, ...(guncel && { yg: 1 }) }), ...(inc !== null && { inc: ondaBir(inc) }) };
}
// nesne kataloğundaki ad ve öteki katalogların farklı adları
function yukAdlari(g, pg, cg) {
  const ad = g('Name') || g('PLName') || '?', amacAdi = pg('Name').startsWith('[') ? '' : pg('Name');
  const alt = [...new Set([g('PLName'), cg('Name'), amacAdi])].filter((x) => x && x !== ad && x !== '?');
  return { ad, ...(alt.length && { ad2: alt.slice(0, 3).join(' · ') }) };
}

// nesne kataloglarının listedeki fırlatmalara ait yükleri (Type P…): g alan okuyucusu, j JCAT, tg fırlatma etiketi, parca COSPAR adı
const yukNesneleri = (K, etiketler) => NESNE.flatMap((k) => {
  const c = K[k];
  return c.rows.filter((r) => c.get(r, 'Type')[0] === 'P' && etiketler.has(c.get(r, 'Launch_Tag')))
    .map((r) => ({ g: alan(c, r), j: c.get(r, 'JCAT'), tg: c.get(r, 'Launch_Tag'), parca: c.get(r, 'Piece') }));
});

// K: tablolar (ad → tsv), etiketler: listedeki fırlatmalar, wiki: firlatma_wiki.mjs eşlemesi. Dönüş: { by: etiket → yükler, n, nAct, nWiki }
export function yukleriKur(K, orgs, etiketler, wiki) {
  const amac = new Map(AMAC.flatMap((k) => K[k].rows.map((r) => [K[k].get(r, 'JCAT'), alan(K[k], r)])));
  const cur = K.currentcat, now = dizin(cur, 'JCAT'), active = dizin(K.active, 'JCAT'), sahip = noradSahipleri([K.satcat, K.satcat100k]), sahipOf = sahipOkuyucu(orgs);
  const items = yukNesneleri(K, etiketler);
  const pieceN = say(items.map((it) => it.parca));
  const norad = (s, tg) => (/^\d+$/.test(s) && (sahip.get(+s) ?? tg) === tg ? { n: +s } : {});
  const durum = (j, cr, evre) => {
    if (j[0] === 'F') return ['F'];
    return cr ? guncelDurum(cur.get(cr, 'ExpandedStatus')) : evreDurumu(evre);
  };
  const madde = (o) => (o.n && wiki.byN.get(o.n)) || (pieceN.get(o.p) === 1 && wiki.byC.get(o.p)) || wiki.old.get(o.p + '|' + o.ad);

  const by = new Map();
  let nAct = 0, nWiki = 0;
  for (const { g, j, tg } of items) {
    const pg = amac.get(j) || alan(), cr = now.get(j), cg = alan(cur, cr), [st, sb] = durum(j, cr, g('Status')), etkin = active.has(j);
    const sonGun = st !== 'O' && vdate((cr ? cg : g)('DDate')), te = pg('TOp'), yorungede = cr && ['O', 'A', 'K'].includes(st);
    const o = {
      p: g('Piece'), ...norad(g('Satcat'), tg), ...yukAdlari(g, pg, cg),
      ...doluAlanlar({ k: pg('Category').replace(/\*/g, ''), d: pg('Discipline').replace(/\*/g, ''), pr: pg('Program'), s: pg('Class') }),
      o: sahipOf(g('Owner'), g('State')), ...doluAlanlar({ kg: kutle(g('Mass')) }), st, ...doluAlanlar({ sb, sd: sonGun, ak: etkin ? 1 : 0 }),
      ...yorunge(yorungede ? cg : g, yorungede), ...(te && te !== '*' && !etkin && { te: vdate(te) }),
      ...doluAlanlar({ r: ['F', 'N'].includes(pg('Result')) && pg('Result'), c: pg('Comment') }),
    };
    const w = madde(o);
    if (w) nWiki++;
    if (etkin) nAct++;
    Object.assign(o, doluAlanlar({ we: w?.we, wt: w?.wt }), { _j: j });
    if (!by.has(tg)) by.set(tg, []);
    by.get(tg).push(o);
  }
  for (const list of by.values()) duzenle(list);
  return { by, n: items.length, nAct, nWiki };
}

// sıra: standart katalog (NORAD sırası, genelde A, B, C…), sonra yardımcı ve yörüngeye ulaşamayanlar
const rank = (o) => ({ S: 0, A: 1, F: 2 }[o._j[0]] ?? 3) * 1e7 + (+o._j.slice(1) || 0);
function duzenle(list) {
  list.sort((a, b) => rank(a) - rank(b));
  if (list.length > KALABALIK) for (const o of list) delete o.ad2;          // kalabalık takımyıldız fırlatmalarında öteki adlar (Starlink-32713…) gereksiz
}

// ana yükün amacı: en ağır yükün ilk kategorisi (COM, SCI, SS…); amacı bilinen yük yoksa ''
export function anaAmac(list) {
  const heavy = list.filter((o) => o.k).sort((a, b) => (b.kg || 0) - (a.kg || 0))[0];
  return heavy ? heavy.k.split('/')[0].replace('?', '') : '';
}

// yıl dosyaları (yıl sırasında): yıl → { org: sahip tablosu, L: etiket → yükler (o: sahibin sırası) }
export function yilDosyalari(by, yearOf) {
  const years = new Map();
  for (const [tg, list] of by) {
    const y = yearOf.get(tg);
    if (!years.has(y)) years.set(y, { org: [], at: new Map(), L: {} });
    const { org, at, L } = years.get(y);
    L[tg] = list.map(({ _j, o: own, ...rest }) => {
      if (!own) return rest;
      const key = own.join('|');
      if (!at.has(key)) { at.set(key, org.length); org.push(own); }
      return { ...rest, o: at.get(key) };
    });
  }
  return [...years].sort((a, b) => a[0] - b[0]).map(([y, { org, L }]) => [y, { org, L }]);
}
