// teleskopların 3B modeli (lib/gorevModel.js, teleskopmodel.js, sattype.js): dizindeki hiçbir teleskop sessizce modelsiz kalmaz — node test/test_teleskop.mjs
// Yeni bir teleskop eklenince ya modeli bağlanır ya da nedeni MODELSIZ'a yazılır; model bulununca MODELSIZ'daki satır silinir. Ağ yok.
import fs from 'node:fs';
import { al, SITE } from '../../web/test/site_yukle.js';

let hata = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? '✓' : '✗ HATA'} ${ad}${ok || !ek ? '' : ` — ${ek}`}`); if (!ok) hata++; };
const { gorevModel } = await al('lib/gorevModel.js'), { MODELSIZ, TEL_MODELS, TELESKOP_DEGIL } = await al('lib/teleskopmodel.js'), { TELESKOPLAR } = await al('lib/teleskoplar.js');
const { missionById, missionIdOfNorad, MISSIONS } = await al('lib/gorevler.js'), { satById } = await al('lib/satellites.js'), { satType } = await al('lib/sattype.js'), { catGcat, catTables } = await al('lib/satcat.js'), { t } = await al('lib/i18n.js');
const CAT = JSON.parse(fs.readFileSync(`${SITE}/data/satcat.json`, 'utf8')), TABLO = catTables(CAT), paket = JSON.parse(fs.readFileSync(`${SITE}/../varliklar.json`, 'utf8')).paketler;

// teleskobun gittiği sayfada (görev, modelli uydu, katalog uydusu) model var mı
const cizimi = (k) => { const r = CAT.sats.find((x) => x[0] === k); return r ? satType({ id: k, name: r[CAT.cols.indexOf('Name')], gcat: catGcat(CAT, TABLO, r) }) : null; };
const gorevi = (x) => { const [, tur, id] = x.p.split('/'); return missionById(tur === 'missions' ? id : missionIdOfNorad(id)); };
const sayfada = (x) => { const [, tur, id] = x.p.split('/'); return tur === 'missions' ? gorevModel(missionById(id)) : tur === 'satellites' ? satById(id)?.model : cizimi(+id); };
const sessiz = TELESKOPLAR.filter((x) => !sayfada(x) && !MODELSIZ[gorevi(x)?.id]).map((x) => `${x.en} (${x.p})`);
check(`dizindeki ${TELESKOPLAR.length} teleskobun her birinin sayfasında modeli var ya da nedeni yazılı`, TELESKOPLAR.length >= 30 && !sessiz.length, `modeli yok, MODELSIZ'da da değil: ${sessiz.join(', ')}`);
const eskimis = Object.keys(MODELSIZ).filter((id) => !missionById(id) || gorevModel(missionById(id)));
check('modelsiz listesi güncel: her görev var ve hâlâ modelsiz', !eskimis.length, eskimis.join(', '));
check('modelsiz teleskobun nedeni iki dilde; ESA bağlantısı araç adıyla', ['en', 'tr'].every((l) => t(l).cr.noModel && t(l).cr.esaModel) && Object.values(MODELSIZ).every((x) => Object.entries(x.esa || {}).every(([ad, k]) => ad && /^[a-z_]+$/.test(k))));

// eşlemeler
const dosya = ({ src, key }) => (/\/sat\//.test(src) ? paket.uydu.dosyalar[`web/models/sats/${key}.glb.gz`] : paket.arac.dosyalar[`web/models/craft/${key}.glb`]);
const kopuk = Object.entries(TEL_MODELS).filter(([id, x]) => !x.name || !dosya(x) || gorevModel(missionById(id))?.arac?.[0].src !== x.src).map(([id]) => id);
check('teleskop modellerinin her biri kendi görevinde görünür, dosyası pakette', !kopuk.length, kopuk.join(', '));
check('teleskop olmayan araç arama dizinine girmez', TELESKOP_DEGIL.every((k) => Object.values(TEL_MODELS).some((x) => x.key === k) && !TELESKOPLAR.some((x) => x.id === k)));
const cizimli = MISSIONS.filter((m) => gorevModel(m)?.cizim).map((m) => m.id);
check('kendi çizimimiz: göreve adını veren gözlemevinde (XMM-Newton, IRIS, XRISM, CHEOPS); paylaşımlı fırlatmadaki küçük uydu görevin modeli olmaz',
  ['1999-066', '2013-033', '2023-137', '2019-092'].every((id) => cizimli.includes(id)) && ['2025-052', '2026-004', '2013-009'].every((id) => !cizimli.includes(id)), cizimli.join(', '));
const oku = (y) => fs.readFileSync(`${SITE}/${y}`, 'utf8');
check('neden üç sayfada da yazılır: görev, araç, katalog uydusu', ['components/missionSections.jsx', 'app/[lang]/planets/craft/[id]/page.jsx', 'app/[lang]/sat/[norad]/page.jsx'].every((y) => /<NoModel /.test(oku(y))));
console.log(hata ? `\n${hata} HATA` : '\nTeleskop modeli denetimleri geçti');
process.exit(hata ? 1 : 0);
