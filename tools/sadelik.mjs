// Kod sadeliği puanı (0–100, yüksek = sade): her betiği aynı ölçülerle puanlar, modüllere toplar, en karmaşık işlevi gösterir.
// Ölçüler sözdizim ağacından gelir; işlev boyu satırla değil sözcük (token) sayısıyla ölçülür: bir satıra sıkıştırılan kod kısa sayılmaz.
//   dosya boyu, en uzun işlev, en dallı işlev (karar sayısı), iç içe geçme, sıkışık satır oranı, iç içe koşullu ifade (a ? b : c ? d : e)
// Puan bir işarettir, hüküm değil: hangi dosyayı önce okumalı. Yalnız puan yükselsin diye kod bölünmez.
// Kullanım: node tools/sadelik.mjs [--modul ad] [--dosya yol] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// öncelik sırasıyla: önce ziyaretçinin her gün gördüğü ve en sık değişen kod. İlk eşleşen modül geçerli
export const MODULLER = [
  ['Site: ekran parçaları', /^site\/components\//],
  ['Site: sayfalar', /^site\/app\//],
  ['Site: mantık', /^site\/lib\//],
  ['Site: veri betikleri', /^site\/scripts\//],
  ['LS19: açılış, sahne, arayüz', /^web\/js\/(app\w*|scene\w*|vehiclemodels|vehicleview|camerarig|ui|hud|missionform|missionlog|missionlabels|missioncharts|designinfo|uiutil|canvasinput|girdi|config|i18n|icons|treemenu|format|live|vclock|post|fx|pozlama|perf\w*|kare|karehizi|karobellek|konumplani|cizgi|noktabulutu|katman|mixin|screenlabel|updater|dfisci|iscisoru|israr|glossary|adres|arama|destek|pickcard|sayialan|agcoz|agwork)\.js$/],
  ['LS19: görev ve uçuş fiziği', /^web\/js\/(mission\w*|descentlaw|engine\w*|worker|stepworker|dopri|cr3bp|halo|lambert|conic|pdg\w*|attctl|attitude|rigidbody|touchdown|landnav|separation|abort\w*|ayabort|aymc|aytext|ayui|telemetry\w*|tracker|control\w+|dvbudget|nominal\w*|mc\w+|uncert|flighttools|fizikisci|vec3|linalg|linechart|launchcal|windowscan|gecissaati|geo|ephem|ephstore|jplkernel|moon\w+)\.js$/],
  ['LS19: Dünya, Ay, zemin', /^web\/js\/(earth|earthlive|bodylod|siteterrain|planetbuild|gunes|tile\w+|tex\w+|modeldoku|model3b\/\w+|terrain\w*|bodyband|bodyshaders|clouds|bulutlar|weather|surface\w+|planets|osm\w+|mvt|padground|padtilework|kscmodels|meshmerge|mevsim\w*)\.js$/],
  ['LS19: fırlatma', /^web\/js\/(ascent\w*|launch\w*|rampabakis|rocket\w*|pad\w*|payload\w*|profilecompare)\.js$/],
  ['LS19: uydular', /^web\/js\/(uydu3b\/\w+|sat\w*|gpdata|gozlemci|gozlemyeri|yerara|passes|decay\w*|groundnet|user\w+|parlaklik|msis\w*|sky\w+|pointstore)\.js$/],
  ['LS19: asteroit ve laboratuvar', /^web\/js\/(ast\w*|asteroit3b\/\w+|impact\w*|deflect\w*|keyhole|lab\w+|lagrange\w*|design\w*|intercept|brif\w+|kur\w+|kaynaklar)\.js$/],
  ['LS19: sinema ve kayıt', /^web\/js\/(cine\w*|producer\w*|yapimci|exporter|exportui|gosterim)\.js$/],
  ['API ve yayın', /^(api|deploy)\//],
  ['Araçlar', /^tools\//],
];
// veri tabloları (metin, kayıt): mantık değil, puanlanmaz
const VERI = /(^|\/)(i18n|i18nKabuk)\.js$|\/i18n\/|_data\.js$|msis_mevsim\.js$|\/uydu3b\/katalog\w*\.js$|text\.js$|\/uydu\/|\/test\/|\/lib\/addons\/|^web\/lib\/|programs\.js$|\/dist\//;

const dosyalar = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => {
  if (/^(node_modules|\.next|public|dist|data|\.cikti|\.wrangler)$/.test(e.name)) return [];
  const p = `${d}/${e.name}`;
  return e.isDirectory() ? dosyalar(p) : /\.(js|jsx|mjs)$/.test(e.name) ? [p] : [];
});

const ISLEV = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;
const DAL = /^(IfStatement|ConditionalExpression|ForStatement|ForOfStatement|ForInStatement|WhileStatement|DoWhileStatement|CatchClause)$/;
const DERIN = /^(IfStatement|ForStatement|ForOfStatement|ForInStatement|WhileStatement|DoWhileStatement|SwitchStatement|TryStatement)$/;
const cocuklar = (n) => Object.entries(n).flatMap(([k, v]) => (k === 'parent' || k === 'tokens' || k === 'comments' ? [] : Array.isArray(v) ? v : [v])).filter((x) => x && typeof x.type === 'string');

export function olc(kaynak) {
  const agac = espree.parse(kaynak, { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true, globalReturn: true }, loc: true, range: true, tokens: true });
  const uclar = agac.tokens.map((t) => t.range[0]), islevler = [];
  const sozcuk = ([a, b]) => { const ilk = (x) => { let l = 0, r = uclar.length; while (l < r) { const m = (l + r) >> 1; if (uclar[m] < x) l = m + 1; else r = m; } return l; }; return ilk(b) - ilk(a); };
  let derin = 0, icKosul = 0;
  const gez = (n, ad, islev, seviye) => {
    if (ISLEV.test(n.type)) {
      islev = { ad: n.id?.name || ad || '(adsız)', satir: n.loc.start.line, sozcuk: sozcuk(n.range), ic: 0, dal: 1, ust: islev };
      if (islev.ust) islev.ust.ic += islev.sozcuk;
      islevler.push(islev); seviye = 0;
    }
    const elseIf = n.type === 'IfStatement' && n.elseIf;
    if (DERIN.test(n.type) && !elseIf) derin = Math.max(derin, ++seviye);
    if (islev && (DAL.test(n.type) || (n.type === 'SwitchCase' && n.test) || (n.type === 'LogicalExpression'))) islev.dal++;
    if (n.type === 'ConditionalExpression' && [n.consequent, n.alternate].some((x) => x.type === 'ConditionalExpression')) icKosul++;
    if (n.type === 'IfStatement' && n.alternate?.type === 'IfStatement') n.alternate.elseIf = true;
    const adi = n.type === 'VariableDeclarator' ? n.id.name : /^(Property|MethodDefinition|PropertyDefinition)$/.test(n.type) ? n.key.name || n.key.value : n.type === 'AssignmentExpression' ? n.left.property?.name || n.left.name : null;
    for (const c of cocuklar(n)) gez(c, adi, islev, seviye);
  };
  gez(agac, null, null, 0);
  const satirlar = kaynak.split('\n').filter((s) => s.trim() && !/^\s*(\/\/|\*|\/\*)/.test(s));
  for (const f of islevler) f.oz = f.sozcuk - f.ic;                               // içindeki işlevler ayrı sayılır
  const enUzun = islevler.reduce((a, f) => (f.oz > (a?.oz || 0) ? f : a), null), enDalli = islevler.reduce((a, f) => (f.dal > (a?.dal || 0) ? f : a), null);
  return { satir: satirlar.length, sozcuk: agac.tokens.length, uzun: enUzun?.oz || 0, enUzun, dal: enDalli?.dal || 0, enDalli, derin, icKosul, sikisik: satirlar.filter((s) => s.length > 160).length / Math.max(1, satirlar.length) };
}
// ceza: iyi sınıra kadar 0, kötü sınırda tam
const ceza = (v, iyi, kotu, tam) => tam * Math.min(1, Math.max(0, (v - iyi) / (kotu - iyi)));
export const puanla = (o) => Math.round(100 - ceza(o.sozcuk, 2000, 12000, 20) - ceza(o.uzun, 250, 1500, 25) - ceza(o.dal, 10, 60, 25) - ceza(o.derin, 3, 7, 8) - ceza(o.sikisik, 0.05, 0.5, 15) - ceza(o.icKosul / Math.max(1, o.sozcuk / 1000), 0.5, 5, 7));

export function tara() {
  const D = ['site/components', 'site/app', 'site/lib', 'site/scripts', 'web/js', 'api', 'deploy', 'tools'].flatMap(dosyalar).filter((p) => !VERI.test(p));
  return D.map((p) => { const o = olc(fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/^#!.*/, '')); return { p, modul: (MODULLER.find(([, re]) => re.test(p)) || ['Modülsüz'])[0], ...o, puan: puanla(o) }; });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const T = tara().filter((x) => (!arg('--modul') || x.modul.includes(arg('--modul'))) && (!arg('--dosya') || x.p.includes(arg('--dosya'))));
  const satir = (x) => `${String(x.puan).padStart(3)}  ${x.p.padEnd(44)} sözcük ${String(x.sozcuk).padStart(5)}  en uzun ${x.enUzun?.ad}:${x.enUzun?.satir} (${x.uzun})  en dallı ${x.enDalli?.ad}:${x.enDalli?.satir} (${x.dal})  derinlik ${x.derin}  sıkışık %${Math.round(x.sikisik * 100)}`;
  if (process.argv.includes('--json')) console.log(JSON.stringify(T.map(({ enUzun, enDalli, ...x }) => ({ ...x, enUzun: enUzun && [enUzun.ad, enUzun.satir], enDalli: enDalli && [enDalli.ad, enDalli.satir] }))));
  else for (const ad of [...MODULLER.map((m) => m[0]), 'Modülsüz']) {
    const M = T.filter((x) => x.modul === ad).sort((a, b) => a.puan - b.puan); if (!M.length) continue;
    const top = M.reduce((s, x) => s + x.sozcuk, 0), ort = Math.round(M.reduce((s, x) => s + x.puan * x.sozcuk, 0) / top);   // büyük dosya daha çok sayılır
    console.log(`\n## ${ad}: ${ort}/100 (${M.length} betik, 50'nin altında ${M.filter((x) => x.puan < 50).length})`);
    for (const x of M.slice(0, arg('--modul') || arg('--dosya') ? 200 : 6)) console.log(satir(x));
  }
}
