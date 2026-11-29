// görev kimliği: GCAT fırlatma etiketinden ("1957 ALP" → "1957-alp", "2004-006" → "2004-006"). Veri yüklemeden bağlantı kurmak için
// (uydu, üs, roket, araç sayfaları); scripts/gorevler.mjs aynı kuralla üretir
export const missionId = (tag) => String(tag || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const missionHref = (lang, tag) => (tag ? `/${lang}/missions/${missionId(tag)}` : null);
