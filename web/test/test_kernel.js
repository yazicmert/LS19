// JPL çekirdek okuyucusu (js/jplkernel.js): DE440s konum/hızları ve Ay asal eksen açıları, jplephem ile üretilmiş başvuruya karşı (ref_kernel.json).
// Başvurunun zamanı çift duyarlıklı jülyen günüdür, ~2·10⁻⁵ s'ye yuvarlanır: konum farkı cismin hızı × o kadardır (Ay 1 km/s, Jüpiter 13 km/s).
import { SPKKernel, PCKKernel } from '../js/jplkernel.js';
import { enCok, bitir, okuJson, cekirdekler, enBuyukFark as f } from './denetim.js';

const K = cekirdekler(), spk = new SPKKernel(K.spk), pck = new PCKKernel(K.pck);
for (const r of okuJson('./ref_kernel.json')) {
  const [ay, ayV] = spk.rel(3, 301, r.et), [aci, hiz] = pck.angles(r.et);
  enCok(`et ${r.et}: Ay konumu`, f(ay, r.moon), 5e-5, 'km');
  enCok(`et ${r.et}: Ay hızı`, f(ayV, r.moonv), 1e-9, 'km/s');
  enCok(`et ${r.et}: Dünya ve Güneş konumu`, Math.max(f(spk.rel(3, 399, r.et)[0], r.earth), f(spk.rel(0, 10, r.et)[0], r.sun)), 1e-6, 'km');
  enCok(`et ${r.et}: Jüpiter konumu`, f(spk.rel(0, 5, r.et)[0], r.jup), 5e-4, 'km');
  enCok(`et ${r.et}: Ay asal eksen açıları`, f(aci, r.ang), 1e-9, 'rad');
  enCok(`et ${r.et}: açı hızları`, f(hiz, r.rate), 1e-15, 'rad/s');
}
bitir('test_kernel', 30);
