// Canlı sayfadaki görev tasarımları için iş parçacığı sürücüsü (profil karşılaştırması, fırlatma penceresi taramaları, brifing): designwork.js'i çalıştırır.
// run(): tasarım | null (iptal: drop(), cancelled() doğru ya da yeni bir run()) | undefined (iş parçacığı kurulamadı: çağıran ana iş parçacığı yoluna,
// designMissionAsync, düşer). Aynı iş parçacığı ardışık tasarımlarda yeniden kullanılır (efemeris kurulumu bir kez); iptal iş parçacığını kapatır.
// Aynı anda tek iş vardır. Her işin numarası iletiyle gider ve yanıtla döner: süren iş varken gelen run() öncekini iptal eder, bir işin yanıtı ötekine yazılamaz.
import { workerOpts } from './i18n.js';

export class DesignJob {
  constructor() { this.wk = null; this.is = null; this.no = 0; this.lastPath = null; }
  drop() { if (this.is) this.bitir(this.is, null); if (this.wk) { this.wk.terminate(); this.wk = null; } }
  // işin tek bitiş yeri: yoklama durur, sıra boşalır, söz bir kez sonuçlanır
  bitir(is, tasarim, hata = null) {
    if (this.is !== is) return;
    this.is = null; clearInterval(is.yokla);
    if (hata) is.rej(hata); else is.res(tasarim);
  }
  isci() {
    if (this.wk) return this.wk;
    let w; try { w = new Worker(new URL('./designwork.js', import.meta.url), workerOpts()); } catch (e) { return null; }
    w.onmessage = ({ data: d }) => {
      const is = this.is; if (!is || d.no !== is.no) return;                                   // iptal edilmiş işin geç yanıtı
      if (d.type === 'progress') is.onProg(d.msg);
      else if (d.type === 'done') { this.lastPath = d.path || null; this.bitir(is, d.design); }        // lastPath: istenen gerçek yol (brifing)
      else this.bitir(is, null, new Error(d.msg));
    };
    w.onerror = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (this.wk !== w) return;
      w.terminate(); this.wk = null; if (this.is) this.bitir(this.is, undefined);
    };
    return (this.wk = w);
  }
  // job: { tFrom, tStart, cfg, win (efemeris penceresi), path (yolu da hesapla), pathFor (yalnız bu tasarımın yolu) }; onProg(msg); cancelled() → iptal (200 ms'de bir yoklanır)
  run(job, onProg, cancelled) {
    if (this.is) this.drop();
    this.lastPath = null;
    return new Promise((res, rej) => {
      const w = this.isci(); if (!w) { res(undefined); return; }
      const is = this.is = { no: ++this.no, res, rej, onProg, yokla: 0 };
      is.yokla = setInterval(() => { if (this.is === is && cancelled()) this.drop(); }, 200);
      w.postMessage({ ...job, no: is.no });
    });
  }
}
