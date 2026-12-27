// Fırlatma veritabanının (firlatma_db.mjs) yük durumu: GCAT'in durum metni → [kod, gökcismi ya da bağlı olduğu araç]; arayüz çevirir (js/payloads.js STATUS)
const gokcismi = (ad) => (ad === 'lunar' ? 'Luna' : ad);

const TAM = { 'In Earth orbit': 'O', 'In solar orbit': 'H', Lost: 'X', Exploded: 'E', 'Crashed on Earth': 'C', 'Targeted suborbital reentry': 'B' };
// ilk eşleşen geçerli
const KALIP = [
  [/^Attached to [ADST]\d+\s*(?:\/[ADST]\d+)?\s*(.*)$/, (m) => ['A', m[1]]],
  [/^Docked with [ADST]\d+\s*(?:\/[ADST]\d+)?\s*(.*)$/, (m) => ['K', m[1]]],
  [/^Reentered/, () => ['R']],
  [/^Deorbited/, () => ['D']],
  [/^Landed (?:on Earth|attached|inside)/, () => ['L']],
  [/^In (.+?) orbit$/, (m) => ['Y', gokcismi(m[1])]],
  [/^Impacted (.+)$/, (m) => ['I', m[1]]],
  [/^Impact attached/, () => ['I']],
  [/^(?:On (.+?), inactive|Landed on (.+))$/, (m) => ['S', m[1] || m[2]]],
  [/^Operating on (.+?) surface$/, (m) => ['W', gokcismi(m[1])]],
  [/^(?:Launched from|Reflown)/, () => ['T']],
];
// güncel katalog (ExpandedStatus)
export function guncelDurum(x) {
  if (TAM[x]) return [TAM[x]];
  for (const [re, durum] of KALIP) {
    const m = re.exec(x);
    if (m) return durum(m);
  }
  return ['?', x];
}

// güncel katalogda olmayanlar için nesne kataloğunun evre durumu (yaklaşık)
const PHASE = { O: 'O', OX: 'X', AO: 'A', R: 'R', AR: 'R', 'AR IN': 'R', D: 'D', L: 'L', AL: 'L', 'AL IN': 'L', E: 'E', S: 'B', F: 'F', AF: 'F', DK: 'K', DSO: 'H', DSA: 'H' };
export const evreDurumu = (evre) => (PHASE[evre] ? [PHASE[evre]] : ['?', evre]);
