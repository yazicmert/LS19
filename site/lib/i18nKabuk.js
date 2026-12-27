// her sayfanın kabuğunda tarayıcıda gereken az sayıda metin (tema düğmeleri, arama kutusu, 404 ve genel hata). Ayrı dosyada durur: bütün sözlük
// (lib/i18n.js, iki dil, ~80 KB sıkıştırılmış) yalnız bu birkaç satır için her sayfaya inmesin. i18n.js bunları kendi sözlüğüne katar, metin tek yerdedir.
const K = {
  en: {
    skip: 'Skip to content',
    theme: { label: 'Colour theme', system: 'Match system theme', light: 'Light theme', dark: 'Dark theme' },
    search: { label: 'Search lookstar19: telescopes, satellites, rockets, missions, planets, asteroids and more', ph: 'Search the library', loading: 'Loading the index…', error: 'The search index could not be loaded.' },
    errAny: { errTitle: 'This page did not load', errBody: 'Something went wrong while the page was being built. Try again in a moment.', retry: 'Try again', back: 'Home' },
    errWait: { errTitle: 'Updating the data', errBody: 'The data for this page is not ready yet. The page opens by itself as soon as it is.', list: 'Updating the data. The list loads by itself in a moment.' },
    nf: {
      title: 'Not in this circular',
      body: 'There is no page at this address. The link may be old or mistyped. The home page leads to the satellites, launches, missions, planets and asteroids.',
      home: 'Home',
      index: 'Satellites',
    },
  },
  tr: {
    skip: 'İçeriğe geç',
    theme: { label: 'Renk teması', system: 'Sistem temasına uy', light: 'Açık tema', dark: 'Koyu tema' },
    search: { label: 'lookstar19’da ara: teleskoplar, uydular, roketler, görevler, gezegenler, asteroitler ve ötesi', ph: 'Kütüphanede ara', loading: 'Dizin yükleniyor…', error: 'Arama dizini yüklenemedi.' },
    errAny: { errTitle: 'Sayfa yüklenmedi', errBody: 'Sayfa kurulurken bir sorun çıktı. Biraz sonra yeniden dene.', retry: 'Yeniden dene', back: 'Ana sayfa' },
    errWait: { errTitle: 'Veriler güncelleniyor', errBody: 'Bu sayfanın verisi henüz hazır değil. Hazır olunca sayfa kendiliğinden açılır.', list: 'Veriler güncelleniyor. Liste birazdan kendiliğinden yüklenir.' },
    nf: {
      title: 'Bu sirkülerde yok',
      body: 'Bu adreste bir sayfa yok. Bağlantı eskimiş ya da yanlış yazılmış olabilir. Ana sayfadan uydulara, fırlatmalara, görevlere, gezegenlere ve asteroitlere geçebilirsin.',
      home: 'Ana sayfa',
      index: 'Uydular',
    },
  },
};
export const kabuk = (lang) => (lang === 'tr' ? K.tr : K.en);
