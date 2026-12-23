// İş parçacığına soru–yanıt: sor(m) numaralı ileti yollar, { type: 'yanit', s, … } gelince söz tamamlanır (hata alanı varsa reddedilir).
// İş parçacığı hiç yanıt vermeden hata verdiyse kurulamamıştır (yok): bekleyen ve sonraki sorular hemen reddedilir, kimse asılı kalmaz.
export class IsciSoru {
  constructor(worker, hata) {
    this.w = worker; this.hata = hata; this.L = new Map(); this.no = 0; this.canli = this.yok = false;
    worker.onerror = () => { this.yok = !this.canli; const L = [...this.L.values()]; this.L.clear(); for (const q of L) q.no(new Error(hata)); };
  }
  sor(m) { return new Promise((ok, no) => { if (this.yok) { no(new Error(this.hata)); return; } const s = ++this.no; this.L.set(s, { ok, no }); this.w.postMessage({ ...m, s }); }); }
  // gelen ileti bir yanıtsa işler ve true döner
  yanit(d) {
    this.canli = true; if (d.type !== 'yanit') return false;
    const q = this.L.get(d.s); this.L.delete(d.s); if (q) { if (d.hata != null) q.no(new Error(d.hata)); else q.ok(d); }
    return true;
  }
}
// iş parçacığı tarafı: sözün sonucunu ya da hatasını yanıt olarak yolla
export const yanitla = (s, soz) => soz.then((r) => postMessage({ type: 'yanit', s, ...r }), (e) => postMessage({ type: 'yanit', s, hata: String((e && e.message) || e) }));
// iş parçacığında göreli adres betiğe göre çözülür: sayfaya göre tam adres
export const tamAdres = (u) => (typeof document !== 'undefined' && document.baseURI ? new URL(u, document.baseURI).href : u);
