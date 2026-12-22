// Arama metni karşılaştırması (tek kaynak: uydu, asteroit ve fırlatma aramaları): büyük/küçük harf, aksan ve Türkçe I/İ/ı/i ayrımı yapılmaz.
// "itokawa" ↔ "Itokawa", "APOPHIS" ↔ "Apophis", "ışık" ↔ "ISIK".
export const fold = (s) => String(s ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
// boşlukla ayrılmış sözcüklerin hepsi metinde geçiyor mu
export const hepsiVar = (metin, sorgu) => { const f = fold(metin); return fold(sorgu).split(/\s+/).filter(Boolean).every((w) => f.includes(w)); };
