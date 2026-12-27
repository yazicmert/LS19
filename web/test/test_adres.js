// Adres çubuğu ve kalınan yer (js/adres.js): yeni açılış ana sayfadan başlar; yenileme, geri düğmesi, dil değişimi ve paylaşılan bağlantı yerini korur
// (Node 20+): cd web && node test/test_adres.js
/* global location, history */
import { deflectuiSrc, lagrangeSrc } from './labsrc.js';
import fs from 'node:fs';
import { check, bitir } from './denetim.js';
import { resolveView } from '../js/labui.js';
import { tamAdres, adresYaz, YER_KEYS } from '../js/adres.js';
import { stateFromLink } from '../js/labtext.js';
import { lgStateFromLink } from '../js/lagrange.js';
import { appSrc } from './appsrc.js';

// tarayıcı geçmişi: kayıtların adresi ve durumu; yenile() durumu korur, ac() yeni sekme
let Y, i; const ac = (href) => { Y = [{ href, state: null }]; i = 0; };
Object.defineProperty(globalThis, 'location', { configurable: true, get: () => new URL(Y[i].href) });
globalThis.history = { get state() { return Y[i].state; }, replaceState(s, _, u) { Y[i] = { href: String(u), state: structuredClone(s) }; }, pushState(s, _, u) { Y.length = i + 1; Y.push({ href: String(u), state: structuredClone(s) }); i++; } };
const yer = () => { const q = tamAdres().searchParams; return resolveView({ mode: q.get('mode'), exp: q.get('exp'), tab: q.get('tab'), tabOwner: () => null }); };
const K = 'https://ls19.test/';

ac(K); check('yalın adres: yer yok, açılış ana sayfası', yer() === null);
{ const u = tamAdres(); u.searchParams.set('mode', 'lab'); u.searchParams.set('exp', 'lagrange'); u.searchParams.set('nokta', 'L2'); u.searchParams.set('sapma', '25'); adresYaz(u, { nav: 'lab/lagrange' }, true); }
check('Lagrange açılınca görünen adres yalın kalır', location.href === K && Y.length === 2);
check('yenileme: aynı deney ve ayarlar', yer().exp === 'lagrange' && lgStateFromLink(tamAdres().searchParams).point === 'L2' && history.state.nav === 'lab/lagrange');
i = 0; check('geri: önceki kaydın yeri', yer() === null); i = 1;
{ const h = location.href; ac(h); } check('kapatıp yeniden açınca (görünen adres) ana sayfa', yer() === null);
ac(K + '?mode=lab&exp=saptirma&hedef=99942&yontem=kin&lang=en&cam=MOON#kurgu=abc');
check('paylaşılan bağlantı bölümü açar', yer().exp === 'saptirma' && stateFromLink(tamAdres().searchParams).des === '99942');
adresYaz(tamAdres(), { based: true });
check('sonra çubuk kısalır; dil, öteki anahtarlar ve # kısmı kalır', location.href === K + '?lang=en&cam=MOON#kurgu=abc' && history.state.based);
check('kısalan bağlantı yenilenince aynı deneme', yer().exp === 'saptirma' && stateFromLink(tamAdres().searchParams).des === '99942' && tamAdres().searchParams.get('lang') === 'en');
{ const once = tamAdres().href; adresYaz(tamAdres()); check('yazıp okumak adresi değiştirmez', tamAdres().href === once); }
ac(K + '?mode=lab'); history.replaceState({ yer: 'mode=sky&kotu=1' }, '', K + '?mode=lab'); check('geçmiş kaydındaki yer adrestekinden önce gelir; tanınmayan anahtar alınmaz', yer().view === 'sky' && !tamAdres().searchParams.has('kotu'));
check('dil, kamera ve ölçüm anahtarları yer sayılmaz', !['lang', 'cam', 'seek', 'cine', 'play', 'skycam', 'olcum', 'brifing'].some((k) => YER_KEYS.includes(k)));

const oku = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), app = appSrc(), html = oku('index.html');
check('önceki ziyaretin yeri tarayıcıda saklanmaz', !/ls19\.mode|ls19\.exp['"]/.test(app));
check('bölüm adrese yalnız adres.js üzerinden yazılır', [app, deflectuiSrc(), lagrangeSrc()].every((s) => !/history\.(replace|push)State\(/.test(s)) && /if \(!history\.state\) \{ syncWorkspace\(\); return; \}/.test(app));
check('ayarı olmayan bölümlerin de bağlantı düğmesi var', /data-baglanti="\?mode=sky"/.test(html) && /data-baglanti="\?mode=lab&amp;exp=carpma"/.test(html));
bitir('adres ve kalınan yer', 14);
