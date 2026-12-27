// Ay çevresindeki uydular (satlayer.js'ten ayrıldı; SatLayer'a karıştırılır): JPL Horizons vektörleri vekilden (api/horizons) iner, aralarında ara değer alınır.
import * as E from './engine.js';
import { cizgiYap, cizgiYaz } from './cizgi.js';
import { MOON_MODELS, MODELS } from './satmodels.js';
import { placeScreenLabel, ortulu, etiketYap, halkaIsareti } from './screenlabel.js';

const MOON_SATS = [
  { cmd: '-85', name: 'LRO' }, { cmd: '-155', name: 'Danuri (KPLO)' }, { cmd: '-152', name: 'Chandrayaan-2' },
  { cmd: 'THEMIS-B', name: 'ARTEMIS P1' }, { cmd: 'THEMIS-C', name: 'ARTEMIS P2' }, { cmd: '-1176', name: 'CAPSTONE (NRHO)' },
];
const MOON_RETRY_MS = 10 * 60e3, MOON_RETRY_N = 6;
const RENK = 0xff9ee8;
const IZ_S = 45, IZ_N = 198;                               // iz: 45 s'de bir nokta, son ~2,5 saat
const ETIKET_YAKIN = 40, ETIKET_UZAK = 60000;              // km: uydunun bu kadar yakınında ve Ay'dan bu kadar uzakta ad yazılmaz (uzaktan etiketler üst üste biner)
const iso = (t) => new Date(E.utcMsFromT(t)).toISOString().slice(0, 16).replace('T', ' ');
const uzaklik = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export class SatMoon {
  // t0–t1 aralığının vektörlerini indir
  async loadMoon(t0, t1) {
    const sorgu = { start: iso(t0), stop: iso(t1), step: t1 - t0 > 20 * 86400 ? '20m' : '10m' };
    const key = this.moonKey = `${Math.round(t0)}|${Math.round(t1)}`;
    this.clearMoonSats();
    // sırayla (JPL: aynı anda tek istek); geçici hatada yalnız inmeyenler 10 dk arayla, en çok 6 kez yeniden sorulur; tarih aralığı değişince durur
    const tur = async (kalan) => { for (const m of kalan) { if (key !== this.moonKey) return; await this.fetchMoonSat(m, sorgu, key); } };
    await tur(this.moonSats);
    for (let k = 0; k < MOON_RETRY_N && key === this.moonKey && this.moonSats.some((m) => m.fail); k++) {
      await new Promise((z) => setTimeout(z, MOON_RETRY_MS));
      if (key === this.moonKey) await tur(this.moonSats.filter((m) => m.fail));
    }
  }
  clearMoonSats() {
    for (const m of this.moonSats) {
      if (m.label) m.label.remove();
      if (m.sprite) this.scene.remove(m.sprite);
      if (m.trail) this.scene.remove(m.trail);
    }
    this.moonSats = MOON_SATS.map((s) => ({ ...s, status: 'alınıyor…', rows: null }));
    this.moonModelEntries = []; this.models.setEntries(this.modelEntries);
    this.changed();
  }
  async fetchMoonSat(m, { start, stop, step }, key) {
    m.fail = false;
    try {
      const q = new URLSearchParams({ cmd: m.cmd, start, stop, step }), r = await fetch('api/horizons?' + q.toString()), d = await r.json();
      if (key !== this.moonKey) return;
      if (!r.ok) { m.fail = true; m.status = 'veri alınamadı'; return; }
      if (d.hata || !d.satirlar || d.satirlar.length < 2) { m.status = 'bu tarihlerde veri yok'; return; }
      this.buildMoonSat(m, d.satirlar);
    } catch (err) {
      m.fail = true; m.status = err instanceof TypeError ? 'veri alınamadı (bağlantı)' : 'veri alınamadı';
    } finally { if (key === this.moonKey) this.changed(); }
  }
  buildMoonSat(m, satirlar) {
    m.rows = satirlar.map((row) => ({ t: E.tFromJdTdb(row[0]), r: row.slice(1, 4), v: row.slice(4, 7) }));
    m.status = 'hazır';
    m.sprite = halkaIsareti(this.scene, { renk: RENK, boy: 0.013, sira: 11, cizgi: 7 }); m.label = etiketYap(this.labelsEl, 'lbl lbl-msat', m.name);
    m.trail = cizgiYap(this.scene, 200, RENK, { opak: 0.55 });
    const key = MOON_MODELS[m.name];
    if (!key) return;
    this.moonModelEntries.push({ uid: 'm' + m.name, m, key, name: m.name, center: (tt) => E.moonPos(tt) });
    this.models.setEntries([...this.modelEntries, ...this.moonModelEntries]);
  }
  // Ay merkezli konum: satırlar arasında Hermite ara değer; aralık dışında null
  moonState(m, t) {
    const R = m.rows;
    if (!R || t < R[0].t || t > R[R.length - 1].t) return null;
    let lo = 0, hi = R.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (R[mid].t <= t) lo = mid; else hi = mid; }
    const a = R[lo], b = R[hi], h = b.t - a.t, s = (t - a.t) / h;
    const h00 = 2 * s ** 3 - 3 * s * s + 1, h10 = s ** 3 - 2 * s * s + s, h01 = -2 * s ** 3 + 3 * s * s, h11 = s ** 3 - s * s;
    return [0, 1, 2].map((k) => h00 * a.r[k] + h10 * h * a.v[k] + h01 * b.r[k] + h11 * h * b.v[k]);
  }
  // tıklanan Ay uydusunun kartı
  moonSatDetails(m, t) {
    const r = this.moonState(m, t), r2 = this.moonState(m, t + 1);
    if (!r || !r2) return null;
    const v = uzaklik(r2, r), rn = Math.hypot(...r), a = 1 / (2 / rn - v * v / E.MU_M);
    return { name: m.name, model: MOON_MODELS[m.name] ? MODELS[MOON_MODELS[m.name]] : null, alt: rn - E.R_M, speed: v,
      periodMin: a > 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / E.MU_M) / 60 : NaN, rows: m.rows.length };
  }

  // ---------------------------------------------------------------- her kare
  updateMoonSats(t, eye, camera, canvas, acik) {
    const rm = E.moonPos(t);
    for (const m of this.moonSats) {
      if (!m.sprite) continue;
      const rs = m.cur = acik ? this.moonState(m, t) : null;
      m.trail.visible = !!rs; m.sprite.visible = !!rs && !this.models.active('m' + m.name);                 // yakın modelin üstünde işaret kalmaz
      if (!rs) { m.label.style.display = 'none'; continue; }
      const p = m.geo = [rm[0] + rs[0], rm[1] + rs[1], rm[2] + rs[2]];
      m.sprite.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      placeScreenLabel(m.label, p, eye, camera, canvas, 10);
      if (uzaklik(p, eye) < ETIKET_YAKIN || uzaklik(rm, eye) > ETIKET_UZAK || ortulu(p, eye, rm, E.R_M) || ortulu(p, eye)) m.label.style.display = 'none';
      this.sampleMoonTrail(m, t);
      cizgiYaz(m.trail, [...m.iz, rs], rm, eye);                                                          // izin ucu uydunun kendisi
    }
  }
  // son ~2,5 saatlik iz (Ay'a göre): noktalar yalnız yeni nokta gerekince hesaplanır
  sampleMoonTrail(m, t) {
    const son = Math.floor(t / IZ_S);
    if (m.izSon === son) return;
    m.izSon = son; m.iz = [];
    for (let j = son - IZ_N; j <= son; j++) { const q = this.moonState(m, j * IZ_S); if (q) m.iz.push(q); }
  }
}
