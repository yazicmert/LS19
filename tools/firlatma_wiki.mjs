// Fırlatma veritabanının (firlatma_db.mjs) Vikipedi eşlemesi. Wikidata: NORAD (P377) ya da COSPAR (P247) numarası olan ve Vikipedi maddesi bulunan nesneler
// (Wikidata CC0; madde metinleri çalışırken Vikipedi'den). Wikidata'ya ulaşılamazsa var olan yük dosyalarındaki eşleme korunur.
import fs from 'fs';
import { UA } from './firlatma_gcat.mjs';

const SORGU = 'SELECT ?c ?n ?en ?tr WHERE { { ?i wdt:P247 ?c . } UNION { ?i wdt:P377 ?n . } OPTIONAL { ?i wdt:P247 ?c . } OPTIONAL { ?i wdt:P377 ?n . } ' +
  'OPTIONAL { ?en schema:about ?i ; schema:isPartOf <https://en.wikipedia.org/> . } OPTIONAL { ?tr schema:about ?i ; schema:isPartOf <https://tr.wikipedia.org/> . } FILTER(BOUND(?en) || BOUND(?tr)) }';

const wikiTitle = (u) => decodeURIComponent(u.split('/wiki/')[1] || '').replace(/_/g, ' ');

async function sparqlYaniti(wdFile) {
  if (wdFile) return JSON.parse(fs.readFileSync(wdFile, 'utf8'));
  const r = await fetch('https://query.wikidata.org/sparql?query=' + encodeURIComponent(SORGU), { headers: { ...UA, Accept: 'application/sparql-results+json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// SPARQL yanıtı → NORAD ve COSPAR dizinleri; aynı numaranın satırları birleştirilir
function yanittan(json) {
  const byN = new Map(), byC = new Map(), add = (m, k, t) => m.set(k, { ...m.get(k), ...t });
  for (const { c, n, en, tr } of json.results.bindings) {
    const t = { ...(en && { we: wikiTitle(en.value) }), ...(tr && { wt: wikiTitle(tr.value) }) };
    if (n && /^\d+$/.test(n.value)) add(byN, +n.value, t);
    if (c && /^\d{4}-\d{3}[A-Z]*$/.test(c.value)) add(byC, c.value, t);
  }
  return { byN, byC, old: new Map(), note: 'Wikidata ' + new Date().toISOString().slice(0, 10) };
}

// var olan yük dosyalarındaki eşleme ("COSPAR|ad" → maddeler)
function eskiDosyalardan(pdir) {
  const old = new Map();
  let note = null;
  for (const f of fs.existsSync(pdir) ? fs.readdirSync(pdir) : []) {
    if (!/^\d{4}\.json$/.test(f)) continue;
    const d = JSON.parse(fs.readFileSync(new URL(f, pdir), 'utf8'));
    for (const p of Object.values(d.L).flat()) if (p.we || p.wt) old.set(p.p + '|' + p.ad, { we: p.we, wt: p.wt });
    note = d.meta?.wiki || note;
  }
  return { byN: new Map(), byC: new Map(), old, note: note || 'Vikipedi eşlemesi yok' };
}

// pdir: yük dosyalarının klasörü (URL), wdFile: önceden indirilmiş SPARQL yanıtı (yoksa Wikidata'dan). Dönüş: { byN, byC, old, note }
export async function wikiEslemesi(pdir, wdFile) {
  let json = null;
  try { json = await sparqlYaniti(wdFile); } catch (e) { console.warn(`Wikidata alınamadı (${e.message}); var olan yük dosyalarındaki eşleme korunur`); }
  return json ? yanittan(json) : eskiDosyalardan(pdir);
}
