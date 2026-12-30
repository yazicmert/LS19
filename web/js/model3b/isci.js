// Model çözme iş parçacığı (yukle.js): gelen { no, buf, secenek } → { no, model } ya da { no, hata }. Diziler ve dokular kopyalanmadan taşınır.
import { glbCoz, tasinan } from './glb.js';
import { normalOnar } from './onar.js';
self.onmessage = async ({ data: { no, buf, secenek } }) => {
  try { const model = normalOnar(await glbCoz(buf, secenek)); self.postMessage({ no, model }, tasinan(model)); } catch (e) { self.postMessage({ no, hata: String((e && e.message) || e) }); }
};
