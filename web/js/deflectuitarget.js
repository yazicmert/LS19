// Asteroit saptırma paneli, 1. adım (DeflectUI'ye karıştırılır): katalogda arama, hedefin seçimi (JPL çözümü, kovaryans, kütleçekimsel olmayan etkiler),
// hedef kartı ve asteroidin kütlesi.
import * as E from './engine.js';
import { AU, massOf, ngFromSbdb } from './deflect.js';
import { CLASS_TR } from './asteroids.js';
import { covFromSbdb } from './uncert.js';
import { fmt } from './format.js';
import { $, mk, listeKur } from './uiutil.js';
import { sig, distText, sizeText, etToISO, RHO, ngText, kgSayi, disruptionOf } from './labtext.js';

// Başlangıç durumu: JPL çözümü (tam duyarlık) varsa o, yoksa katalog öğeleri. ng: aynı çözümün kütleçekimsel olmayan parametreleri (öğelerle birlikte
// kestirilmiştir); cov: yörünge kovaryansı (cov=mat; A1/A2 dahil), yoksa null: yalnız itkinin belirsizliği
function baslangicDurumu(det, katalogOgeleri) {
  const katalog = { el: katalogOgeleri, src: 'katalog öğeleri (12 hane)', ng: null, cov: null }, orbit = det && det.orbit;
  if (!orbit || !orbit.elements) return katalog;
  const e = Object.fromEntries(orbit.elements.map((x) => [x.name, +x.value]));
  if (!Number.isFinite(e.a) || !Number.isFinite(e.ma)) return katalog;
  const ng = ngFromSbdb(orbit.model_pars);
  return {
    el: { a: e.a, e: e.e, i: e.i, om: e.om, w: e.w, ma: e.ma, epoch: +orbit.epoch }, src: `JPL çözümü ${orbit.orbit_id || ''} (tam duyarlık)`,
    ng, cov: covFromSbdb(orbit, { full: !!ng }),
  };
}
// çap, albedo, yoğunluk ve GM'nin ölçülmüş değerleri ve belirsizlikleri (kütle belirsizliği için: uncert.js massSigma)
const kutleKaynagi = (d, GM) => ({ GM, GMsig: d.GMsig || 0, D: d.D, Dsig: d.Dsig || 0, Dmeasured: !!d.Dmeas, alb: d.alb, albSig: d.albSig || 0, rhoMeasured: !!d.rhoMeas });
const sayi = (id) => parseFloat($(id).value);

export class DeflectTarget {
  // katalog yüklendikçe ya da değiştikçe (AstUI çağırır): hızlı seçimleri ve durum satırını güncelle
  onCatalog() {
    const A = this.asts, idx = A.index;
    document.querySelectorAll('#dfQuick .chip').forEach((b) => { b.disabled = !(idx && idx.has(b.dataset.des)); });
    $('#dfCatalog').textContent = A.n > 0 ? '' : this.katalogDurumu();
    if (this.link && idx && A.n > 0) { const L = this.link; this.link = null; this.applyLink(L); }
    this.emit('catalog');
  }
  katalogDurumu() { const A = this.asts; return (A.info && A.info.status) || 'Katalog yükleniyor…'; }

  search(q) {
    const A = this.asts, ul = $('#dfResults'), L = q ? A.search(q) : [];
    if (q && !L.length) { listeKur(ul, [{ li: mk('li', 'dim', A.n ? A.aramaNotu() : this.katalogDurumu()) }]); return; }
    listeKur(ul, L.map((i) => {
      const c = A.C.cls[i], des = A.C.des[i], sinif = (CLASS_TR[c] || c || '').split(' (')[0];
      return { li: mk('li', null, `${A.label(i)} · ${sinif}${A.C.pha[i] ? ' · potansiyel tehlikeli' : ''}`), sec: () => { this.kutu.bitti(); this.setTargetDes(des); } };
    }));
  }
  // kalıcı adla (des) seç: liste açıkken katalog yenilenirse sıra numaraları kayar
  setTargetDes(des, opts) { const i = this.asts.index && this.asts.index.get(des); if (i != null) this.setTarget(i, opts); }
  // opts.hypo: senaryoyu önceden seç (Çarpma sekmesinden gelen sanal çarpıcılar "çarpacak olsaydı" ile başlar)
  async setTarget(i, opts = {}) {
    const A = this.asts, my = ++this.pickSeq, L = opts.link || null;
    this.hedefeGec(i, opts, L);
    const t = this.getT(), today = etToISO(t + (E.jdTdb(0) - 2451545) * 86400, false);
    if (!$('#dfStart').value) $('#dfStart').value = today;
    const des = A.C.des[i], det = await A.fetchDetail(i);
    if (my !== this.pickSeq) return;
    i = A.index.get(des) ?? -1;                                                            // beklerken katalog yeniden kurulmuş olabilir (dizinler kayar)
    if (i < 0) { this.taramaHatasi('Hedef katalogda yok'); return; }
    const d = this.hedefiKur(i, t, det);
    this.kutleAlanlari(d, L);
    this.renderTarget(d); this.renderMass(); this.refresh();
    this.emit('target', d);
    this.scan();
  }
  // seçim anı: eski hedefin her şeyi sıfırlanır, 2. adım "bilgiler alınıyor" durumuyla açılır (L: bağlantı)
  hedefeGec(i, opts, L) {
    const A = this.asts;
    this.isci.iptal(); A.select(i);
    this.target = { i, name: A.label(i), des: A.C.des[i], Dkm: A.diam(i) };
    this.cas = []; this.scanSt = 'yok'; this.gecisDegisti(-1);
    if (opts.hypo != null) this.setScenario(!!opts.hypo);
    this.linkRun = L;
    if (!L) this.writeUrl(null);
    if (L && L.start) $('#dfStart').value = L.start;
    if (L && L.years) $('#dfYears').value = L.years;
    this.renderTarget(null); this.renderCas(); this.setStep(2); this.refresh();
    $('#dfScanStatus').textContent = 'Hedef bilgileri alınıyor…';
  }
  // JPL ayrıntısı (det; yoksa null) geldi: hedefin başlangıç durumu ve kütle kaynağı → katalog ayrıntısı
  hedefiKur(i, t, det) {
    const A = this.asts, orbit = det && det.orbit;
    this.target.i = i;
    const d = A.details(i, t), { el, src, ng, cov } = baslangicDurumu(det, A.elementsOf(i));
    const cc = orbit && orbit.condition_code != null ? +orbit.condition_code : d.cc;
    const GM = d.GM || (A.C.gm[i] > 0 ? A.C.gm[i] : 0);
    Object.assign(this.target, { cc, el, src, ng, cov, msrc: kutleKaynagi(d, GM), ca: (det && det.ca_data) || [], Dkm: d.D, GM });
    return d;
  }
  // çap ve yoğunluk alanları: katalogdan; bağlantı elle girilmiş değer taşıyorsa ondan
  kutleAlanlari(d, L) {
    $('#dfD').value = d.D > 0 ? +d.D.toPrecision(4) : ''; $('#dfRho').value = d.rho || RHO(d.spec);
    this.massEdited = !!(L && L.D && L.rho);
    if (this.massEdited) { $('#dfD').value = L.D; $('#dfRho').value = L.rho; }
  }

  renderTarget(d) {
    const tg = $('#dfTarget'), T = this.target; tg.replaceChildren(); if (!T) return;
    const satir = (cls, yazi, title) => { const n = mk('div', cls, yazi); if (title) n.title = title; tg.appendChild(n); };
    tg.appendChild(mk('b', null, T.name));
    if (!d) { satir('k', 'Ayrıntılar alınıyor…'); return; }
    satir(null, [d.cls, d.D > 0 ? 'Ø ' + sizeText(d.D) : '', `H ${fmt(d.H, 1)}`].filter(Boolean).join(' · '));
    if (d.moid != null) satir(null, `Dünya yörüngesine en çok ${distText(d.moid * AU)} yaklaşır (MOID)${d.sentry ? ` · Sentry çarpma olasılığı ${sig(d.sentry.ip, 2)}` : ''}`);
    if (d.moid > 0.05) satir('hint', 'Yörüngesi Dünya\'ya 0,05 AB\'den fazla yaklaşmıyor: yakın geçiş bulunamayabilir. Apophis gibi daha yakın bir hedef de deneyebilirsin.');
    satir('k', 'Başlangıç durumu: ' + T.src);
    if (T.cov) satir('k', 'Yörünge kovaryansı: JPL', 'Yörüngenin gözlemlerden gelen belirsizliği: sonuçta çarpma olasılığı ve geçiş noktasının belirsizlik elipsi buna dayanır.');
    if (T.ng) satir('k', ngText(T.ng), 'Isıl ışımanın (Yarkovsky etkisi) yörünge boyunca küçük ama sürekli itkisi: JPL bunu gözlemlerden kestirir. Yüzyıllık taşımalarda yakın geçişi binlerce km kaydırabilir; motor bunu hesaba katar.');
  }

  // ---------------------------------------------------------------- kütle: ölçülmüş GM (elle değiştirilmediyse) ya da çap ve yoğunluktan
  olculmusGM() { return this.target && this.target.GM && !this.massEdited ? this.target.GM : 0; }
  mass() { return massOf({ D: sayi('#dfD'), rho: sayi('#dfRho'), GM: this.olculmusGM() }); }
  renderMass() { if (this.target) $('#dfM').textContent = `Kütle ≈ ${kgSayi(this.mass(), 2)} kg${this.olculmusGM() ? ' (ölçülmüş GM)' : ''}`; }
  parcalanma(m, U) { return disruptionOf(m, U, this.mass(), sayi('#dfD'), sayi('#dfRho')); }      // ratio ≥ 1: çarpma bu asteroidi parçalar
}
