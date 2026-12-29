// Geçici ağ hatasından dönüş: başarısız olan iş artan aralıkla yeniden denenir (dokular, modeller, iniş arazisi: sceneload.js, arac3b/modeller.js, yuzey3b/arazi.js).
// Bağlantı geri gelince ('online') kalan bekleme atlanır. Saf mantık: DOM ve THREE yok, Node'da sınanır (test_israr.js).
export const ARALIK = [5e3, 20e3, 60e3, 180e3, 600e3];
export const bekle = (ms) => new Promise((bitti) => {
  const pencere = typeof window !== 'undefined' && window.addEventListener ? window : null;
  const son = () => { clearTimeout(z); if (pencere) pencere.removeEventListener('online', son); bitti(); };
  const z = setTimeout(son, ms); if (pencere) pencere.addEventListener('online', son);
});
// is() → iş bitti mi (true: bir daha denenmez; false ya da hata: beklenip yeniden denenir). Dönen: ilk (ilk denemenin sonucu), son (en son sonuç)
export function israrla(is, { aralik = ARALIK, uyu = bekle } = {}) {
  const dene = async () => { try { return !!(await is()); } catch (e) { return false; } };
  const ilk = dene();
  const son = ilk.then(async (tamam) => { for (let n = 0; !tamam && n < aralik.length; n++) { await uyu(aralik[n]); tamam = await dene(); } return tamam; });
  return { ilk, son };
}
