// Laboratuvar brifingleri: deney → brifing (ortak kabuk: brifkabuk.js). Merkezden bir deney seçilince o deneyin brifingi açılır (sayfa başına bir kez)
import { S } from './appstate.js';
import { BRIEF_NAV } from './brifkabuk.js';
import { DeflectBrief } from './brifsaptirma.js';
import { LagrangeBrief } from './briflagrange.js';
import { ImpactBrief } from './brifcarpma.js';
import { briefKind } from './brifingtext.js';
import { ROCKET_IDS, tliCapacity } from './rockets.js';
import { LAB_HOME } from './labui.js';
import { tamAdres } from './adres.js';
import { $ } from './uiutil.js';
import { urlApplied } from './appadres.js';
import { lagrange, labui } from './appalan.js';
import { padOfRocket } from './appaybrif.js';
import { world, curT } from './appekran.js';
import { deflect, impactui } from './appgok.js';
import { followSat } from './appkamera.js';

export const briefs = {}, briefEntered = new Set();
export const briefOn = () => Object.values(briefs).find((b) => b.active) || null;
// gökyüzü motorundaki deneylerin brifingi motor kurulunca (initSky) yapılır: deney merkezinden seçilince ilk kez gerekir
const briefMakers = {
  saptirma: () => deflect && new DeflectBrief({ world, root: $('#app'), latest: () => ({ t: curT() }), dui: deflect, asts: S.asts, padOf: padOfRocket,
    rockets: () => ROCKET_IDS.filter((id) => tliCapacity(id) > 0) }),
  lagrange: () => new LagrangeBrief({ world, root: $('#app'), latest: () => ({ t: curT() }), lg: lagrange, onFly: (key) => lagrange.onFly(key) }),
  carpma: () => impactui && new ImpactBrief({ world, root: $('#app'), latest: () => ({ t: curT() }), iu: impactui, asts: S.asts, astui: S.astui,
    satPos: (id, t) => S.tracker.icrfOf(id, t), follow: (id) => followSat(id) }),
};
export const briefFor = (exp) => briefs[exp] || (briefMakers[exp] && (briefs[exp] = briefMakers[exp]() || undefined)) || null;
const briefed = () => [...new Set([...Object.keys(briefs), ...Object.keys(briefMakers)])];

// Brifing, Laboratuvar merkezinden Ay görevi seçilince açılır (sayfa başına bir kez; ilk görev henüz hazır değilse hazır olunca: ready işleyicisi).
// Laboratuvar'ın açılışı, yenileme, geri/ileri, K kısayolu ve Lagrange'dan "bu profille uç" geçişi brifingi açmaz (brifingtext.js briefKind).
// Deneye giriş üç yerden aynı yoldan: merkezin listesi, panel başlığındaki deney sekmeleri (#labNav) ve brifing kartının tepesindeki seçici (BRIEF_NAV).
// Her girişte önce deneyin brifingi açılır (görüldüyse kısa "kaldığım yerden devam" kartıyla); paneldeki brifing düğmesi (#labBriefBtn) de açar.
function enteredExp(exp) {
  if (!exp || !briefed().includes(exp)) return;
  briefEntered.add(exp);
  setTimeout(() => girisBrifingi(exp), 0);                                       // labui.show (ve gökyüzü motoru) kurulduktan sonra
}
function girisBrifingi(exp) {
  const B = briefFor(exp), bk = B && urlApplied && briefKind({ visited: B.seen(), view: S.VIEW, exp: labui.page, entered: true, briefed: briefed() });
  if (bk && !B.active) B.open(bk);
}
// açılışta: adresin deneyi, ya da görev hazırlanırken merkezden girilmiş deney
export function ilkBrifing() {
  const B = briefFor(labui.page), ent = briefEntered.has(labui.page), bk = B && briefKind({ search: ent ? '' : tamAdres().search, visited: B.seen(), view: S.VIEW, exp: labui.page, entered: ent, briefed: briefed() }); if (bk) B.open(bk);
}
export function kurBrifGirisi() {
  for (const id of ['#lab-home', '#labNav']) $(id).addEventListener('click', (e) => { const b = e.target.closest('[data-exp]'); if (b && b.dataset.exp !== labui.page) enteredExp(b.dataset.exp); });      // labui.show panelin kendi işleyicisinde
  $('#labBriefBtn').addEventListener('click', () => { const B = briefFor(labui.page); if (B && !B.active && !S.designing) B.open(B.seen() ? 'return' : 'new'); });
  BRIEF_NAV.items = [{ exp: LAB_HOME, t: 'Laboratuvar', icon: 'flask' }, { exp: 'ay', t: 'Ay görevi', icon: 'rocket' }, { exp: 'saptirma', t: 'Saptırma', icon: 'shield' },
    { exp: 'carpma', t: 'Çarpma riski', icon: 'target' }, { exp: 'lagrange', t: 'Lagrange', icon: 'orbit' }];
  BRIEF_NAV.go = (exp) => { labui.show(exp); enteredExp(exp); };                  // açık brifing, başka deneye geçilince kapanır (syncWorkspace)
}
