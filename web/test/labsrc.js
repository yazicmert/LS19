// Laboratuvar ve tasarım kodu küçük modüllere bölündü: kaynağı okuyan sözleşme testleri parçaları tek metin olarak görür.
// Yeni bir parça eklenince yalnız bu listeler güncellenir.
import fs from 'fs';
export const IMPACT_PARTS = ['impact.js', 'impactconst.js', 'impactsolar.js', 'impactatmos.js', 'impactdrag.js', 'impactlunar.js', 'impactrecord.js', 'impactrange.js',
  'impacthistory.js', 'impactlist.js', 'impactfmt.js'];
const srcOf = (parts) => parts.map((f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8')).join('\n');
export const impactSrc = () => srcOf(IMPACT_PARTS);
