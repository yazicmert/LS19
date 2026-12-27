// LS19 arayüzü: UI sınıfı sekmeleri ve görev durumunu taşır; form, tasarım özeti, çizelge, grafikler, gösterge ve öteki paneller aşağıda karıştırılan modüllerde.
import { ControlPanel } from './controlpanel.js';
import { $ } from './uiutil.js';
import { mixin } from './mixin.js';
import { MissionForm } from './missionform.js';
import { DesignInfo } from './designinfo.js';
import { MissionLog } from './missionlog.js';
import { MissionCharts, bosSeri } from './missioncharts.js';
import { Hud } from './hud.js';
import { PickCard } from './pickcard.js';
import { SatPanel } from './satpanel.js';
import { FlightTools } from './flighttools.js';
import { LineChart } from './linechart.js';

export class UI {
  constructor(world, send) {
    this.world = world; this.send = send;
    this.events = []; this.plan = []; this.t0 = 0; this.tLaunch = 0; this.dispEvents = []; this.fc = null; this.fcSig = '';
    this.series = bosSeri(); this.lastSample = -Infinity;
    this.lastHud = 0; this.lastEph = 0; this.tab = 'gorev'; this.nominal = null; this.live = null; this.design = null;
    this.skyTab = 'takip';
    this.bindTabs();
    this.charts = [new LineChart($('#chartAlt'), 'İrtifa', 'km', true), new LineChart($('#chartSpd'), 'Hız', 'km/s', false)];
    $('#chartInis').addEventListener('click', (e) => {
      const b = e.currentTarget;
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); this.drawCharts();
    });
    this.cp = new ControlPanel($('#tab-kontrol')); this.lastS = null;
    this.bindForm();
  }

  // ------------------------------------------------------------------ sekmeler
  bindTabs() {
    document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
    // sekmeler arasında ok tuşlarıyla gezinme (erişilebilirlik)
    document.querySelectorAll('.tabs').forEach((nav) => nav.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const bs = [...nav.querySelectorAll('.tab')], i = bs.indexOf(document.activeElement); if (i < 0) return;
      const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
      n.focus(); this.setTab(n.dataset.tab); e.preventDefault();
    }));
  }
  isSkyTab(t) { const pg = document.getElementById('tab-' + t); return !!(pg && pg.closest('#skyPanel')); }
  isMissionTab(t) { const pg = document.getElementById('tab-' + t); return !!(pg && pg.closest('#lab-ay')); }
  // Sekme yalnız kendi grubunda değişir. Grup: sekme sayfasının ebeveyni (sekme çubuğu ve sayfalar kardeştir): Canlı Gökyüzü'nde <aside id="skyPanel">,
  // Ay görevinde <div id="lab-ay"> (dört adım) ve iç içe <div id="tab-ucus"> (Uçuş adımının aletleri). İç sayfa açılınca onu taşıyan adım da açılır.
  // this.tab / this.skyTab GÖRÜNEN yaprak sayfadır (kare başına güncellenen sekmeler buna bakar: kontrol, yorunge, efemeris, grafik).
  _activate(pg) {
    const g = pg.parentElement, t = pg.id.slice(4);
    g.querySelectorAll(':scope > .tabs .tab').forEach((b) => {
      const on = b.dataset.tab === t;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1;
    });
    g.querySelectorAll(':scope > .tabpage').forEach((p) => (p.hidden = p !== pg));
  }
  _leaf(g) {
    for (;;) {
      const on = [...g.children].find((c) => c.classList.contains('tabpage') && !c.hidden); if (!on) return null;
      if (![...on.children].some((c) => c.classList.contains('tabpage'))) return on.id.slice(4);
      g = on;
    }
  }
  setTab(tab) {
    const pg = document.getElementById('tab-' + tab); if (!pg || !pg.classList.contains('tabpage')) return;
    for (let p = pg; p; p = p.parentElement.closest('.tabpage')) this._activate(p);
    const sky = pg.closest('#skyPanel'), root = sky || pg.closest('#lab-ay') || pg.parentElement, t = this._leaf(root) || tab;
    if (sky) this.skyTab = t; else this.tab = t;
    if (this.onTab) this.onTab(t, tab);
    if (t === 'grafik') this.charts.forEach((c) => { c._sig = null; c.draw(); });
    if (t === 'kontrol' && this.lastS) this.cp.update(this.lastS, this.cpCtx(this.lastS.t));
  }
  pickTick(t, now) { if (this.pick && now - (this.lastPick || 0) > 500) { this.lastPick = now; this.renderPick(t); } }
  reset(plan, t0, tLaunch) {
    this.plan = plan; this.t0 = t0; this.tLaunch = tLaunch; this.events = []; this.evVer = (this.evVer || 0) + 1; this.planUi = null;
    this.series = bosSeri(); this.lastSample = -Infinity;
    this.dispEvents = []; this.fc = null; this.fcSig = '';
    $('#log').replaceChildren(); this.renderPlan(t0); this.renderDv(); this.cp.reset();
  }
}

mixin(UI, MissionForm, DesignInfo, MissionLog, MissionCharts, Hud, PickCard, SatPanel, FlightTools);
