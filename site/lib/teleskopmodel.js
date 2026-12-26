// gezegen aracı kaydında (data/craft.json) olmayan, etkin uydu kümesinde de bulunmayan teleskopların 3B modelleri: L1/L2'dekiler, Güneş yörüngesindekiler
// ve görevi bitenler. Görev kimliği → model; yalnız görev sayfasında (/missions/[id]) kullanılır. craft: tools/model/arac_modelleri.txt (NASA Eyes,
// NASA 3D Resources); sat: "uydu" paketindeki model (scripts/modeller.mjs onu da kurar). name: birden çok yük varsa modelin gösterdiği araç; yaw: açılış yönü (Webb aynası görünsün)
const C = (key, name, yaw) => ({ src: `/models/craft/${key}.glb`, key, name, yaw }), S = (key, name) => ({ src: `/models/sat/${key}.glb`, key, name });
export const TEL_MODELS = {
  '2021-130': C('jwst', 'James Webb Space Telescope', -1.7), '2023-092': C('euclid', 'Euclid'), '2009-011': C('kepler', 'Kepler'), '2003-038': C('spitzer', 'Spitzer Space Telescope'),
  '1995-065': C('soho', 'SOHO'), '1991-027': C('cgro', 'Compton Gamma Ray Observatory'), '1999-035': C('fuse', 'FUSE'), '2004-047': S('swift', 'Swift'),
};
export const telModel = (id) => TEL_MODELS[id] || null;
