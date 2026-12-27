// Görev çizelgesi ve günlük (ui.js'ten ayrıldı; UI'ya karıştırılır): gerçekleşen olaylar, sıradaki planlı olaylar ve geri sayımları, öngörülen iletişim ve gölge olayları.
import * as E from './engine.js';
import { planTime } from './moonsite.js';
import { fmtDur, olayAni } from './format.js';
import { $, mk, setText } from './uiutil.js';
import { dispText, isDark, countdown } from './missionlabels.js';

// "olaya atla"da olaydan ne kadar önceye gidilir (sn)
const ATLA = { INS: 0, INDI: 90, PDI: 40 };
const atlaPayi = (key) => ATLA[key] ?? 120;
// çizelge satırı: nokta, ad, an
function planItem(ad) {
  const li = mk('li'), when = mk('span', 'pl-t');
  li.append(mk('span', 'pl-dot'), mk('span', 'pl-n', ad), when);
  return { li, when };
}
const commName = (e) => dispText(e).replace(/ \(LOS süresi .*\)$| \(gölgede .*\)$/, '') + (e.dur != null ? ` · ${fmtDur(e.dur)}` : '');
function commNote(F) {
  if (!F) return 'Öngörü yok: motor çalışıyor ya da görev bitti.';
  return `Öngörü: şimdiki durumdan itkisiz N-cisim yayınımı (Dünya, Ay, Güneş)${F.burn ? `, ${F.burn} ateşlemesine dek` : ''}; küçük rota düzeltmeleri dahil değil.`;
}

export class MissionLog {
  // günlüğün başına satır ekle → li
  logLine(t, msg) {
    const li = mk('li');
    li.append(mk('span', 'ev-t', 'T+' + fmtDur(t - this.tLaunch)), mk('span', 'ev-m', msg)); $('#log').prepend(li);
    return li;
  }
  addEvents(evs) {
    if (!evs.length) return;
    this.evVer = (this.evVer || 0) + 1;
    for (const e of evs) {
      this.events.push(e);
      const li = this.logLine(e.t, e.msg);
      if (e.key === 'PERTURB') li.classList.add('warn');
      if (e.key === 'INDI' && /ÇARPMA/.test(e.msg)) li.classList.add('bad');
    }
    this.renderDv();
  }
  // gösterim olayları (worker: groundnet taraması): gerçekleşenler günlüğe; öngörü (N-cisim yolu boyunca beklenenler) çizelgenin altına ve HUD'a
  addDispEvents(evs) {
    for (const e of evs) {
      this.dispEvents.push(e);
      this.logLine(e.t, dispText(e)).className = 'disp ' + (isDark(e) ? 'dk' : '');
    }
  }
  onState(d) {
    if (d.disp && d.disp.length) this.addDispEvents(d.disp);
    if (d.fc !== undefined) { this.fc = d.fc; this.fcSig = ''; }
  }

  // yaklaşan iletişim ve gölge olayları (öngörü): en çok 8, ekran saatine göre kalan süreyle
  renderComm(t) {
    const ul = $('#commPlan'); if (!ul) return;
    const F = this.fc, ev = F ? F.ev.filter((e) => e.t > t) : [], sig = (F ? F.ver : 'x') + ':' + ev.length;
    if (sig !== this.fcSig) { this.fcSig = sig; this.buildComm(ul, F, ev); }
    for (const it of this.commItems || []) setText(it.when, '≈' + E.utcString(it.e.t).slice(11, 16) + ' · kalan ' + fmtDur(Math.max(0, it.e.t - t)));
  }
  buildComm(ul, F, ev) {
    this.commItems = ev.slice(0, 8).map((e) => {
      const { li, when } = planItem(commName(e)); li.className = 'later comm ' + (isDark(e) ? 'dk' : '');
      return { e, li, when };
    });
    ul.replaceChildren(...this.commItems.map((it) => it.li));
    const note = $('#commNote'); if (note) note.textContent = commNote(F);
  }

  // plan listesi: öğeler plan değişince bir kez kurulur; her güncellemede yalnız sınıf ve geri sayım/saat metni değişenlere yazılır (liste 10 Hz'te yeniden kurulmaz)
  buildPlan(ul) {
    const items = this.plan.map((p) => {
      const { li, when } = planItem(p.name), jump = () => this.onSeek && this.onSeek(this.planAt(p).t - atlaPayi(p.key));
      li.title = 'Bu olaya atla'; li.tabIndex = 0;
      li.addEventListener('click', jump); li.addEventListener('keydown', (e) => { if (e.key === 'Enter') jump(); });
      return { p, li, when, cls: '', evFor: null, evTxt: '', laterTxt: '' };
    });
    ul.replaceChildren(...items.map((it) => it.li));
    this.planUi = { plan: this.plan, items, evVer: -1, done: new Map() };
  }
  // olayın bilinen en iyi anı (moonsite.js planTime): gerçekleşen → gerçek an, sıradaki → fiziğin öngörüsü, sonrakiler → kestirim ('≈')
  planAt(p) {
    const olay = (q) => this.events.find((e) => e.key === q.key) || this.events.find((e) => e.key === q.key + '_SKIP');
    return planTime(p, olay(p), this.plan.find((q) => !olay(q)) === p, this.tNext, this.planNow);
  }
  renderPlan(t) {
    this.planNow = t;
    if (!this.planUi || this.planUi.plan !== this.plan) this.buildPlan($('#plan'));
    const U = this.planUi;
    if (U.evVer !== this.evVer) { U.evVer = this.evVer; U.done = new Map(this.events.map((e) => [e.key, e])); }          // olaylar değişince tamamlanan anahtarlar
    let nextMarked = false;
    for (const it of U.items) {
      const ev = U.done.get(it.p.key) || U.done.get(it.p.key + '_SKIP');
      if (ev) this.showPlanItem(it, 'done', this.doneText(it, ev));
      else if (!nextMarked) { nextMarked = true; this.showPlanItem(it, 'next', this.nextText(it.p, t)); }
      else this.showPlanItem(it, 'later', it.laterTxt || (it.laterTxt = '≈' + olayAni(E.utcString(it.p.t))));
    }
    this.renderComm(t);
  }
  showPlanItem(it, cls, when) {
    if (it.cls !== cls) { it.cls = cls; it.li.className = cls; it.li.title = cls === 'later' ? 'Bu olaya atla (an kestirimdir)' : 'Bu olaya atla'; }
    setText(it.when, when);
  }
  doneText(it, ev) {
    if (it.evFor !== ev) { it.evFor = ev; it.evTxt = olayAni(E.utcString(ev.t), 19); }
    return it.evTxt;
  }
  nextText(p, t) { const q = planTime(p, null, true, this.tNext, t); return (q.est ? '≈' : '') + countdown(p.key, q.t - t); }
  // sıradaki planlı olay ve ona kalan süre (görev çizelgesiyle aynı mantık)
  nextEvent(t) {
    const done = new Set(this.events.map((e) => e.key)), p = this.plan.find((q) => !done.has(q.key) && !done.has(q.key + '_SKIP'));
    if (!p) return null;
    const dt = planTime(p, null, true, this.tNext, t).t - t;
    return { name: p.name, key: p.key, dt, label: countdown(p.key, dt) };
  }
}
