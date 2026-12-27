// Asteroit saptırma denemesinin bağlantısı (DeflectUI'ye karıştırılır): denemeyi adrese yazar, kopyalar; bağlantıdaki ya da geçmişteki denemeyi yeniden kurar.
import { $ } from './uiutil.js';
import { tamAdres, adresYaz } from './adres.js';
import { t as tr } from './i18n.js';
import { etToISO, LINK_KEYS } from './labtext.js';

const ALANLAR = [['m', '#dfMass'], ['U', '#dfU'], ['beta', '#dfBeta'], ['F', '#dfF'], ['days', '#dfDays']];      // bağlantı anahtarı → itki alanı
const TRAKTOR = [['gm', '#dfGtM'], ['gk', '#dfGtK'], ['days', '#dfGtDays']];

export class DeflectLink {
  // bağlantıdaki ya da geçmişteki bir denemeyi kur: hedefi seç, aynı aralığı tara, aynı geçişi ve itkiyi seçip hesapla
  applyLink(L) {
    const i = this.asts.index && this.asts.index.get(L.des);
    if (i == null) { this.setStep(1); $('#dfCatalog').textContent = `Bağlantıdaki hedef (${L.des}) katalogda bulunamadı.`; return; }
    this.setTarget(i, { link: L });
  }
  // tarama bitti → aynı günün geçişi, itki ayarları, hesap
  continueLink() {
    const L = this.linkRun; this.linkRun = null;
    if (L.caDay && !this.gunuSec(L.caDay)) return;
    if (this.caSel < 0) return;
    this.prepareStep3();
    this.itkiyiKur(L);
    if (L.applyDay) this.itkiGunu(L.applyDay);
    this.inputsChanged(); this.setStep(3);
    if (L.applyDay) this.compute();
  }
  gunuSec(gun) {
    const k = this.cas.findIndex((c) => etToISO(c.et, false) === gun);
    if (k < 0) { $('#dfScanStatus').textContent = `Bağlantıdaki yakın geçiş (${gun}) bu taramada yok: bir geçiş seç.`; return false; }
    this.caSel = k; this.renderCas();
    return true;
  }
  // yöntem, araç alanları, yön ve senaryo
  itkiyiKur(L) {
    const traktor = L.method === 'tractor';
    this.yontemSec(['thrust', 'tractor'].includes(L.method) ? L.method : 'kinetic');
    if (traktor) for (const [k, id] of TRAKTOR) if (L[k]) $(id).value = L[k];
    for (const [k, id] of ALANLAR) if (L[k] != null && !(traktor && k === 'days')) $(id).value = L[k];
    if (L.dir === 'vec' && L.dirVec) this.setIcDir(L.dirVec);
    else if (L.dir) $('#dfDir').value = L.dir;
    if (L.hypo != null) this.setScenario(L.hypo);
  }
  itkiGunu(gun) {
    const c = this.leads.find((q) => q.ok && etToISO(q.et, false) === gun);
    $('#dfApply').value = gun; this.leadId = (c && c.id) || null;
    this.renderLeads();
  }

  // şu anki ayarların bağlantı durumu (hesaplanmış bir geçiş ve hedef varsa)
  linkState() {
    const T = this.target, ca = this.cas[this.caSel]; if (!T || !ca) return null;
    const { method, m, U, beta, F, days, gm, gk, dir, dirVec, hypo } = this.readParams();
    return { des: T.des, start: this.scanIn.start, years: this.scanIn.years, caDay: etToISO(ca.et, false), method, m, U, beta, F, days, gm, gk,
      applyDay: $('#dfApply').value, dir, dirVec, hypo, ...(this.massEdited ? { D: +$('#dfD').value, rho: +$('#dfRho').value } : {}) };
  }
  // kalınan yer (adres.js): saptırma açıkken son hesaplanan denemenin parametreleri (yeni hedef seçilince silinir)
  writeUrl(o) {
    if (!window.history || !history.replaceState) return;
    const u = tamAdres(); for (const k of LINK_KEYS) u.searchParams.delete(k);
    if (o && document.body.dataset.exp === 'saptirma') for (const [k, v] of Object.entries(o)) u.searchParams.set(k, v);
    if (u.href !== tamAdres().href) adresYaz(u);
  }
  linkUrl(qs) {
    const u = new URL(location.pathname, location.origin);
    u.searchParams.set('mode', 'lab'); u.searchParams.set('exp', 'saptirma');
    for (const [k, v] of new URLSearchParams(qs)) u.searchParams.set(k, v);
    return u.href;
  }
  async copyLink() {
    const msg = $('#dfLinkMsg'); if (!this.result || !this.resLink) return;                // ekrandaki sonucun bağlantısı (geçmiş temizlense de)
    const url = this.linkUrl(this.resLink);
    try { await navigator.clipboard.writeText(url); msg.textContent = 'Bağlantı kopyalandı.'; }
    catch (e) { msg.textContent = ''; window.prompt(tr('Bağlantıyı kopyala:'), url); }
    setTimeout(() => { if (msg.textContent === 'Bağlantı kopyalandı.') msg.textContent = ''; }, 4000);
  }
}
