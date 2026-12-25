// görev programları (/missions/programs): görev kayıtlarını (lib/gorevler.js, GCAT) adı, uzay aracı kodu, yük adları, roketi, türü ve
// tarihiyle açık kurallarla programlara ayırır. Saf modül (veri almaz): sunucu, betik ve test kullanır; istatistikler lib/programStats.js'te.
//
// KURAL BİÇİMİ. Bir programın `rule` alanı, VEYA ile bağlı kural listesidir; bir kuralın bütün koşulları VE ile sağlanmalıdır:
//   n: görev adı (m.n) · hw: uzay aracı/donanım kodu (m.hw) · p: yüklerden herhangi birinin adı · lv: roket (m.lv)
//   kind: görev türü (dizgi ya da dizi) · cc: görevin ülke anahtarlarından biri · from, to: fırlatma tarihi aralığı (YYYY-MM-DD, uçlar dahil)
// ÖNCELİK. Her görev EN FAZLA BİR programa girer: PROGRAMS sırasında kuralı sağlayan İLK program kazanır. Bu yüzden özel olan önce gelir
//   (Skylab, Apollo'dan önce; Galileo Jüpiter sondası STS-34 ile uçtuğu için Mekik'te kalır, Galileo seyrüsefer uydularına karışmaz). Hiçbir kural sağlanmazsa görev programsızdır.
// KARARLAR.
//   · Apollo: Saturn V ve Saturn IB'nin insansız denemeleri (Apollo 4, 5, 6), insanlı Apollo 7-17 ve Apollo-Soyuz Test Projesi (Apollo
//     komuta/servis modülüyle uçtu; Soyuz 19 ise Soyuz'da). Skylab'ın üç insanlı uçuşu da Apollo aracıyla uçtu ama Skylab'a yazılır.
//   · Soyuz: bütün Soyuz uzay aracı fırlatmaları (insanlı olanlar ve insansız denemeler, Soyuz MS-14 gibi); Progress, Soyuz'dan türese de
//     ayrı programdır. Soyuz roketi (Soyuz-U, Soyuz-2) bir program değildir: kural uzay aracına (hw) bakar.
//   · Crew Dragon: Dragon'un insanlı sürümü (DM-1 insansız denemesi, Demo-2, Crew-n, Axiom, Inspiration4, Polaris Dawn, Fram2); yük taşıyan
//     Dragon (COTS ve CRS) "Cargo Dragon"dur.
//   · Mekik: STS-51-L ve STS-107 gibi kayıp uçuşlar dahil bütün Space Shuttle fırlatmaları (Hubble, Galileo, Magellan ve ISS montajı dahil).
//   · ISS: yalnızca Rusya'nın Proton ve Soyuz ile gönderdiği modüller (Zarya, Zvezda, Pirs, Poisk, Nauka, Prichal); Amerikan, Avrupa ve
//     Japon modülleri mekikle gitti, Mekik programındadır.
//   · Ay'a ve gezegenlere giden Sovyet araçlarının adsız (Kosmos adlı ya da adsız) başarısız fırlatmaları donanım kodundan (E-6, 4V-1, 4M...)
//     bulunur ve ilgili programa yazılır.
//   · Sonuç (S/F/P) fırlatmanın sonucudur (GCAT); aracın sonraki görevi değil.
// İnsanlı bir yörünge uçuşunun hiçbir programa girmemesi bir hatadır: test bunu denetler.

export const GROUPS = ['crew', 'robotic', 'cargo', 'constellation'];

export const PROGRAMS = [
  // ——— insanlı uçuş ———
  {
    slug: 'skylab', group: 'crew', ag: ['NASA'], cc: ['US'], rule: [{ n: /^Skylab\b/ }],
    name: { en: 'Skylab', tr: 'Skylab' },
    desc: {
      en: 'Skylab was the first American space station. Its workshop went up on a Saturn V on 14 May 1973, and three crews then flew to it in Apollo spacecraft launched by Saturn IB rockets, staying 28, 59 and 84 days. The station re-entered in July 1979.',
      tr: 'Skylab, ABD’nin ilk uzay istasyonuydu. Atölye modülü 14 Mayıs 1973’te bir Saturn V ile fırlatıldı; ardından üç mürettebat, Saturn IB roketleriyle gönderilen Apollo araçlarıyla istasyona gitti ve 28, 59 ve 84 gün kaldı. İstasyon Temmuz 1979’da atmosfere girdi.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1973-027A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1973-032A'],
  },
  {
    slug: 'mercury', group: 'crew', ag: ['NASA'], cc: ['US'], rule: [{ hw: /^Mercury\b/ }, { n: /^Mercury-Redstone\b/ }],
    name: { en: 'Mercury', tr: 'Mercury' },
    desc: {
      en: 'Project Mercury was the first American human spaceflight programme, flying one-person capsules between 1961 and 1963. Two crewed flights were suborbital hops on Redstone rockets; four crewed flights reached orbit on Atlas rockets, after uncrewed tests. John Glenn’s Friendship 7 in February 1962 made him the first American in Earth orbit.',
      tr: 'Mercury Projesi, ABD’nin ilk insanlı uzay uçuşu programıydı ve 1961–1963 arasında tek kişilik kapsüllerle uçtu. İnsanlı uçuşların ikisi Redstone roketleriyle yapılan yörünge altı sıçramaydı; dördü ise insansız denemelerin ardından Atlas roketleriyle yörüngeye ulaştı. John Glenn, Şubat 1962’de Friendship 7 ile Dünya yörüngesine çıkan ilk Amerikalı oldu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1962-003A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1963-015A'],
  },
  {
    slug: 'vostok', group: 'crew', ag: ['OKB-1'], cc: ['SU'], rule: [{ hw: /^Vostok\b/ }, { n: /^Vostok [1-6]$/ }, { n: /^Korabl-Sputnik/ }],
    name: { en: 'Vostok', tr: 'Vostok' },
    desc: {
      en: 'Vostok was the first Soviet crewed spacecraft, launched on the Vostok rocket. Yuri Gagarin’s Vostok 1 on 12 April 1961 made him the first human in space, and Valentina Tereshkova on Vostok 6 in June 1963 became the first woman in space. Six crewed flights were made between 1961 and 1963, after uncrewed test flights.',
      tr: 'Vostok, Vostok roketiyle fırlatılan ilk Sovyet insanlı uzay aracıydı. Yuri Gagarin, 12 Nisan 1961’de Vostok 1 ile uzaya çıkan ilk insan oldu; Valentina Tereshkova ise Haziran 1963’te Vostok 6 ile uzaya çıkan ilk kadın oldu. 1961–1963 arasında, insansız denemelerin ardından altı insanlı uçuş yapıldı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1961-012A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1963-023A'],
  },
  {
    slug: 'voskhod', group: 'crew', ag: ['OKB-1'], cc: ['SU'], rule: [{ hw: /^Voskhod\b/ }, { n: /^Voskhod\b/ }],
    name: { en: 'Voskhod', tr: 'Voskhod' },
    desc: {
      en: 'Voskhod was a Soviet programme that adapted the Vostok capsule to carry more than one person; the uncrewed Kosmos test flights are counted too. Voskhod 1 in October 1964 flew the first multi-person crew, three cosmonauts. On Voskhod 2 in March 1965 Alexei Leonov made the first spacewalk.',
      tr: 'Voskhod, Vostok kapsülünü birden fazla kişiyi taşıyacak biçimde uyarlayan bir Sovyet programıydı; insansız Kosmos deneme uçuşları da sayılır. Ekim 1964’teki Voskhod 1, üç kozmonotla ilk çok kişilik mürettebatı uzaya taşıdı. Mart 1965’teki Voskhod 2 ile Aleksey Leonov ilk uzay yürüyüşünü yaptı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1964-065A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1965-022A'],
  },
  {
    slug: 'gemini', group: 'crew', ag: ['NASA'], cc: ['US'], rule: [{ hw: /^Gemini SC\d/ }],
    name: { en: 'Gemini', tr: 'Gemini' },
    desc: {
      en: 'Project Gemini flew two-person capsules on Titan II rockets in 1965 and 1966, between Mercury and Apollo. Its ten crewed flights tested long-duration flight, rendezvous, spacewalks and, on Gemini 8 in March 1966, the first docking of two spacecraft in orbit. The programme provided the techniques Apollo needed to reach the Moon.',
      tr: 'Gemini Projesi, Mercury ile Apollo arasında, 1965 ve 1966’da Titan II roketleriyle iki kişilik kapsüller uçurdu. On insanlı uçuşunda uzun süreli uçuş, buluşma, uzay yürüyüşü ve Mart 1966’daki Gemini 8 ile yörüngede iki aracın ilk kenetlenmesi denendi. Program, Apollo’nun Ay’a ulaşması için gereken teknikleri sağladı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1965-024A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1966-020A'],
  },
  {
    slug: 'apollo', group: 'crew', ag: ['NASA'], cc: ['US'], rule: [{ n: /^Apollo [4-9]$|^Apollo 1[0-7]$/ }, { n: /^Apollo-Soyuz/ }],
    name: { en: 'Apollo', tr: 'Apollo' },
    desc: {
      en: 'Apollo was the American programme that sent people to the Moon. Apollo 11 landed there on 20 July 1969, and six landings between 1969 and 1972 put twelve astronauts on the surface. Here it also covers the uncrewed Saturn tests (Apollo 4 to 6) and the 1975 Apollo–Soyuz Test Project, which docked an Apollo spacecraft with a Soyuz.',
      tr: 'Apollo, insanları Ay’a götüren Amerikan programıydı. Apollo 11, 20 Temmuz 1969’da Ay’a indi; 1969–1972 arasındaki altı iniş, on iki astronotu yüzeye çıkardı. Burada ayrıca insansız Saturn denemeleri (Apollo 4’ten 6’ya) ve bir Apollo aracını bir Soyuz’la kenetleyen 1975 Apollo–Soyuz Deneme Projesi de yer alır.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1969-059A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1972-096A'],
  },
  {
    slug: 'soyuz', group: 'crew', ag: ['Roscosmos'], cc: ['SU', 'RU'], rule: [{ hw: /^Soyuz (?!Rideshare)/ }, { n: /^Soyuz\b/ }],
    name: { en: 'Soyuz', tr: 'Soyuz' },
    desc: {
      en: 'Soyuz is the Soviet and then Russian crewed spacecraft, first launched uncrewed in 1966; Soyuz 1 carried Vladimir Komarov in April 1967 and he died when its parachute failed on landing. Redesigned several times, it has flown crews to Salyut, Mir and the International Space Station ever since. After the Space Shuttle retired in 2011 it was the only way to reach the ISS until Crew Dragon flew in 2020.',
      tr: 'Soyuz, Sovyet ve sonra Rus insanlı uzay aracıdır; ilk kez 1966’da insansız fırlatıldı; Soyuz 1, Nisan 1967’de Vladimir Komarov’u taşıdı ve paraşüt açılmadığı için Komarov inişte öldü. Birçok kez yeniden tasarlanan araç, o günden beri mürettebatları Salyut’a, Mir’e ve Uluslararası Uzay İstasyonu’na taşıdı. Uzay Mekiği 2011’de emekli olunca, 2020’de Crew Dragon uçana kadar ISS’ye ulaşmanın tek yoluydu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1967-037A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1975-065A'],
  },
  {
    slug: 'shuttle', group: 'crew', ag: ['NASA'], cc: ['US'], rule: [{ lv: /^Space Shuttle/, hw: /^OV-/ }],
    name: { en: 'Space Shuttle', tr: 'Uzay Mekiği' },
    desc: {
      en: 'The Space Shuttle was NASA’s reusable crewed spacecraft. It flew 135 missions between STS-1 on 12 April 1981 and STS-135 in July 2011, launching satellites and the Hubble Space Telescope and building the International Space Station. Five orbiters flew; Challenger was lost in 1986 and Columbia in 2003.',
      tr: 'Uzay Mekiği, NASA’nın yeniden kullanılabilir insanlı uzay aracıydı. 12 Nisan 1981’deki STS-1 ile Temmuz 2011’deki STS-135 arasında 135 görev yaptı; uyduları ve Hubble Uzay Teleskobu’nu fırlattı, Uluslararası Uzay İstasyonu’nu inşa etti. Beş yörünge aracı uçtu; Challenger 1986’da, Columbia 2003’te kayboldu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1981-034A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2011-031A'],
  },
  {
    slug: 'shenzhou', group: 'crew', ag: ['CMSA'], cc: ['CN'], rule: [{ n: /^Shenzhou/i }, { p: /^Shenzhou/i }],
    name: { en: 'Shenzhou', tr: 'Shenzhou' },
    desc: {
      en: 'Shenzhou is China’s crewed spacecraft, launched on the Long March 2F (Chang Zheng 2F). Shenzhou 5 carried Yang Liwei into orbit in October 2003, making China the third country to launch a person on its own rocket. Since 2021 Shenzhou crews have lived on the Tiangong space station.',
      tr: 'Shenzhou, Çin’in Uzun Yürüyüş 2F (Chang Zheng 2F) ile fırlatılan insanlı uzay aracıdır. Shenzhou 5, Ekim 2003’te Yang Liwei’i yörüngeye taşıdı ve Çin, kendi roketiyle insan gönderen üçüncü ülke oldu. 2021’den beri Shenzhou mürettebatları Tiangong uzay istasyonunda yaşıyor.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2003-045A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2005-040A'],
  },
  {
    slug: 'tiangong', group: 'crew', ag: ['CMSA'], cc: ['CN'], rule: [{ n: /^(Tiangong|Tianhe|Wentian|Mengtian)\b/ }],
    name: { en: 'Tiangong space station', tr: 'Tiangong uzay istasyonu' },
    desc: {
      en: 'Tiangong is the Chinese space station. The prototype laboratories Tiangong 1 (2011) and Tiangong 2 (2016) came first. The permanent station was built from the Tianhe core module, launched in April 2021, and the Wentian and Mengtian laboratory modules of 2022.',
      tr: 'Tiangong, Çin’in uzay istasyonudur. Önce Tiangong 1 (2011) ve Tiangong 2 (2016) deneme laboratuvarları uçtu. Kalıcı istasyon, Nisan 2021’de fırlatılan Tianhe çekirdek modülü ile 2022’deki Wentian ve Mengtian laboratuvar modüllerinden kuruldu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2021-035A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2022-085A'],
  },
  {
    slug: 'artemis', group: 'crew', ag: ['NASA'], cc: ['US'], rule: [{ n: /^Artemis [IVX\d]+$/ }],
    name: { en: 'Artemis', tr: 'Artemis' },
    desc: {
      en: 'Artemis is NASA’s programme to return people to the Moon, using the Space Launch System rocket and the Orion spacecraft. Artemis I flew Orion uncrewed around the Moon in late 2022. Artemis II, in April 2026, was the first crewed flight of the programme.',
      tr: 'Artemis, NASA’nın insanları yeniden Ay’a götürme programıdır; Space Launch System roketini ve Orion uzay aracını kullanır. Artemis I, 2022’nin sonlarında Orion’u insansız olarak Ay’ın çevresinde uçurdu. Nisan 2026’daki Artemis II, programın ilk insanlı uçuşuydu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2022-156A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2026-069A'],
  },
  {
    slug: 'crew-dragon', group: 'crew', ag: ['SpaceX'], cc: ['US'], rule: [{ kind: 'crew', hw: /^Dragon\b/ }, { n: /^Crew Dragon\b/ }],
    name: { en: 'Crew Dragon', tr: 'Crew Dragon' },
    desc: {
      en: 'Crew Dragon is SpaceX’s crewed spacecraft, launched on Falcon 9. Demo-2 on 30 May 2020 was the first crewed orbital launch from the United States since the last Space Shuttle flight in 2011, and Crew-1 began regular NASA flights that November. Private flights followed, among them Inspiration4 in 2021, the first all-civilian crew in orbit.',
      tr: 'Crew Dragon, SpaceX’in Falcon 9 ile fırlatılan insanlı uzay aracıdır. 30 Mayıs 2020’deki Demo-2, Amerika Birleşik Devletleri’nden 2011’deki son Uzay Mekiği uçuşundan sonraki ilk insanlı yörünge fırlatması oldu; Crew-1 aynı yılın Kasım ayında düzenli NASA uçuşlarını başlattı. Ardından özel uçuşlar geldi; bunlardan 2021’deki Inspiration4, yörüngedeki ilk tamamen sivil mürettebattı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2020-033A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2020-084A'],
  },
  {
    slug: 'starliner', group: 'crew', ag: ['Boeing'], cc: ['US'], rule: [{ n: /^(CST-100 )?Starliner\b/ }],
    name: { en: 'Starliner', tr: 'Starliner' },
    desc: {
      en: 'Starliner is Boeing’s CST-100 crew capsule, built for NASA’s Commercial Crew Program and launched on Atlas V. The first uncrewed test in December 2019 missed the space station, and the second, in May 2022, docked with it. The Crewed Flight Test in June 2024 carried two astronauts; after thruster problems the capsule returned uncrewed in September.',
      tr: 'Starliner, Boeing’in NASA’nın Ticari Mürettebat Programı için geliştirdiği ve Atlas V ile fırlatılan CST-100 mürettebat kapsülüdür. Aralık 2019’daki ilk insansız deneme uzay istasyonuna ulaşamadı, Mayıs 2022’deki ikincisi istasyona kenetlendi. Haziran 2024’teki İnsanlı Uçuş Denemesi iki astronotu taşıdı; iticilerdeki sorunlar nedeniyle kapsül Eylül’de insansız döndü.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2024-109A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2019-094A'],
  },
  {
    slug: 'salyut', group: 'crew', ag: ['OKB-1', 'TsKBM'], cc: ['SU'], rule: [{ n: /^Salyut\b/ }, { hw: /^(DOS[- ][1-6]\b|Almaz)/ }, { n: /^DOS 2\b/ }],
    name: { en: 'Salyut', tr: 'Salyut' },
    desc: {
      en: 'Salyut was the Soviet space station programme, and Salyut 1 in April 1971 was the first space station ever launched. Seven stations flew until 1982, all on Proton rockets: the civilian DOS stations (Salyut 1, 4, 6 and 7) and the military Almaz stations (Salyut 2, 3 and 5). Salyut 6 and 7 had two docking ports, which allowed visiting crews and resupply by Progress ships.',
      tr: 'Salyut, Sovyet uzay istasyonu programıydı ve Nisan 1971’deki Salyut 1, fırlatılan ilk uzay istasyonuydu. 1982’ye kadar yedi istasyon uçtu, hepsi Proton roketleriyle: sivil DOS istasyonları (Salyut 1, 4, 6 ve 7) ile askerî Almaz istasyonları (Salyut 2, 3 ve 5). Salyut 6 ve 7’nin iki kenetlenme portu vardı; bu sayede ziyaretçi mürettebatlar gelebildi ve Progress gemileriyle ikmal yapılabildi.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1971-032A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1982-033A'],
  },
  {
    slug: 'mir', group: 'crew', ag: ['Roscosmos'], cc: ['SU', 'RU'], rule: [{ n: /^(Mir|Kvant(-2)?|Kristall|Spektr|Priroda)$/ }],
    name: { en: 'Mir modules', tr: 'Mir modülleri' },
    desc: {
      en: 'Mir was the Soviet and then Russian modular space station. Its core module went up on 19 February 1986 and Kvant, Kvant-2, Kristall, Spektr and Priroda were added up to 1996; the Docking Module arrived on a Space Shuttle. Mir was occupied almost continuously from 1989 to 1999 and was brought down in March 2001.',
      tr: 'Mir, Sovyet ve sonra Rus modüler uzay istasyonuydu. Çekirdek modülü 19 Şubat 1986’da fırlatıldı; 1996’ya kadar Kvant, Kvant-2, Kristall, Spektr ve Priroda eklendi, Kenetlenme Modülü ise bir Uzay Mekiği ile geldi. Mir’de 1989–1999 arasında neredeyse kesintisiz mürettebat yaşadı; istasyon Mart 2001’de yörüngeden indirildi.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1986-017A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1987-030A'],
  },
  {
    slug: 'iss', group: 'crew', ag: ['Roscosmos'], cc: ['RU'], rule: [{ n: /^(Zarya|Zvezda|Pirs|Poisk|Nauka|Prichal)\b/ }],
    name: { en: 'ISS Russian modules', tr: 'ISS Rus modülleri' },
    desc: {
      en: 'The International Space Station is built from modules launched by several partners. Russia sent its own on Proton and Soyuz rockets: Zarya (November 1998), the station’s first module, then Zvezda, Pirs, Poisk, Nauka and Prichal. The American, European and Japanese modules went up on the Space Shuttle and are counted there; the station has been continuously occupied since November 2000.',
      tr: 'Uluslararası Uzay İstasyonu, birkaç ortağın fırlattığı modüllerden kuruldu. Rusya kendi modüllerini Proton ve Soyuz roketleriyle gönderdi: istasyonun ilk modülü Zarya (Kasım 1998), ardından Zvezda, Pirs, Poisk, Nauka ve Prichal. Amerikan, Avrupa ve Japon modülleri Uzay Mekiği ile gitti ve orada sayılır; istasyonda Kasım 2000’den beri kesintisiz mürettebat yaşıyor.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1998-067A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2000-037A'],
  },
  // ——— robotik keşif ———
  {
    slug: 'luna', group: 'robotic', ag: ['OKB-1', 'Lavochkin'], cc: ['SU', 'RU'], rule: [{ n: /^Luna\b/ }, { hw: /^E-[1-8]/ }],
    name: { en: 'Luna', tr: 'Luna' },
    desc: {
      en: 'Luna was the Soviet lunar programme. Luna 2 was the first spacecraft to reach the Moon (1959), Luna 3 photographed its far side, and Luna 9 made the first soft landing in 1966. Luna 16 returned the first robotic lunar sample in 1970 and Luna 17 delivered the Lunokhod 1 rover; Russia’s Luna 25 followed in 2023 but crashed.',
      tr: 'Luna, Sovyetler Birliği’nin Ay programıydı. Luna 2, Ay’a ulaşan ilk uzay aracı oldu (1959), Luna 3 Ay’ın uzak yüzünü görüntüledi, Luna 9 ise 1966’da ilk yumuşak inişi yaptı. Luna 16, 1970’te robotla toplanmış ilk Ay örneğini getirdi; Luna 17 ise Lunokhod 1 gezgin aracını taşıdı; Rusya’nın Luna 25’i de 2023’te uçtu ama Ay’a çakıldı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1959-014A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1966-006A'],
  },
  {
    slug: 'venera', group: 'robotic', ag: ['Lavochkin'], cc: ['SU'], rule: [{ n: /^(AMS )?Venera/ }, { p: /^(AMS )?Venera|^SA Veneri/ }, { hw: /^(1VA|2MV-[12]|3MV-[13]|4V-1|4V-2)\b/ }, { n: /^Kosmos-96$/ }],
    name: { en: 'Venera', tr: 'Venera' },
    desc: {
      en: 'Venera was the Soviet series of Venus probes, launched from 1961 to 1983. Venera 4 sent back the first direct measurements from another planet’s atmosphere in 1967, and Venera 7 made the first soft landing on another planet in 1970. Venera 9 and 10 returned the first pictures from the surface of Venus in 1975.',
      tr: 'Venera, 1961–1983 arasında fırlatılan Sovyet Venüs sondaları dizisiydi. Venera 4, 1967’de başka bir gezegenin atmosferinden ilk doğrudan ölçümleri gönderdi; Venera 7, 1970’te başka bir gezegene ilk yumuşak inişi yaptı. Venera 9 ve 10, 1975’te Venüs yüzeyinden ilk görüntüleri getirdi.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1970-060A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1975-050A'],
  },
  {
    slug: 'mars-soviet', group: 'robotic', ag: ['Lavochkin'], cc: ['SU', 'RU'], rule: [{ n: /^(Mars-\d|Fobos)/ }, { n: /^Zond-2$/ }, { hw: /^(1M|2M|2MV-[34]|4M|3MS|3MP|M1|1F)\b/ }],
    name: { en: 'Mars and Phobos (USSR and Russia)', tr: 'Mars ve Phobos (SSCB ve Rusya)' },
    desc: {
      en: 'The Soviet and Russian Mars missions began with the failed launches of 1960 and 1962 and Mars 1, which lost contact in 1963. Mars 2 and 3 in 1971 were the first spacecraft to reach the Martian surface, though Mars 3 transmitted for only seconds. Phobos 2 entered Mars orbit in 1989, and Mars-96 and Fobos-Grunt both failed to leave Earth orbit.',
      tr: 'Sovyet ve Rus Mars görevleri, 1960 ve 1962’deki başarısız fırlatmalarla ve 1963’te bağlantısı kopan Mars 1 ile başladı. 1971’deki Mars 2 ve 3, Mars yüzeyine ulaşan ilk araçlardı; Mars 3 yalnızca birkaç saniye veri gönderebildi. Fobos 2, 1989’da Mars yörüngesine girdi; Mars-96 ve Fobos-Grunt ise Dünya yörüngesinden ayrılamadı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1971-049A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1988-059A'],
  },
  {
    slug: 'mariner', group: 'robotic', ag: ['NASA', 'JPL'], cc: ['US'], rule: [{ n: /^Mariner\b/ }, { hw: /^Mariner\b/ }],
    name: { en: 'Mariner', tr: 'Mariner' },
    desc: {
      en: 'Mariner was NASA’s first series of planetary probes, built by the Jet Propulsion Laboratory. Mariner 2 made the first successful flyby of another planet, Venus, in 1962, and Mariner 4 returned the first close pictures of Mars in 1965. Mariner 9 became the first spacecraft to orbit another planet, Mars, in 1971, and Mariner 10 was the first to visit Mercury.',
      tr: 'Mariner, NASA’nın Jet Propulsion Laboratory’de yapılan ilk gezegen sondaları dizisiydi. Mariner 2, 1962’de başka bir gezegenin, Venüs’ün yakınından başarıyla geçen ilk araç oldu; Mariner 4, 1965’te Mars’ın ilk yakın görüntülerini getirdi. Mariner 9, 1971’de başka bir gezegenin, Mars’ın yörüngesine giren ilk araç, Mariner 10 ise Merkür’e giden ilk araç oldu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1962-041A', 'https://science.nasa.gov/mission/mariner-2/'],
  },
  {
    slug: 'pioneer', group: 'robotic', ag: ['NASA'], cc: ['US'], rule: [{ n: /^(Able\/)?Pioneer\b/ }, { hw: /^Pioneer\b/ }],
    name: { en: 'Pioneer', tr: 'Pioneer' },
    desc: {
      en: 'Pioneer was a long NASA series of deep-space probes, from the first lunar attempts of 1958 to Pioneer Venus in 1978. Pioneer 10 became the first spacecraft to fly past Jupiter in 1973, and Pioneer 11 the first to fly past Saturn in 1979. Pioneers 6 to 9 were placed in orbit around the Sun to study the solar wind.',
      tr: 'Pioneer, NASA’nın 1958’deki ilk Ay denemelerinden 1978’deki Pioneer Venus’e uzanan uzun bir derin uzay sondaları dizisiydi. Pioneer 10, 1973’te Jüpiter’in yakınından geçen ilk araç, Pioneer 11 ise 1979’da Satürn’ün yakınından geçen ilk araç oldu. Pioneer 6’dan 9’a kadar olanlar, güneş rüzgârını incelemek için Güneş çevresinde yörüngeye yerleştirildi.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1972-012A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1978-051A'],
  },
  {
    slug: 'ranger', group: 'robotic', ag: ['NASA', 'JPL'], cc: ['US'], rule: [{ n: /^Ranger\b/ }],
    name: { en: 'Ranger', tr: 'Ranger' },
    desc: {
      en: 'Ranger was a NASA series of nine lunar probes launched between 1961 and 1965, designed to photograph the Moon until they crashed into it. The first six failed in various ways. Rangers 7, 8 and 9 then sent back more than 17,000 images in 1964 and 1965, which helped plan the Apollo landings.',
      tr: 'Ranger, 1961–1965 arasında fırlatılan, Ay’a çakılana kadar yüzeyini fotoğraflamak üzere tasarlanmış dokuz Ay sondasından oluşan bir NASA dizisiydi. İlk altısı çeşitli nedenlerle başarısız oldu. Ranger 7, 8 ve 9 ise 1964 ve 1965’te 17.000’den fazla görüntü gönderdi; bunlar Apollo inişlerinin planlanmasına yardımcı oldu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1964-041A', 'https://science.nasa.gov/mission/ranger-7/'],
  },
  {
    slug: 'surveyor', group: 'robotic', ag: ['NASA', 'JPL'], cc: ['US'], rule: [{ n: /^Surveyor\b/ }, { hw: /^Surveyor\b/ }],
    name: { en: 'Surveyor', tr: 'Surveyor' },
    desc: {
      en: 'Surveyor was a NASA series of lunar soft landers flown in 1966 to 1968 to prepare for Apollo. Surveyor 1 made the first American soft landing on the Moon on 2 June 1966, and five of the seven landers reached the surface successfully. Apollo 12’s astronauts later visited Surveyor 3; test launches with Surveyor models are counted too.',
      tr: 'Surveyor, 1966–1968’de Apollo’ya hazırlık için uçurulan Ay yumuşak iniş araçlarından oluşan bir NASA dizisiydi. Surveyor 1, 2 Haziran 1966’da Ay’a ilk Amerikan yumuşak inişini yaptı; yedi araçtan beşi yüzeye başarıyla ulaştı. Apollo 12 astronotları daha sonra Surveyor 3’ü ziyaret etti; Surveyor modelleriyle yapılan deneme fırlatmaları da sayılır.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1966-045A', 'https://science.nasa.gov/mission/surveyor-1/'],
  },
  {
    slug: 'lunar-orbiter', group: 'robotic', ag: ['NASA'], cc: ['US'], rule: [{ n: /^Lunar Orbiter\b/ }],
    name: { en: 'Lunar Orbiter', tr: 'Lunar Orbiter' },
    desc: {
      en: 'Lunar Orbiter was a series of five NASA spacecraft that orbited the Moon in 1966 and 1967 to map possible Apollo landing sites. All five reached lunar orbit, and together they photographed nearly the whole surface, including the far side. Lunar Orbiter 1 took the first picture of Earth rising over the Moon’s horizon.',
      tr: 'Lunar Orbiter, olası Apollo iniş yerlerini haritalamak için 1966 ve 1967’de Ay çevresinde dönen beş NASA aracından oluşan bir dizidir. Beşi de Ay yörüngesine ulaştı ve birlikte uzak yüz dahil yüzeyin neredeyse tamamını fotoğrafladı. Lunar Orbiter 1, Dünya’nın Ay ufkundan doğuşunun ilk fotoğrafını çekti.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1966-073A', 'https://science.nasa.gov/mission/lunar-orbiter-1/'],
  },
  {
    slug: 'viking', group: 'robotic', ag: ['NASA'], cc: ['US'], rule: [{ n: /^Viking\b/ }],
    name: { en: 'Viking', tr: 'Viking' },
    desc: {
      en: 'Viking was NASA’s first Mars lander programme. Two identical missions, each an orbiter with a lander, were launched on Titan IIIE rockets in 1975. Viking 1 landed on 20 July 1976 and Viking 2 on 3 September; the landers carried experiments that looked for signs of life and returned the first lasting surface pictures of Mars.',
      tr: 'Viking, NASA’nın ilk Mars iniş aracı programıydı. Her biri bir yörünge aracı ve bir iniş aracından oluşan iki özdeş görev, 1975’te Titan IIIE roketleriyle fırlatıldı. Viking 1 20 Temmuz 1976’da, Viking 2 3 Eylül’de indi; iniş araçları yaşam izi arayan deneyler taşıdı ve Mars yüzeyinden ilk kalıcı görüntüleri getirdi.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1975-075A', 'https://science.nasa.gov/mission/viking-1/'],
  },
  {
    slug: 'voyager', group: 'robotic', ag: ['NASA', 'JPL'], cc: ['US'], rule: [{ n: /^Voyager\b/ }],
    name: { en: 'Voyager', tr: 'Voyager' },
    desc: {
      en: 'Voyager 2 and Voyager 1 were launched in August and September 1977 to study the outer planets. Voyager 2 is the only spacecraft to have visited Uranus (1986) and Neptune (1989). Both have since left the heliosphere and travel through interstellar space.',
      tr: 'Voyager 2 ve Voyager 1, dış gezegenleri incelemek için Ağustos ve Eylül 1977’de fırlatıldı. Voyager 2, Uranüs’ü (1986) ve Neptün’ü (1989) ziyaret eden tek araçtır. İkisi de sonrasında güneş küresinden (heliosfer) çıktı ve yıldızlar arası uzayda yol alıyor.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1977-084A', 'https://science.nasa.gov/mission/voyager/'],
  },
  {
    slug: 'change', group: 'robotic', ag: ['CNSA'], cc: ['CN'], rule: [{ n: /^(Chang.e|CE-5T1|Queqiao)/i }],
    name: { en: 'Chang’e', tr: 'Chang’e' },
    desc: {
      en: 'Chang’e is China’s lunar exploration programme, named after the Moon goddess. Chang’e 3 made the first soft landing on the Moon since 1976 in December 2013, and Chang’e 4 landed on the far side in January 2019 with the help of the Queqiao relay satellite. Chang’e 5 returned lunar samples in 2020, and Chang’e 6 brought back the first samples from the far side in 2024.',
      tr: 'Chang’e, adını Ay tanrıçasından alan Çin’in Ay keşif programıdır. Chang’e 3, Aralık 2013’te 1976’dan beri Ay’a ilk yumuşak inişi yaptı; Chang’e 4, Ocak 2019’da Queqiao röle uydusunun yardımıyla Ay’ın uzak yüzüne indi. Chang’e 5 2020’de Ay örnekleri getirdi, Chang’e 6 ise 2024’te uzak yüzden ilk örnekleri Dünya’ya ulaştırdı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2018-103A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2020-087A'],
  },
  {
    slug: 'chandrayaan', group: 'robotic', ag: ['ISRO'], cc: ['IN'], rule: [{ n: /^Chandra+yaa?n/i }],
    name: { en: 'Chandrayaan', tr: 'Chandrayaan' },
    desc: {
      en: 'Chandrayaan is the Indian Space Research Organisation’s lunar programme. Chandrayaan 1, an orbiter, flew in 2008 and 2009. The lander of Chandrayaan 2 crashed in September 2019, and Chandrayaan 3 landed near the lunar south pole on 23 August 2023, making India the fourth country to land on the Moon.',
      tr: 'Chandrayaan, Hindistan Uzay Araştırma Örgütü’nün (ISRO) Ay programıdır. Bir yörünge aracı olan Chandrayaan 1, 2008–2009’da uçtu. Chandrayaan 2’nin iniş aracı Eylül 2019’da çakıldı; Chandrayaan 3 ise 23 Ağustos 2023’te Ay’ın güney kutbu yakınına inerek Hindistan’ı Ay’a inen dördüncü ülke yaptı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2008-052A', 'https://www.isro.gov.in/'],
  },
  {
    slug: 'hayabusa', group: 'robotic', ag: ['JAXA'], cc: ['JP'], rule: [{ n: /^(MUSES C|Hayabusa)/ }, { p: /^Hayabusa/ }],
    name: { en: 'Hayabusa', tr: 'Hayabusa' },
    desc: {
      en: 'Hayabusa is the Japanese asteroid sample-return programme. Hayabusa, launched in 2003, collected material from asteroid Itokawa and returned it in June 2010, the first sample from an asteroid. Hayabusa2, launched in December 2014, brought samples of asteroid Ryugu back in December 2020.',
      tr: 'Hayabusa, Japonya’nın asteroit örnek getirme programıdır. 2003’te fırlatılan Hayabusa, Itokawa asteroidinden malzeme topladı ve onu Haziran 2010’da Dünya’ya getirdi; bu, bir asteroitten alınan ilk örnekti. Aralık 2014’te fırlatılan Hayabusa2 ise Ryugu asteroidinin örneklerini Aralık 2020’de getirdi.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2003-019A', 'https://science.nasa.gov/mission/hayabusa/'],
  },
  // ——— ikmal ———
  {
    slug: 'progress', group: 'cargo', ag: ['Roscosmos'], cc: ['SU', 'RU'], rule: [{ n: /^Progress\b/ }],
    name: { en: 'Progress', tr: 'Progress' },
    desc: {
      en: 'Progress is the uncrewed Russian cargo ship, derived from the Soyuz spacecraft. The first one flew to Salyut 6 in January 1978, and Progress ships have since supplied Salyut 7, Mir and the International Space Station with fuel, water, food and equipment. They are launched on Soyuz rockets and burn up when they are discarded.',
      tr: 'Progress, Soyuz uzay aracından türetilmiş insansız Rus yük gemisidir. İlki Ocak 1978’de Salyut 6’ya uçtu; o günden beri Progress gemileri Salyut 7’ye, Mir’e ve Uluslararası Uzay İstasyonu’na yakıt, su, yiyecek ve donanım taşıdı. Soyuz roketleriyle fırlatılırlar ve işleri bitince atılıp atmosferde yanarlar.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1978-008A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2016-024A'],
  },
  {
    slug: 'cargo-dragon', group: 'cargo', ag: ['SpaceX'], cc: ['US'], rule: [{ n: /^Dragon (CRS|C[12]\b|Qual)/ }],
    name: { en: 'Cargo Dragon', tr: 'Cargo Dragon' },
    desc: {
      en: 'Cargo Dragon is SpaceX’s resupply spacecraft, launched on Falcon 9 for NASA’s Commercial Resupply Services. In May 2012 it became the first private spacecraft to reach the International Space Station, and it can return cargo to Earth. Its seventh operational mission, CRS-7, was lost in June 2015 when the rocket failed.',
      tr: 'Cargo Dragon, NASA’nın Ticari İkmal Hizmetleri için Falcon 9 ile fırlatılan SpaceX ikmal aracıdır. Mayıs 2012’de Uluslararası Uzay İstasyonu’na ulaşan ilk özel uzay aracı oldu ve Dünya’ya yük de getirebiliyor. Yedinci operasyonel görevi CRS-7, Haziran 2015’te roketin arızalanmasıyla kayboldu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2012-054A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2010-066A'],
  },
  {
    slug: 'cygnus', group: 'cargo', ag: ['Orbital Sciences', 'Northrop Grumman'], cc: ['US'], rule: [{ hw: /^Cygnus\b/ }, { n: /^(Cygnus|S\.S\.|SS )/ }],
    name: { en: 'Cygnus', tr: 'Cygnus' },
    desc: {
      en: 'Cygnus is an uncrewed cargo spacecraft built by Orbital Sciences, later Northrop Grumman, for NASA. After a demonstration flight in 2013 it flew resupply missions to the International Space Station, launched on Antares, Atlas V and Falcon 9 rockets. Each spacecraft is named after a late astronaut, and the third mission was lost in October 2014 when its Antares rocket failed.',
      tr: 'Cygnus, NASA için Orbital Sciences’ın, sonra Northrop Grumman’ın yaptığı insansız yük aracıdır. 2013’teki gösteri uçuşundan sonra Antares, Atlas V ve Falcon 9 roketleriyle Uluslararası Uzay İstasyonu’na ikmal görevleri yaptı. Her araca vefat etmiş bir astronotun adı verilir; üçüncü görev, Antares roketi Ekim 2014’te arızalandığı için kayboldu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2013-051A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2014-003A'],
  },
  {
    slug: 'tianzhou', group: 'cargo', ag: ['CMSA'], cc: ['CN'], rule: [{ n: /^Tianzhou\b/ }],
    name: { en: 'Tianzhou', tr: 'Tianzhou' },
    desc: {
      en: 'Tianzhou is China’s uncrewed cargo spacecraft, launched on the Long March 7 (Chang Zheng 7). Tianzhou 1 flew in April 2017 and docked with the Tiangong 2 laboratory. Since 2021 Tianzhou ships have resupplied the Tiangong space station with fuel and supplies.',
      tr: 'Tianzhou, Çin’in Uzun Yürüyüş 7 (Chang Zheng 7) ile fırlatılan insansız yük aracıdır. Tianzhou 1 Nisan 2017’de uçtu ve Tiangong 2 laboratuvarına kenetlendi. 2021’den beri Tianzhou gemileri Tiangong uzay istasyonuna yakıt ve malzeme taşıyor.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2017-021A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2021-046A'],
  },
  {
    slug: 'htv', group: 'cargo', ag: ['JAXA'], cc: ['JP'], rule: [{ n: /^HTV\b/ }],
    name: { en: 'HTV (Kounotori)', tr: 'HTV (Kounotori)' },
    desc: {
      en: 'The H-II Transfer Vehicle, called Kounotori (white stork), is the Japanese cargo spacecraft for the International Space Station. Nine flights on the H-IIB rocket took place between 2009 and 2020, and the improved HTV-X followed on the H3 in 2025. Unlike Progress, it is grasped by the station’s robotic arm rather than docking itself.',
      tr: 'Kounotori (beyaz leylek) adıyla bilinen H-II Transfer Vehicle (HTV), Japonya’nın Uluslararası Uzay İstasyonu için yük aracıdır. 2009–2020 arasında H-IIB roketiyle dokuz uçuş yapıldı; geliştirilmiş HTV-X ise 2025’te H3 ile onu izledi. Progress’in aksine kendisi kenetlenmez, istasyonun robot koluyla yakalanır.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2009-048A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2020-030A'],
  },
  {
    slug: 'atv', group: 'cargo', ag: ['ESA'], cc: ['I-ESA'], rule: [{ n: /^ATV\b/ }],
    name: { en: 'ATV', tr: 'ATV' },
    desc: {
      en: 'The Automated Transfer Vehicle was ESA’s cargo spacecraft for the International Space Station, launched on Ariane 5 rockets from Kourou. Five were flown between 2008 and 2014, named Jules Verne, Johannes Kepler, Edoardo Amaldi, Albert Einstein and Georges Lemaître. Besides delivering supplies, an ATV could raise the station’s orbit with its engines.',
      tr: 'Automated Transfer Vehicle (ATV), ESA’nın Uluslararası Uzay İstasyonu için Kourou’dan Ariane 5 roketleriyle fırlattığı yük aracıydı. 2008–2014 arasında beş tane uçtu: Jules Verne, Johannes Kepler, Edoardo Amaldi, Albert Einstein ve Georges Lemaître. Malzeme taşımanın yanı sıra, motorlarıyla istasyonun yörüngesini yükseltebiliyordu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2008-008A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2014-044A'],
  },
  // ——— takımyıldızlar ———
  {
    slug: 'starlink', group: 'constellation', ag: ['SpaceX'], cc: ['US'], rule: [{ n: /^Starlink\b/ }, { hw: /^Starlink\b/ }],
    name: { en: 'Starlink', tr: 'Starlink' },
    desc: {
      en: 'Starlink is SpaceX’s satellite internet constellation, the largest ever launched. Prototype satellites flew in 2018, and the first batch of 60 went up on Falcon 9 on 24 May 2019. Satellites are launched in batches of dozens at a time, and the Falcon 9 first stage is usually recovered and reused.',
      tr: 'Starlink, SpaceX’in uydu interneti takımyıldızıdır ve şimdiye kadar fırlatılmış en büyüğüdür. Deneme uyduları 2018’de uçtu; ilk 60’lık küme 24 Mayıs 2019’da Falcon 9 ile fırlatıldı. Uydular her seferinde onlarcası birden fırlatılır ve Falcon 9’un birinci kademesi çoğunlukla kurtarılıp yeniden kullanılır.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2019-029A', 'https://www.starlink.com/'],
  },
  {
    slug: 'oneweb', group: 'constellation', ag: ['OneWeb'], cc: ['GB'], rule: [{ n: /^OneWeb\b/ }, { hw: /^OneWeb\b/ }],
    name: { en: 'OneWeb', tr: 'OneWeb' },
    desc: {
      en: 'OneWeb is a satellite internet constellation in low Earth orbit. Its first six satellites flew on a Soyuz from Kourou in February 2019, and further Soyuz launches followed until the company went bankrupt in March 2020. After it was rescued, launches resumed in December 2022 on Falcon 9 and later on other rockets.',
      tr: 'OneWeb, alçak Dünya yörüngesinde bir uydu interneti takımyıldızıdır. İlk altı uydusu Şubat 2019’da Kourou’dan bir Soyuz ile uçtu; şirket Mart 2020’de iflas edene kadar Soyuz fırlatmaları sürdü. Kurtarılmasının ardından fırlatmalar Aralık 2022’de Falcon 9 ile, sonra başka roketlerle yeniden başladı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2019-010A', 'https://oneweb.net/'],
  },
  {
    slug: 'gps', group: 'constellation', ag: ['US Space Force'], cc: ['US'], rule: [{ n: /^(GPS|Navstar)\b/ }, { hw: /^(Navstar|GPS)\b/ }],
    name: { en: 'GPS (Navstar)', tr: 'GPS (Navstar)' },
    desc: {
      en: 'The Global Positioning System, originally called Navstar, is the American satellite navigation system run by the US Space Force. The first satellite went up on 22 February 1978, and the full constellation of 24 satellites was complete in 1995. New generations of satellites have replaced the older ones since, the latest being GPS III.',
      tr: 'Başlangıçta Navstar adıyla anılan Küresel Konumlama Sistemi (GPS), ABD Uzay Kuvvetleri’nin işlettiği Amerikan uydu seyrüsefer sistemidir. İlk uydu 22 Şubat 1978’de fırlatıldı; 24 uydulu tam takımyıldız 1995’te tamamlandı. O günden beri eski uyduların yerini yeni kuşaklar aldı; sonuncusu GPS III’tür.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1978-020A', 'https://www.gps.gov/systems/gps/space/'],
  },
  {
    slug: 'glonass', group: 'constellation', ag: ['Roscosmos'], cc: ['SU', 'RU'], rule: [{ hw: /^(Uragan|Glonass)/ }, { n: /^Glonass/ }],
    name: { en: 'GLONASS', tr: 'GLONASS' },
    desc: {
      en: 'GLONASS is the Soviet and then Russian satellite navigation system. The first satellites were launched on Proton rockets in October 1982, and the constellation was complete in the mid-1990s. It declined after the Soviet collapse and was restored to a full constellation of 24 satellites in 2011.',
      tr: 'GLONASS, Sovyet ve sonra Rus uydu seyrüsefer sistemidir. İlk uydular Ekim 1982’de Proton roketleriyle fırlatıldı ve takımyıldız 1990’ların ortasında tamamlandı. Sovyetler Birliği’nin dağılmasından sonra zayıfladı ve 2011’de 24 uydulu tam takımyıldıza yeniden kavuşturuldu.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1982-100A', 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2011-055A'],
  },
  {
    slug: 'galileo', group: 'constellation', ag: ['ESA', 'EU'], cc: ['I-ESA', 'I-EU'], rule: [{ n: /^(Galileo\b|GIOVE)/ }, { hw: /^(Galileo|GSTB|GIOVE)/ }],
    name: { en: 'Galileo (navigation)', tr: 'Galileo (seyrüsefer)' },
    desc: {
      en: 'Galileo is the European Union’s satellite navigation system, built by the European Space Agency. Two test satellites, GIOVE-A and GIOVE-B, flew in 2005 and 2008, followed by the first operational satellites in October 2011. Initial services began in December 2016, and the satellites have been launched on Soyuz, Ariane 5 and Falcon 9 rockets.',
      tr: 'Galileo, Avrupa Birliği’nin Avrupa Uzay Ajansı’nın kurduğu uydu seyrüsefer sistemidir. İki deneme uydusu GIOVE-A ve GIOVE-B 2005 ve 2008’de uçtu; ilk operasyonel uydular Ekim 2011’de fırlatıldı. İlk hizmetler Aralık 2016’da başladı; uydular Soyuz, Ariane 5 ve Falcon 9 roketleriyle fırlatıldı.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2011-060A', 'https://www.esa.int/Applications/Satellite_navigation/Galileo/What_is_Galileo'],
  },
  {
    slug: 'beidou', group: 'constellation', ag: ['CNSA', 'CSNO'], cc: ['CN'], rule: [{ n: /^(Beidou|BeiDou|BDS)/i }, { p: /^Beidou/i }, { hw: /^Beidou/i }],
    name: { en: 'BeiDou', tr: 'BeiDou' },
    desc: {
      en: 'BeiDou is China’s satellite navigation system. Three experimental satellites flew in 2000 and 2003, a regional system followed from 2007 to 2012, and the global BeiDou-3 constellation was completed with the final satellite launched in June 2020. Its satellites orbit at several altitudes, including geostationary and inclined geosynchronous orbits.',
      tr: 'BeiDou, Çin’in uydu seyrüsefer sistemidir. 2000 ve 2003’te üç deneme uydusu uçtu; 2007–2012 arasında bölgesel bir sistem kuruldu ve küresel BeiDou-3 takımyıldızı, Haziran 2020’de fırlatılan son uyduyla tamamlandı. Uyduları, yer eşzamanlı ve eğik yer eşzamanlı yörüngeler dahil birkaç farklı yükseklikte döner.',
    },
    src: ['https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=2018-018A', 'http://en.beidou.gov.cn/'],
  },
];

// bir kural bir göreve uyar mı (koşulların hepsi)
export function ruleMatches(r, m) {
  if (r.n && !r.n.test(m.n || '')) return false;
  if (r.hw && !r.hw.test(m.hw || m.n || '')) return false;                 // hw yalnız addan farklıysa yazılı ("E-6 No. 2")
  if (r.lv && !r.lv.test(m.lv || '')) return false;
  if (r.p && !(m.p || []).some((x) => r.p.test(x.n || ''))) return false;
  if (r.kind && ![].concat(r.kind).includes(m.kind)) return false;
  if (r.cc && !(m.cc || []).includes(r.cc)) return false;
  if (r.from && m.d < r.from) return false;
  if (r.to && m.d > r.to) return false;
  return true;
}
// görevin programı: PROGRAMS sırasında kuralı sağlayan ilk program, yoksa null
export const programOf = (m) => PROGRAMS.find((p) => p.rule.some((r) => ruleMatches(r, m))) || null;
export const programBySlug = (slug) => PROGRAMS.find((p) => p.slug === String(slug)) || null;
