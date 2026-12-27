// Laboratuvar ve tasarım kodu küçük modüllere bölündü: kaynağı okuyan sözleşme testleri parçaları tek metin olarak görür.
// Yeni bir parça eklenince yalnız bu listeler güncellenir.
import fs from 'fs';
export const IMPACT_PARTS = ['impact.js', 'impactconst.js', 'impactsolar.js', 'impactatmos.js', 'impactdrag.js', 'impactlunar.js', 'impactrecord.js', 'impactrange.js',
  'impacthistory.js', 'impactlist.js', 'impactfmt.js'];
export const DESIGN_PARTS = ['design.js', 'designconfig.js', 'designcontext.js', 'designsolve.js', 'designmoon.js', 'designback.js', 'designtli.js', 'designpath.js',
  'designraise.js', 'designphase.js', 'designvehicle.js', 'designapollo.js', 'designtransfer.js', 'designhalo.js'];
export const LAGRANGE_PARTS = ['lagrangeui.js', 'lagrangemap.js', 'lagrangedist.js', 'lagrangedraw.js', 'lagrangecard.js'];
// asteroit saptırma paneli (DeflectUI) ve brifingi (DeflectBrief)
export const DEFLECTUI_PARTS = ['deflectui.js', 'deflectuitarget.js', 'deflectuiscan.js', 'deflectuilink.js', 'deflectuihistory.js', 'deflectuiwindow.js', 'deflectuiporkchop.js',
  'deflectuipush.js', 'deflectuirun.js', 'deflectuiresult.js', 'deflectuibplane.js', 'deflectuisweep.js', 'deflectuidraw.js', 'deflectuipaths.js'];
export const BRIFSAPTIRMA_PARTS = ['brifsaptirma.js', 'brifsaptirmaadim.js', 'brifsaptirmaozet.js', 'brifsaptirmasahne.js'];
const srcOf = (parts) => parts.map((f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8')).join('\n');
export const impactSrc = () => srcOf(IMPACT_PARTS);
export const lagrangeSrc = () => srcOf(LAGRANGE_PARTS);
export const deflectuiSrc = () => srcOf(DEFLECTUI_PARTS);
export const brifsaptirmaSrc = () => srcOf(BRIFSAPTIRMA_PARTS);
export const designSrc = () => srcOf(DESIGN_PARTS);
