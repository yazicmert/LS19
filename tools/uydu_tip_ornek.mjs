// Tek tek çizilen her uydu modeli (site/lib/uydu/) için, modelin kendisine gittiği bir uydunun kaydı: web/test/fixtures/tip_ornek.json
// Test bu örneklere bakar: güncel katalogda (site/data/satcat.json) yalnız etkin uydular vardır, uydu düşünce ya da emekli olunca modeli
// sahipsiz kalır ve bu bir hata değildir. Yeni model eklenince uydusu katalogdayken çalıştırılır; eski örnekler korunur:
//   node tools/uydu_tip_ornek.mjs
import fs from 'node:fs';
const yol = (p) => new URL('../' + p, import.meta.url), oku = (p) => JSON.parse(fs.readFileSync(yol(p), 'utf8')), F = 'web/test/fixtures/tip_ornek.json';
const { catTables, catGcat } = await import('../site/lib/satcat.js'), { satType } = await import('../site/lib/sattype.js'), { DESIGNS } = await import('../site/lib/uydu/index.js');
const C = oku('site/data/satcat.json'), T = catTables(C), eski = fs.existsSync(yol(F)) ? oku(F) : {}, yeni = {};
const tip = (o) => { const t = satType({ id: o[0], name: o[1], derived: { regime: 'LEO' }, gcat: { bus: o[2], type: o[3] } }); return t && t.drawn ? t.key : null; };
for (const r of C.sats) { const g = catGcat(C, T, r), o = [r[0], (g.plName || g.name || '').toUpperCase(), g.bus || '', g.type || ''], k = tip(o); if (k && !yeni[k]) yeni[k] = o; }
const out = {}, yok = [];
// resmi olmayan model sayfada gösterilmez (lib/sattype.js): eski örneği korunur, yenisi aranmaz
for (const { key, img } of DESIGNS) { if (!img) { if (eski[key]) out[key] = eski[key]; continue; } const o = eski[key] && tip(eski[key]) === key ? eski[key] : yeni[key]; if (o) out[key] = o; else yok.push(key); }
fs.writeFileSync(yol(F), '{\n' + Object.entries(out).map(([k, o]) => `${JSON.stringify(k)}: ${JSON.stringify(o)}`).join(',\n') + '\n}\n');
console.log(`${Object.keys(out).length} / ${DESIGNS.length} modelin örneği var${yok.length ? `; katalogda uydusu bulunamayan: ${yok.join(', ')}` : ''}`);
if (yok.length) process.exitCode = 1;
