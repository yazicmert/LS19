// Dayanıklı çizim döngüsü: bir karedeki hata yalnız o kareyi düşürür, sonraki kare yine istenir. Eskiden requestAnimationFrame karenin son satırındaydı:
// tek bir geçici hata (ör. veri yenilenirken) görüntüyü sayfa yenilenene dek donduruyordu. Aynı hata her karede sürerse bildirim seyrekleşir.
const SEYREK = 600;                                                                // aynı hata: ilk kez, sonra 600 karede bir (~10 sn) bildirilir
const varsayilanBildir = (e) => { if (typeof reportError === 'function') reportError(e); else console.error(e); };        // reportError: yakalanmamış hata gibi görünür (konsol, window.onerror)

// ciz(now): bir kare. raf çağrı anında aranır: dışa aktarım (vclock.js) requestAnimationFrame'i sanal saatinkiyle değiştirir.
export function kareDongusu(ciz, { raf = (f) => requestAnimationFrame(f), bildir = varsayilanBildir } = {}) {
  const sayac = new Map();
  const kare = (now) => {
    try { ciz(now); } catch (e) {
      const k = String((e && e.message) || e), n = (sayac.get(k) || 0) + 1;
      if (sayac.size > 50) sayac.clear();
      sayac.set(k, n);
      if (n % SEYREK === 1) { try { bildir(e, n); } catch (e2) { /* bildirim döngüyü durdurmasın */ } }
    }
    raf(kare);
  };
  return kare;
}
