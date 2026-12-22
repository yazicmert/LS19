// Brifing kartları sahte sayfada gerçekten çizdirilir: cd web && node test/test_brifkart.js
//  1) Ay görevi: adımın çizimi arka plan hesabını başlatırken kart iki kez dolmaz (profil, roket, araçla arama)
//  2) saptırma: geçişin yolu hata verince istek kendiliğinden yinelenmez, hata ve "Yeniden dene" görünür; başka geçişte ve düğmeyle yeniden istenir
//  3) iş parçacığı dosyası inmezse (ileti boş gelir) neden İngilizce arayüzde de tam cümleyle yazılır
import { register } from 'node:module';

let fail = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek ? ' — ' + ek : ''}`); if (!ok) fail++; };

const { El, sahteSayfa } = await import('./sahte_dom.js');
register(new URL('./importmap_loader.mjs', import.meta.url));
const { $, liste, document } = sahteSayfa({ html: true });
{ const kart=(e)=>{for(let q=e;q;q=q.parentNode) if(/(^| )brief/.test(q.className||'')) return true; return false;};
  El.prototype.querySelector=function(s){const e=this.querySelectorAll(s)[0]; if(e) return e; if(this.bos||kart(this)) return null; if(!this.sec.has(s)) this.sec.set(s,Object.assign(new El(),{parentNode:this})); return this.sec.get(s);}; }
globalThis.CSS = { escape: (s) => String(s) };
let W=[]; const ayar={mod:'sessiz'};
globalThis.Worker = class { constructor(u){ this.gelen=[]; W.push(this); if(ayar.mod==='olu') setTimeout(()=>{ if(!this.olu&&this.onerror) this.onerror({message:'yüklenemedi'}); },0);} postMessage(m){ this.gelen.push(m);} terminate(){this.olu=true;} son(){return this.gelen.at(-1);} ver(d){ if(!this.olu&&this.onmessage) this.onmessage({data:d}); } };
const sonW=()=>W.at(-1);
for (const [ad, L] of [['dfMethod', ['kinetic', 'thrust', 'tractor']], ['dfScn', ['real', 'hypo']]]) {
  const R = L.map((v, k) => { const e = new El('input'); e.value = v; e.checked = k === 0; let c = e.checked; Object.defineProperty(e, 'checked', { get: () => c, set: (x) => { c = x; if (x) for (const q of R || []) if (q !== e) q.checked = false; } }); return e; });
  liste.set(`input[name=${ad}]`, R); const q = globalThis.document.querySelector;
  globalThis.document.querySelector = (s) => (s === `input[name=${ad}]:checked` ? R.find((e) => e.checked) : (R.find((e) => s === `input[name=${ad}][value=${e.value}]`)) || q(s));
}
liste.set('#dfSteps .step', [1, 2, 3, 4].map(() => new El('li')));
const T=await import('../js/labtext.js'); const { DeflectUI }=await import('../js/deflectui.js'); const { DeflectBrief }=await import('../js/brifsaptirma.js');
const DES=['99942','101955','433'], asts={ n:3,index:new Map(DES.map((d,i)=>[d,i])), C:{des:DES,cls:['ATE','APO','AMO'],pha:[1,1,0],gm:[0,0,0]}, info:{}, label:(i)=>'A'+DES[i], diam:()=>0.34, select(){}, search:()=>[0,1], fetchDetail:async()=>null, details:()=>({D:0.34,H:19,cls:'ATE',rho:2600}), elementsOf:()=>({a:1,epoch:2461000.5}) };
const CA=['2029-04-13','2036-03-27'].map((d,k)=>({et:T.etFromISO(d),dist:38000+k*1e6,vrel:7,bp:{vinf:6,bE:12000,b:3e4,xi:1e4,zeta:3e4}}));
const tur=(ms=0)=>new Promise(r=>setTimeout(r,ms));
const V={'#dfStart':'2027-01-01','#dfYears':'50','#dfMass':'600','#dfU':'6','#dfBeta':'3','#dfF':'1','#dfDays':'365','#dfGtM':'20000','#dfGtK':'1.5','#dfGtDays':'365','#dfDir':'along','#dfD':'','#dfRho':''};
for(const[k,v]of Object.entries(V))$(k).value=v;
const D=new DeflectUI({world:{scene:{add(){}}},asts,getT:()=>0,setCam(){},ui:{}});
const B=new DeflectBrief({world:{cam:{}},root:globalThis.document.body,latest:()=>({t:0}),dui:D,asts,rockets:()=>['FH'],padOf:()=>null});
const tara=()=>{const m=sonW().son();sonW().ver({type:'target',id:m.id,cas:CA,et0:m.etStart,et1:m.etStart+50*365.25*86400,ms:1,iz:{T:1}});};

// ---------------------------------------------------------------- 1) Ay görevi brifingi
{
  const { Briefing } = await import('../js/brifing.js');
  const cur = { site: 'A11', date: '2026-10-13', profile: 'APOLLO', rocket: 'GENEL', vehicle: 'two', landing: 'opt', ozel: null, lander: null };
  const A = new Briefing({ world: { cam: {} }, root: document.body, latest: () => null, defs: () => null, current: () => ({ ...cur }), preload() {}, padOf: () => null, onClose() {}, launch() {},
    live: () => new Promise(() => {}), liveStop() {}, design: async () => {} });
  const say = () => { const b = A.card.querySelector('.brief-body'); return `${A.stepKey()} ${b.querySelectorAll('.brief-opts').length}/${b.querySelectorAll('.brief-opt').length}`; }, r = [];
  A.open('new'); A.go(0); A.go(1); A.go(2); r.push(say()); await tur(5); r.push(say());
  A.stopLive(); A.go(3); r.push(say());
  A.intro('new'); A.onAct('vehicle'); A.go(1); r.push(say()); await tur(5); r.push(say());
  const tek = r.every((x) => / 1\//.test(x)) && r[0] === 'profil 1/6' && r[1] === r[0] && r[3] === 'ara 1/6' && r[4] === r[3];
  check('arka plan hesabını başlatan adımlarda (profil, roket, arama) kart bir kez dolar', tek, r.join(', '));
  A.close('away');
}

// ---------------------------------------------------------------- 2) saptırma: geçişin yolu
{
  B.open('new'); B.go(0); B.pickTarget('99942'); await tur(5); tara(); B.go(1);
  sonW().ver({ type: 'path', id: sonW().son().id, ca: D.caSel, path: [1, 2, 3, 4, 5, 6] });
  const yol = () => W.reduce((n, w) => n + w.gelen.filter((m) => m.cmd === 'path').length, 0), govde = () => B.card.querySelector('.brief-body');
  const n0 = yol(); ayar.mod = 'olu'; govde().querySelectorAll('.brief-opt')[D.caSel === 0 ? 1 : 0].click(); await tur(150);
  const n1 = yol() - n0, dugme = govde().querySelectorAll('[data-act="yeniden"]').length, liste1 = govde().querySelectorAll('.brief-opt').length;
  check('yol isteği hata verince aynı istek yinelenmez; hata, "Yeniden dene" ve geçiş listesi görünür', n1 === 1 && dugme === 1 && liste1 === 2, `${n1} istek, ${dugme} düğme, ${liste1} geçiş`);
  B.redraw(); B.redraw(); await tur(20); check('kart yenilenince de yeniden istenmez', yol() - n0 === 1, `${yol() - n0} istek`);
  ayar.mod = 'sessiz'; const d0 = govde().querySelectorAll('[data-act="yeniden"]')[0]; if (d0) d0.click(); await tur(5);
  check('"Yeniden dene" yolu bir kez daha ister', yol() - n0 === 2 && govde().querySelectorAll('[data-act="yeniden"]').length === 0, `${yol() - n0} istek`);
  sonW().ver({ type: 'path', id: sonW().son().id, ca: D.caSel, path: [1, 2, 3, 4, 5, 6] }); check('yol gelince saklanır', !!B.path && B.path.ca === D.caSel);
}

// ---------------------------------------------------------------- 3) iş parçacığı hatasının metni
{
  const { DfIsci } = await import('../js/dfisci.js'), { default: EN } = await import('../js/i18n/en.js');
  let m = null; const w = { postMessage() {}, terminate() {} }, q = new DfIsci(() => w); q.iste('path', { p: {} }, { bitti() {}, hata: (x) => { m = x; } }); w.onerror({ message: '' });
  check('boş iletili hata: tam cümle, sözlükte var', !!m && !/: ?$/.test(m) && !!EN[m], m);
}

console.log(fail ? `\n${fail} HATA` : '\nTAMAM');
process.exit(fail ? 1 : 0);
