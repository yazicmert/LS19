// GCAT'in İngilizce kurum adlarından Türkçe sayfada Türkçesi yazılanlar: Türk kurumları (GCAT'in yerel adı aksansız ve yer yer yanlış
// yazılı: "Milli Savnunma Bakanligi") ve ad değil açıklama olan "Unknown …" kayıtları. Öteki kurumlar iki dilde de kaynağın adıyla kalır. Saf
const TR = {
  'Turkish Ministry of National Defense': 'Türkiye Millî Savunma Bakanlığı', MND: 'MSB',
  'Istanbul Technical University': 'İstanbul Teknik Üniversitesi', 'ITU SSDTL': 'İTÜ',
  'STRC Space Technologies Research Institute': 'TÜBİTAK Uzay Teknolojileri Araştırma Enstitüsü', 'TUBITAK-UZAY': 'TÜBİTAK UZAY',
  'STRC Information Technologies and Electronics Institute': 'TÜBİTAK Bilgi Teknolojileri ve Elektronik Araştırma Enstitüsü', 'TUBITAK-BILTEN': 'TÜBİTAK BİLTEN',
  'Turksat Satellite Comm. and Cable TV Operation AS': 'Türksat Uydu Haberleşme Kablo TV ve İşletme A.Ş.', Turksat: 'Türksat',
  'Turkish Aerospace Industries Inc.': 'Türk Havacılık ve Uzay Sanayii A.Ş. (TUSAŞ)', TAI: 'TUSAŞ',
  'Fergani Space Technologies Info. Industry and Trade Inc': 'Fergani Uzay Teknolojileri Bilişim Sanayi ve Ticaret A.Ş.', 'Fergani Space': 'Fergani Uzay',
  'Plan-S Satellite and Space Technologies': 'Plan-S Uydu ve Uzay Teknolojileri', 'Hello Space Systems Teknoloji A.S.': 'Hello Space Systems Teknoloji A.Ş.',
  'ASELSAN A.S.': 'ASELSAN A.Ş.', Aselsan: 'ASELSAN', 'GUMUSH AeroSpace': 'GÜMÜŞ AeroSpace', GUMUSH: 'GÜMÜŞ', 'Turkish PTT': 'PTT', 'Turk Telecom': 'Türk Telekom', Turk: 'Türk Telekom',
  'Zonguldak Bulent Ecevit University': 'Zonguldak Bülent Ecevit Üniversitesi', 'Eurasiasat-Golbasi (Satellite control center)': 'Eurasiasat, Gölbaşı (uydu kontrol merkezi)',
  'Turkish Space Agency': 'Türkiye Uzay Ajansı',
  'Unknown Turkish satellite operator': 'Bilinmeyen işletmeci (Türkiye)', 'Unknown (TR)': 'Bilinmiyor (Türkiye)', 'Unknown Russian operator': 'Bilinmeyen işletmeci (Rusya)', 'Unknown (RU)': 'Bilinmiyor (Rusya)',
  'Unknown Chinese operator': 'Bilinmeyen işletmeci (Çin)', 'Unknown (CN)': 'Bilinmiyor (Çin)', 'Unknown Swedish operator': 'Bilinmeyen işletmeci (İsveç)', 'Unknown (S)': 'Bilinmiyor (İsveç)',
  'Unknown US manufacturer (classified satellite)': 'Bilinmeyen üretici (ABD, gizli uydu)', 'Unknown (US)': 'Bilinmiyor (ABD)', Unknown: 'Bilinmiyor',
};
// adın sonundaki "(?)" (GCAT kurumdan emin değil) ve süzgeçteki " · KOD" korunur
export function orgText(lang, name) {
  if (lang !== 'tr' || !name) return name;
  const m = /^(.*?)( \(\?\)| · [A-Z0-9]+)?$/.exec(name);
  return TR[m[1]] ? TR[m[1]] + (m[2] || '') : name;
}
