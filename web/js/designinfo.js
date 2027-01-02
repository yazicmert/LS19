// Görev tasarımının özeti (ui.js'ten ayrıldı; UI'ya karıştırılır): fırlatma penceresi, rota, iniş, araç ve Δv tabloları (tasarım tahmini, uçulan ile nominal).
import * as E from './engine.js';
import { sunElevationAtSite, designFit, landerNote } from './design.js';
import { DEFAULT_ROCKET } from './rockets.js';
import { dvKeys, DV_NAMES, dvFromEvents } from './dvbudget.js';
import { fmt } from './format.js';
import { $, mk, utcShort } from './uiutil.js';
import { temasT } from './brifingtext.js';
import { t } from './i18n.js';

const DAG_KM = 15;                                // bu yüksekliğin altında dağlara pay azdır (en yüksek yer ortalamadan +10,8 km, LOLA)

// Özet satırı: düz metin ya da [metin, kalın mı] parçaları
function satir(s) {
  const div = mk('div');
  for (const [txt, bold] of typeof s === 'string' ? [[s]] : s) div.append(mk(bold ? 'b' : 'span', '', txt));
  return div;
}
function firlatmaSatirlari(D, startMs, day) {
  const tl = D.LAUNCH.t_launch, wait = (tl - E.tFromUtcMs(startMs)) / 86400;
  return [`${day} sonrası ilk uygun pencere` + (wait > 1 ? ` (${fmt(wait, 0)} gün sonra)` : ''),
    [['Fırlatma: '], [utcShort(tl), true]],
    `${(D.LAUNCH.site || 'KSC LC-39B').replace(/\s*\(.*$/, '')} · azimut ${fmt(D.LAUNCH.az, 1)}° · park eğimi ${fmt(D.inc, 1)}°`];
}
function yukseltmeSatirlari(D) {
  const R = D.RAISE; if (!R) return [];
  return [`Yörünge yükseltme: ${R.n} yakış (${R.burns.map((b) => `${fmt(b.dur, 0)} s`).join(' + ')}), apoje ${R.burns.map((b) => fmt(b.apo, 0)).join(' → ')} km; park yörüngesi ${fmt(R.leo.alt, 0)} km`,
    `TLI: ${utcShort(D.TLI.t_ign)} (girişten ${fmt((D.TLI.t_ign - D.INS.t) / 3600, 1)} sa sonra, ${fmt(D.TLI.x[1], 0)} s yakış)`];
}
function varisSatirlari(D) {
  if (D.profile !== 'HALO') return ['Ay yörüngesine varış: ~' + utcShort(D.ARRIVAL.t_P)];
  const H = D.HALO;
  return [`Halo girişi (NRI): ~${utcShort(D.ARRIVAL.t_P)}`,
    `${H.name}: periyot ${fmt(H.T / 86400, 2)} g, periselen ${fmt(H.stats.rpKm, 0)} km, aposelen ${fmt(H.stats.raKm, 0)} km, kararlılık ν ${fmt(H.stability, 2)}`,
    `Halo'dan ayrılış (${D.DEP.from === 'apo' ? 'aposelenden' : 'periselenden'}): ~${utcShort(D.DEP.t)} · LLO girişi ~${utcShort(D.LLO.tP)}`];
}
function inisSatirlari(D, day) {
  const tTouch = temasT(D), L = [[['İniş: ~'], [utcShort(tTouch), true]],
    `İniş yerinde Güneş ${fmt(D.sunElAtLanding ?? sunElevationAtSite(tTouch), 1)}° (Apollo 11'de 10,8°)`];
  if (day >= '1969-07-01' && day <= '1969-07-31') L.push('Gerçek Apollo 11: fırlatma 16 Temmuz 1969 13:32 UTC, iniş 20 Temmuz 1969 20:17 UTC');
  return L;
}
function aracSatiri(D) {
  const kutle = D.STAGES.reduce((s, q) => s + q.dry + q.prop, 0), yakit = D.STAGES.map((q) => `${q.name} yakıtı ${fmt(q.prop, 0)} kg`).join(' · ');
  return `Araç: ${fmt(kutle, 0)} kg · ${yakit}${D.SEP2 ? ` · yörünge kademesi ${fmt(D.SEP2.hSep, 0)} km irtifada ayrılır` : ''}`;
}
// tasarım Δv bütçesi (itkisel tahmin)
function dvTablosu(DV) {
  const tbl = mk('table', 'dvmini');
  const row = (a, b, cls) => { const r = mk('tr', cls); r.append(mk('td', '', a), mk('td', 'num', b)); tbl.appendChild(r); };
  let tot = 0;
  for (const [k, v] of Object.entries(DV)) { tot += v; row(DV_NAMES[k] || k, fmt(v, 0) + ' m/s'); }
  row('Toplam (tasarım)', fmt(tot, 0) + ' m/s', 'tot');
  return tbl;
}
// uçulan ile nominal farkı (m/s); 0,05'in altı sıfır yazılır
function farkMetni(d) {
  if (d == null) return '';
  return Math.abs(d) < 0.05 ? fmt(0, 1) : (d > 0 ? '+' : '−') + fmt(Math.abs(d), 1);
}
// kullanıcının iniş aracı yalnız bazı güdümlerle iniyorsa Araç adımında, güdüm kartlarının altında yazar
function inisNotu(D) {
  const not = D.cfg && D.cfg.lander ? landerNote(designFit(D)) : null, p = $('#ayInisNot');
  p.hidden = !not; p.textContent = not ? t(not.t, ...not.a.map((x) => fmt(x.n, x.d))) : '';
}
// N: null hesap sürüyor, {} hesaplanamadı (bilinmeyen toplam 0 değildir)
export function nominalToplam(N, keys) {
  if (!N) return 'hesaplanıyor…';
  const v = keys.map((k) => N[k]).filter((x) => x != null);
  return v.length ? fmt(v.reduce((a, b) => a + b, 0), 1) : '—';
}

export class DesignInfo {
  designMsg(txt) { $('#designInfo').replaceChildren(mk('div', '', txt)); }
  beginDesign(dateStr) {
    $('#designLog').replaceChildren();
    this.designMsg(`${dateStr} için görev tasarlanıyor…`);
    this.nominal = null; $('#ayYor').hidden = true;
  }
  designLog(msg) { $('#designLog').appendChild(mk('li', '', msg)); }
  setDesign(D, startMs) {
    this.design = D;
    if (D.cfg) this.setConfig({ ...D.cfg, site: D.cfg.site || null });          // tasarımın rampası (varsayılan: null)
    this.setRocket((D.STAGES && D.STAGES[0] && D.STAGES[0].rocket) || DEFAULT_ROCKET);   // tasarımı yapan roket (hazır tasarımlar: genel kademe)
    const day = new Date(startMs).toISOString().slice(0, 10), el = $('#designInfo');
    el.replaceChildren(...[...firlatmaSatirlari(D, startMs, day), ...yukseltmeSatirlari(D), ...varisSatirlari(D), ...inisSatirlari(D, day)].map(satir));
    if (D.DV) el.append(dvTablosu(D.DV));
    if (D.STAGES) el.append(satir(aracSatiri(D)));
    inisNotu(D);
  }

  // Δv tablosu: yakış başına nominal, uçulan ve fark
  // ay: iniş öncesi yörüngenin en az yüksekliği (nominalrun.js); hazır tasarımlarda yoktur
  setNominal(dv, ay = null) {
    const p = $('#ayYor'), carpar = !!ay && ay.carpmaSa != null, alcak = !!ay && ay.enAzKm < DAG_KM;
    this.nominal = dv; this.renderDv(); p.hidden = !ay; p.classList.toggle('warn', alcak); if (!ay) return;
    p.textContent = carpar ? t('Bu plan inişten önce Ay\'a çarpar: Ay\'ın düzensiz çekimi yörüngeyi {0} saatte yüzeye indirir. Daha yüksek bir yörünge ya da daha az tur seç.', fmt(ay.carpmaSa, 0))
      : t('Ay yörüngesinde en az yükseklik: {0} km (iniş yerine göre).', fmt(ay.enAzKm, 0)) + (alcak ? ' ' + t('Ay\'ın en yüksek yerleri ortalama yüzeyden yaklaşık 11 km yukarıdadır; bu pay az.') : '');
  }
  renderDv() {
    const act = dvFromEvents(this.events), N = this.nominal, keys = dvKeys(this.design || undefined), yok = N ? '—' : '…';
    $('#dvtable tbody').replaceChildren(...keys.map((k) => {
      const v = act[k], nom = N ? N[k] : null, d = v != null && nom != null ? v - nom : null, r = mk('tr');
      r.append(mk('td', '', DV_NAMES[k] || k), mk('td', 'num', nom != null ? fmt(nom, 1) : yok), mk('td', 'num', v != null ? fmt(v, 1) : '—'),
        mk('td', 'num ' + (d != null && Math.abs(d) > 1 ? 'dev' : ''), farkMetni(d)));
      return r;
    }));
    $('#dvNom').textContent = nominalToplam(N, keys);
  }
}
