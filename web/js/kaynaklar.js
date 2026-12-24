// "Kaynaklar ve lisanslar" penceresi: veri, doku, model, yazı tipi ve kütüphanelerin sahibi, lisansı ve bağı. İçerik LICENSE ve README'deki kayıttır; kaynak eklenince burası da yenilenir.
// Yalnız açılınca yüklenir (app.js, [data-kaynaklar]). Satır: [ad, bağ, lisans, sitede ne için kullanıldığı]
import { t } from './i18n.js';
import { mk } from './uiutil.js';

const NASA = 'NASA, kamu malı', SSS = 'https://www.solarsystemscope.com/textures/', N3D = 'https://github.com/nasa/NASA-3D-Resources';
export const KAYNAKLAR = [
  ['Yörünge ve konum verisi', [
    ['JPL DE440 (NAIF)', 'https://naif.jpl.nasa.gov/', 'NASA/JPL', 'Güneş, Ay ve gezegenlerin konumu, Ay\'ın yönelimi'],
    ['JPL Horizons, SBDB, CAD, Sentry', 'https://ssd.jpl.nasa.gov/', 'NASA/JPL', 'asteroit yörüngeleri, yakın geçişler, çarpma olasılıkları'],
    ['CelesTrak', 'https://celestrak.org', '', 'uydu yörüngeleri, uzay havası (F10.7, Ap)'],
    ['celestrak-historical', 'https://github.com/jtmiclat/celestrak-historical', 'MIT', 'uyduların geçmiş yörünge özeti'],
    ['Skyfield / ERFA (IERS)', 'https://rhodesmill.org/skyfield/', '', 'Dünya\'nın yönelimi: nütasyon, ΔT, artık saniye'],
    ['GRAIL GRGM1200A', 'https://pds-geosciences.wustl.edu/', 'NASA PDS (Goossens vd. 2016)', 'Ay\'ın çekim alanı'],
    ['NRL MSIS 2.1', 'https://doi.org/10.1029/2020EA001321', 'Emmert vd. 2021', 'üst atmosfer yoğunluğu (pymsis ile hesaplanmış tablo)'],
    ['Mahlke, Carry, Mattei 2022', 'https://doi.org/10.1051/0004-6361/202243587', 'CC BY 4.0', 'asteroit yansıma spektrumları'],
  ]],
  ['Fırlatma ve yük verisi', [
    ['Jonathan McDowell, GCAT', 'https://planet4589.org/space/gcat', 'CC BY 4.0', '"Data from J. McDowell, planet4589.org": fırlatma ve yük veritabanı; süzülüp sütunlu biçime çevrildi'],
    ['The Space Devs, Launch Library 2', 'https://thespacedevs.com/llapi', '', 'fırlatma takvimi, rampalar'],
    ['RocketLaunch.Live', 'https://www.rocketlaunch.live', '', 'yedek fırlatma takvimi'],
    ['Wikidata', 'https://www.wikidata.org', 'CC0', 'yüklerin madde eşlemesi'],
    ['Vikipedi', 'https://www.wikipedia.org', 'CC BY-SA 4.0', 'yük ve görev özetleri (madde bağı metnin altında)'],
    ['Open-Meteo', 'https://open-meteo.com', 'CC BY 4.0', 'rampada hava durumu'],
  ]],
  ['Görüntü, harita ve dokular', [
    ['Solar System Scope', SSS, 'CC BY 4.0', 'Merkür, Venüs, Mars, Jüpiter, Satürn ve halkaları, Uranüs, Neptün dokuları; Dünya\'nın gündüz, gece, bulut haritaları ve yıldız haritası da ona atfedilir'],
    ['New Horizons (NASA/JHUAPL/SwRI), NASA Eyes', 'https://eyes.nasa.gov/', 'NASA/JPL-Caltech', 'Plüton dokusu; hiç görüntülenmemiş güney düz gridir'],
    ['NASA SVS CGI Moon Kit (LRO/LOLA)', 'https://svs.gsfc.nasa.gov/4720', NASA, 'Ay\'ın rengi, yükseltisi ve iniş yerlerinin arazisi'],
    ['NASA GIBS', 'https://nasa-gibs.github.io/gibs-api-docs/', 'NASA ESDIS, açık veri', 'günün bulutları ve yakın plan yer görüntüsü; HLS değiştirilmiş Copernicus Sentinel verisi içerir'],
    ['NASA Moon Trek', 'https://trek.nasa.gov/moon/', 'LRO WAC: NASA/GSFC/Arizona State University · Kaguya TC: ©JAXA/SELENE', 'Ay\'ın yakın plan yüzeyi'],
    ['Sentinel-2 cloudless 2016 (EOX)', 'https://s2maps.eu', 'CC BY 4.0', 'kalkış zemininin görüntüsü; değiştirilmiş Copernicus Sentinel verisi içerir'],
    ['USGS The National Map (USDA NAIP)', 'https://www.usgs.gov/programs/national-geospatial-program/national-map', 'kamu malı', 'ABD rampalarının yakın plan görüntüsü'],
    ['AWS Terrain Tiles (Mapzen)', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'kaynak listesi bağda', 'kalkış zemininin kabartması'],
    ['OpenStreetMap', 'https://www.openstreetmap.org/copyright', 'ODbL · © OpenStreetMap katkıcıları', 'rampa çevresindeki binalar, yollar ve bitki örtüsü (OpenFreeMap karoları, OpenMapTiles şeması)'],
  ]],
  ['3B modeller', [
    ['NASA 3D Resources', N3D, NASA, 'iniş aracı ve kademeler, roketler, uydular, KSC yapıları; kesildi, sadeleştirildi, dokuları yeniden sıkıştırıldı'],
    ['NASA Eyes on the Earth', 'https://eyes.nasa.gov/apps/earth/', 'NASA/JPL-Caltech', 'uydu modelleri'],
    ['NASA PDS Küçük Cisimler Düğümü', 'https://sbn.psi.edu/pds/shape-models/', 'kamu malı', 'asteroit şekil modelleri; sadeleştirildi'],
    ['DAMIT', 'https://damit.cuni.cz/projects/damit/', 'CC BY 4.0 · Ďurech, Sidorin, Kaasalainen 2010, A&A 513, A46', 'asteroit şekilleri ve dönüşleri; sadeleştirildi'],
  ]],
  ['Yazı tipleri ve kütüphaneler', [
    ['Exo, Roboto Mono', 'https://fonts.google.com', 'SIL OFL 1.1', 'arayüz yazısı'],
    ['three.js', 'https://threejs.org', 'MIT', '3B çizim'],
    ['satellite.js', 'https://github.com/shashwatak/satellite-js', 'MIT', 'uydu konumu (SGP4)'],
    ['Clarabel', 'https://github.com/oxfordcontrol/Clarabel.rs', 'Apache-2.0', 'yakıt-optimal iniş çözücüsü'],
    ['Motion', 'https://motion.dev', 'MIT', ''], ['NumberFlow', 'https://number-flow.barvian.me/vanilla', 'MIT', ''], ['torph', 'https://torph.lochie.me', 'MIT', ''],
    ['mp4-muxer', 'https://github.com/Vanilagy/mp4-muxer', 'MIT', 'video kaydı'],
    ['3d-tiles-renderer (NASA-AMMOS)', 'https://github.com/NASA-AMMOS/3DTilesRendererJS', 'Apache-2.0', ''],
    ['Draco (Google), Basis Universal (Binomial LLC)', 'https://github.com/BinomialLLC/basis_universal', 'Apache-2.0', 'model ve doku açma'],
    ['@vercel/blob', 'https://github.com/vercel/storage', 'Apache-2.0', ''],
    ['occt-import-js, Open CASCADE Technology', 'https://github.com/kovacsv/occt-import-js', 'LGPL-2.1 + OCCT istisnası', 'STEP dosyası açma; değiştirilmeden'],
  ]],
];

let pencere = null;
export function kaynaklariAc() {
  if (!pencere) {
    const d = pencere = document.createElement('dialog'); d.className = 'kaynaklar'; d.setAttribute('aria-labelledby', 'kaynakBaslik');
    const bas = mk('header'), h = mk('h2', null, t('Kaynaklar ve lisanslar')), kapat = mk('button', 'rs-close', '×'); h.id = 'kaynakBaslik'; kapat.type = 'button'; kapat.setAttribute('aria-label', t('Kapat')); kapat.addEventListener('click', () => d.close());
    bas.append(h, kapat);
    const govde = mk('div', 'kaynak-govde'); govde.tabIndex = 0; govde.append(mk('p', null, t('LS19\'un kodu MIT lisanslıdır (© 2026 Muzaffer Mert). Aşağıdaki veri, görüntü, model ve kütüphaneler kendi sahiplerinindir ve kendi lisanslarına tabidir.')));
    for (const [ad, satirlar] of KAYNAKLAR) {
      const ul = mk('ul'); govde.append(mk('h3', null, t(ad)), ul);
      for (const [n, u, lis, ne] of satirlar) {
        const li = mk('li'), a = mk('a', null, t(n)); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.append(a);
        if (lis) li.append(' ', mk('b', null, t(lis))); if (ne) li.append(mk('span', null, t(ne))); ul.append(li);
      }
    }
    govde.append(mk('p', null, t('NASA görselleri ve modelleri NASA\'nın onayını ya da bağlılığını ima etmez.')));
    d.append(bas, govde); document.body.append(d);
    d.addEventListener('keydown', (e) => e.stopPropagation());                                   // Esc pencereyi kapatır; arkadaki kısayollar çalışmaz
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });                      // kutunun dışı
  }
  if (!pencere.open) pencere.showModal();
}
