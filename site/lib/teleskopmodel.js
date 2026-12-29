// gezegen aracı kaydında (data/craft.json) olmayan, etkin uydu kümesinde de bulunmayan teleskop ve gözlemevlerinin 3B modelleri: L1/L2'dekiler, Güneş
// yörüngesindekiler ve görevi bitenler. Görev kimliği → model; lib/gorevModel.js kullanır. craft: tools/model/arac_modelleri.txt (NASA Eyes, NASA 3D Resources,
// science.nasa.gov); sat: "uydu" paketindeki model (scripts/modeller.mjs onu da kurar). name: modelin gösterdiği araç; yaw: açılış yönü (Webb aynası, Roman'ın güneş alan yanı görünsün)
const C = (key, name, yaw) => ({ src: `/models/craft/${key}.glb`, key, name, yaw }), S = (key, name) => ({ src: `/models/sat/${key}.glb`, key, name });
export const TEL_MODELS = {
  '2021-130': C('jwst', 'James Webb Space Telescope', -1.7), '2023-092': C('euclid', 'Euclid'), '2009-011': C('kepler', 'Kepler'), '2003-038': C('spitzer', 'Spitzer Space Telescope'),
  '1995-065': C('soho', 'SOHO'), '1991-027': C('cgro', 'Compton Gamma Ray Observatory'), '1999-035': C('fuse', 'FUSE'), '2004-047': S('swift', 'Swift'),
  '2026-199': C('roman', 'Nancy Grace Roman Space Telescope', 0.28), '2005-025': C('suzaku', 'Suzaku'), '2002-004': C('rhessi', 'RHESSI'), '1999-011': C('wire', 'WIRE'), '2000-061': C('hete2', 'HETE-2'),
  '2008-051': C('ibex', 'IBEX'), '1999-070': S('acrimsat', 'ACRIMSAT'),
};
export const telModel = (id) => TEL_MODELS[id] || null;
// teleskop sayılmayanlar (parçacık ve ışınım ölçer): modeli gösterilir, teleskop dizinine girmez
export const TELESKOP_DEGIL = ['ibex', 'acrimsat'];
// Kullanabileceğimiz modeli olmayan teleskoplar ve nedeni; sayfada yazılır. Boş: NASA (Eyes, 3D Resources, science.nasa.gov) yayımlamamış.
// esa: ESA'nın modeli var (scifleet.esa.int), ama koşulları yeniden yayımlamaya ve türev yapmaya yazılı izin istiyor: yalnız bağlantı verilir (docs/modeller.md)
export const MODELSIZ = {
  '2020-010': { esa: { 'Solar Orbiter': 'solar_orbiter' } }, '2013-074': { esa: { Gaia: 'gaia' } }, '2009-026': { esa: { Herschel: 'herschel', Planck: 'planck' } },
  '2002-048': { esa: { INTEGRAL: 'integral' } }, '1995-062': { esa: { ISO: 'iso' } }, '2015-070': { esa: { 'LISA Pathfinder': 'lisa_pathfinder' } },
  '2009-071': {}, '2024-007': {},
};
