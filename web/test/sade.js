// Olay metnindeki sayılar arayüz dilinde yazılır ("1.234,5"); testler sayıyı okuyabilsin: "1234.5"
export const sade = (m) => m.replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d)/g, '$1.');
