// Uyduların kullanım amacı: uydu sayfasının başında kısa açıklama ve kaynağı. 2000 öncesi (ve POPACS) burada; yenileri ve filolar data/uydu-amac.json'da. Her metin yazılan kaynağa dayanır; kaynağı bulunamayan
// uyduya metin yazılmaz (yalnız GCAT'ın kullanım alanı satırı görünür: satRows.jsx, purposeOf). ids: NORAD numaraları.
import YENI from '../data/uydu-amac.json' with { type: 'json' };
const EO = (ad, yol) => [`eoPortal, ${ad}`, `https://www.eoportal.org/satellite-missions/${yol}`], ILRS = (ad, yol) => [`ILRS, ${ad}`, `https://ilrs.gsfc.nasa.gov/missions/satellite_missions/${yol}`];
export const AMAC = [
  { ids: [900, 902, 1512, 1520, 2826, 2872], src: ['NRL, 1965 (DTIC AD0620353)', 'https://apps.dtic.mil/sti/pdfs/AD0620353.pdf'],
    en: 'A calibration target for ground radars. The Naval Research Laboratory put plain metal spheres into orbit because the radar echo of a sphere can be calculated exactly, so a radar can be checked against it.',
    tr: 'Yerdeki radarlar için ayar hedefi. Naval Research Laboratory yörüngeye düz metal küreler bıraktı; bir kürenin radar yankısı tam hesaplanabildiği için radarın doğru ölçüp ölçmediği bununla sınanır.' },
  { ids: [1361, 5398], src: ['MIT Lincoln Laboratory, 1965 (DTIC AD0638442)', 'https://apps.dtic.mil/sti/pdfs/AD0638442.pdf'],
    en: 'A radar calibration sphere: a hollow aluminium ball 1.12 m across with no power or fuel. Radars measure its known echo to check their own readings.',
    tr: 'Radar ayar küresi: 1,12 m çapında, içi boş, enerjisi ve yakıtı olmayan alüminyum top. Radarlar bilinen yankısını ölçüp kendi ölçümlerini denetler.' },
  { ids: [2866], src: ['LES-5 test report (DTIC AD0857274)', 'https://apps.dtic.mil/sti/pdfs/AD0857274.pdf'],
    en: 'An experiment to see whether aircraft, ships, submarines and vehicles could talk to each other through a satellite over UHF radio.',
    tr: 'Uçak, gemi, denizaltı ve kara araçlarının UHF telsizle uydu üzerinden haberleşip haberleşemeyeceğini sınayan deney uydusu.' },
  { ids: [2874], src: ['NRO, POPPY', 'https://www.nro.gov/Portals/135/documents/foia/declass/Poppy/SC-2018-00016-C05026226.pdf'],
    en: 'A US intelligence satellite that picked up radar signals from the Soviet Union, on land and on ships. The programme stayed secret until 2005.',
    tr: 'Sovyetler Birliği’nin karadaki ve gemilerdeki radar sinyallerini toplayan ABD istihbarat uydusu. Program 2005’e kadar gizli kaldı.' },
  { ids: [7530], src: ['AMSAT, AO-7', 'https://www.amsat.org/two-way-satellites/ao-7/'],
    en: 'An amateur radio satellite: radio amateurs around the world talk to each other through it. With AMSAT-OSCAR 6 it formed the first satellite-to-satellite amateur link.',
    tr: 'Amatör telsiz uydusu: dünyanın her yerindeki telsiz amatörleri onun üzerinden konuşur. AMSAT-OSCAR 6 ile ilk amatör uydudan uyduya bağlantıyı kurdu.' },
  { ids: [7646, 22824], src: EO('Starlette', 'starlette'),
    en: 'A passive sphere covered with laser reflectors. Ground stations bounce laser light off it to measure its distance, which reveals the shape of Earth’s gravity field and its tides.',
    tr: 'Üzeri lazer yansıtıcılarıyla kaplı edilgen küre. Yer istasyonları lazer ışığını ondan yansıtıp uzaklığını ölçer; Dünya’nın kütleçekim alanı ve gelgitler böyle incelenir.' },
  { ids: [8820, 22195], src: EO('LAGEOS', 'lageos'),
    en: 'A permanent reference point in orbit. Ground stations bounce lasers off its 426 reflectors to track the movement of Earth’s surface; its orbit was also used to test general relativity.',
    tr: 'Yörüngede kalıcı bir başvuru noktası. Yer istasyonları 426 yansıtıcısına lazer gönderip Dünya yüzeyinin hareketini izler; yörüngesi genel göreliliği sınamak için de kullanıldı.' },
  { ids: [14781], src: ['University of Surrey', 'https://www.surrey.ac.uk/surrey-space-centre/missions/uosat-2-and-12'],
    en: 'An amateur radio and experiment satellite built at the University of Surrey in about six months.',
    tr: 'Surrey Üniversitesi’nde yaklaşık altı ayda yapılan amatör telsiz ve deney uydusu.' },
  { ids: [16908], src: EO('EGS (Ajisai)', 'egs'),
    en: 'A ball of 318 mirrors and 120 laser reflector groups, used to fix the exact positions of Japan’s islands. It also proved the H-I rocket on its first flight.',
    tr: 'Japonya adalarının tam yerini belirlemek için kullanılan, 318 ayna ve 120 lazer yansıtıcı grubu taşıyan küre. H-I roketinin başarımını da ilk uçuşunda sınadı.' },
  { ids: [19548, 21639], src: EO('TDRS', 'tdrs'),
    en: 'A retired relay satellite: it passed data between the ground and other spacecraft, such as NASA missions in low orbit.',
    tr: 'Emekli bir aktarma uydusu: alçak yörüngedeki NASA görevleri gibi başka uzay araçlarıyla yer arasında veri taşıdı.' },
  { ids: [22314, 23613], src: EO('TDRS', 'tdrs'),
    en: 'A relay satellite: it passes data between the ground and other spacecraft, such as NASA missions in low orbit.',
    tr: 'Aktarma uydusu: alçak yörüngedeki NASA görevleri gibi başka uzay araçlarıyla yer arasında veri taşır.' },
  { ids: [19751, 20026], src: ILRS('Etalon', 'current_missions/eta1_general.html'),
    en: 'A passive sphere covered with laser reflectors, used to measure Earth’s rotation, its gravity field and an accurate map frame for positions on the ground.',
    tr: 'Üzeri lazer yansıtıcılarıyla kaplı edilgen küre. Dünya’nın dönmesini, kütleçekim alanını ve yerdeki konumlar için hassas bir başvuru çerçevesini ölçmekte kullanılır.' },
  { ids: [20253], src: ['NASA JPL, FLTSATCOM', 'https://space.jpl.nasa.gov/msl/QuickLooks/fltsatcomQL.html'],
    en: 'A US Navy communications satellite, part of the first operational satellite system for tactical users.',
    tr: 'ABD Donanması’nın haberleşme uydusu; sahadaki birlikler için kurulan ilk işler durumdaki uydu sisteminin parçası.' },
  { ids: [22490, 25504], src: EO('SCD', 'scd'),
    en: 'A Brazilian satellite that collects readings such as rainfall, temperature and humidity from automatic stations across the country and relays them to INPE.',
    tr: 'Ülkenin dört yanındaki otomatik istasyonlardan yağış, sıcaklık ve nem gibi ölçümleri toplayıp INPE’ye aktaran Brezilya uydusu.' },
  { ids: [22787, 23467, 25967], src: ['Spaceflight Now, UHF Follow-On', 'https://www.spaceflightnow.com/atlas/ac203/031211uhfprogram.html'],
    en: 'A US military communications satellite that links ships, submarines, aircraft and portable radios over UHF.',
    tr: 'Gemileri, denizaltıları, uçakları ve taşınabilir telsizleri UHF üzerinden birbirine bağlayan ABD askerî haberleşme uydusu.' },
  { ids: [22826], src: ['SSTL, HealthSat-2', 'https://www.sstl.co.uk/space-portfolio/launched-missions/1990-1999/healthsat-2-launched-1993'],
    en: 'It carried e-mail for medical institutions in developing countries, storing messages and sending them down as it passed overhead.',
    tr: 'Gelişmekte olan ülkelerdeki sağlık kurumlarının e-postalarını taşıdı: iletileri saklayıp üzerlerinden geçerken yere indiriyordu.' },
  { ids: [23712], src: ['US Space Force, Milstar', 'https://www.spaceforce.mil/About-Us/Fact-Sheets/Article/2197755/milstar-satellite-communications-system/'],
    en: 'A US military satellite for protected communications, giving forces 24-hour coverage.',
    tr: 'Birliklere 24 saat kapsama veren, korumalı haberleşme için yapılmış ABD askerî uydusu.' },
  { ids: [23802], src: EO('Polar', 'polar'),
    en: 'It studied the space above Earth’s poles and photographed the northern lights to learn how energy from the solar wind enters Earth’s magnetic field. Retired in 2008.',
    tr: 'Dünya’nın kutupları üzerindeki uzayı inceledi, kuzey ışıklarını görüntüledi; Güneş rüzgârının enerjisinin manyetik alana nasıl girdiğini araştırdı. 2008’de emekli oldu.' },
  { ids: [24920], src: EO('FORTE', 'forte'),
    en: 'It measured radio pulses, mostly from lightning, and learned to pick them out from the noise of TV and radio stations.',
    tr: 'Çoğu yıldırımdan gelen radyo darbelerini ölçtü; bunları televizyon ve radyo yayınlarının gürültüsünden ayırmayı denedi.' },
  { ids: [25019], src: ['US Space Force, DSCS', 'https://www.losangeles.spaceforce.mil/About-Us/Fact-Sheets/Display/Article/343717/defense-satellite-communications-system/'],
    en: 'A US military communications satellite of the third DSCS generation, with six independent SHF channels.',
    tr: 'Altı bağımsız SHF kanalı taşıyan, üçüncü kuşak DSCS ABD askerî haberleşme uydusu.' },
  { ids: [25397], src: EO('TechSat', 'techsat'),
    en: 'A small satellite built by students at the Technion in Israel, for amateur radio and small experiments.',
    tr: 'İsrail’deki Technion’da öğrencilerin yaptığı, amatör telsiz ve küçük deneyler için kullanılan uydu.' },
  { ids: [25398], src: ILRS('WESTPAC', 'current_missions/west_general.html'),
    en: 'A passive sphere of laser reflectors, made to improve laser distance measurements and mapping in the Western Pacific.',
    tr: 'Batı Pasifik’te lazerle uzaklık ölçümünü ve haritalamayı geliştirmek için yapılmış, lazer yansıtıcılı edilgen küre.' },
  { ids: [25757], src: EO('DLR-TUBSAT', 'tubsat'),
    en: 'A German microsatellite that tested a new way of steering itself, and a TV camera meant for watching disasters from space.',
    tr: 'Yeni bir yönelim denetim yöntemini ve afetleri uzaydan izlemek için bir televizyon kamerasını sınayan Alman mikro uydusu.' },
  { ids: [25867], src: EO('Chandra', 'chandra'),
    en: 'A space telescope that sees X-rays from very hot places: exploded stars, clusters of galaxies and matter around black holes.',
    tr: 'Çok sıcak yerlerden gelen X ışınlarını gören uzay teleskobu: patlamış yıldızlar, gökada kümeleri ve kara deliklerin çevresindeki madde.' },
  { ids: [25989], src: EO('XMM-Newton', 'xmm-newton'),
    en: 'An ESA space telescope that studies X-ray sources such as black holes. Earth’s atmosphere blocks X-rays, so this can only be done from space.',
    tr: 'Kara delikler gibi X ışını kaynaklarını inceleyen ESA uzay teleskobu. Atmosfer X ışınlarını durdurduğu için bu ancak uzaydan yapılabilir.' },
  // 2000 sonrası ama 3B'si düz bir top: neden öyle göründüğü yazılır
  { match: /^POPACS\b/i, src: EO('POPACS', 'popacs'),
    en: 'It measures how the upper atmosphere slows satellites. Three spheres of the same size and different weights were released together, and their orbits are compared. The satellite really is a plain white ball: a hollow aluminium sphere 10 cm across, with no panels, antennas or mirrors.',
    tr: 'Üst atmosferin uyduları nasıl yavaşlattığını ölçer. Aynı boyda, farklı ağırlıkta üç küre birlikte bırakıldı ve yörüngeleri karşılaştırılıyor. Uydunun kendisi gerçekten düz beyaz bir toptur: 10 cm çapında, içi boş alüminyum küre; paneli, anteni ya da aynası yoktur.' },
];
// data/uydu-amac.json: tek uydular (ids) önce, sonra filolar: GCAT program, name ve category desenlerinin yazılanlarının hepsi tutmalı; notProgram, notIds dışarıda
// bırakır (ailenin başka tasarımdaki ya da kaynağın anlatmadığı uyduları). src: [[ad, adres], …]
export const FILO = YENI.filter((a) => !a.ids).map((a) => ({ ...a, re: ['program', 'name', 'category'].filter((k) => a[k]).map((k) => [k, new RegExp(a[k])]), not: a.notProgram ? new RegExp(a.notProgram) : null }));
export const TEK = YENI.filter((a) => a.ids);
const BY = new Map([...TEK, ...AMAC].flatMap((a) => (a.ids || []).map((i) => [i, a])));
const filoOf = (id, g) => (g && FILO.find((a) => a.re.every(([k, re]) => re.test(g[k] || '')) && !(a.not && a.not.test(g.program || '')) && !(a.notIds || []).includes(id))) || null;
export const amacOf = (s) => BY.get(+(s.norad ?? s.id)) || filoOf(+(s.norad ?? s.id), s.gcat) || AMAC.find((a) => a.match && (a.match.test(s.name || '') || a.match.test((s.gcat && (s.gcat.plName || s.gcat.name)) || ''))) || null;
// GCAT kullanım alanı ("COM/MET-RO", "SIG?", "EW*") → sözlükteki adlar (i18n istatistik sözlüğü mis); belirsizlik işareti korunur
export function purposeOf(category, mis) {
  if (!category) return null;
  const unsure = /\?/.test(category), a = category.replace(/[?*]/g, '').split('/').map((k) => mis[k.trim()]).filter(Boolean);
  return a.length ? { text: a.join(', '), unsure } : null;
}
