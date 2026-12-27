'use client';
// site aramasının durumu (başlıktaki SiteSearch ve ana sayfadaki Lookup ortak kullanır). İlk odakta /search.json dizini ve sözlük bir kez yüklenir;
// yazdıkça yerel kümeler süzülür, iki harften sonra sunucu uçları sorulur (lib/canliAra.js). Kümeler lib/siteAra.js'te kurulur.
// Sözlük ve ülke adları ilk odakta iner (lib/i18nKabuk.js): kutunun kendisi için gerekmez, her sayfanın paketinde ~80 KB tutardı.
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { liveRows } from '@/lib/liveRows';
import { kabuk } from '@/lib/i18nKabuk';
import { surumlu } from '@/lib/config';
import { EN_AZ, UCLAR, bekliyor, yanitsiz } from '@/lib/canliAra';
import { kumeler, listeler, ornekler } from '@/lib/siteAra';

// bir kez yüklenen, sayfalar arası paylaşılan kaynak; başarısız yükleme saklanmaz
const birKez = (yukle) => { let p = null; return () => (p ||= yukle().catch((e) => { p = null; throw e; })); };
const dizin = birKez(async () => { const r = await fetch(surumlu('/search.json')); if (!r.ok) throw new Error(String(r.status)); return r.json(); });
const sozluk = birKez(async () => {
  const [a, b] = await Promise.all([import('@/lib/i18n'), import('@/lib/country')]);
  return { t: a.t, clsName: a.clsName, num: a.num, countryLabel: b.countryLabel, countryNames: b.countryNames, gezegenler: (s) => ['en', 'tr'].map((l) => a.t(l).pl.names[s]) };
});

function useKaynak() {
  const [k, setK] = useState({ state: 'idle', data: null, dict: null });
  const ensure = () => {
    if (k.state === 'loading' || k.state === 'ready') return;
    setK((x) => ({ ...x, state: 'loading' }));
    Promise.all([dizin(), sozluk()]).then(([data, dict]) => setK({ state: 'ready', data, dict }), () => setK({ state: 'error', data: null, dict: null }));
  };
  return [k, ensure];
}
// canlı kümeler: kısa bir beklemeyle sorulur, her uç gelince kendi satırlarını yazar
function useCanli(q, lang) {
  const [live, setLive] = useState({});
  useEffect(() => {
    if (q.length < EN_AZ) return undefined;
    const c = new AbortController(), sor = async (uc) => { const r = await liveRows(UCLAR[uc](encodeURIComponent(q), lang), q, c.signal); if (r) setLive((x) => ({ ...x, [uc]: r })); };
    const tm = setTimeout(() => Object.keys(UCLAR).forEach(sor), 280);
    return () => { clearTimeout(tm); c.abort(); };
  }, [q, lang]);
  return live;
}
// kutunun altındaki durum satırı: yükleniyor, yüklenemedi, aranıyor, sonuç yok, canlı katalog yanıtsız
function durumMetni({ state, q, S, bulundu, live }) {
  if (state !== 'ready') return S[state] || null;
  if (!q) return null;
  if (yanitsiz(live, q)) return bulundu ? S.partial : S.failed(q);
  if (bulundu) return null;
  return bekliyor(live, q) ? S.searching : S.none(q);
}

export function useSiteAra(lang, { ornek = false } = {}) {
  const [yazi, setYazi] = useState(''), [open, setOpen] = useState(false), [picked, setPicked] = useState(null), router = useRouter();
  const [{ state, data, dict }, ensure] = useKaynak(), q = yazi.trim(), live = useCanli(q, lang), L = useMemo(() => (dict ? dict.t(lang) : null), [dict, lang]);
  const { gruplar, flat } = useMemo(() => {
    if (!L || (!q && !ornek)) return { gruplar: [], flat: [] };
    const c = { ...dict, lang, L, data, live, q }, g = q ? kumeler(c) : ornekler(c);
    return { gruplar: g, flat: [...g.flatMap(([, r]) => r), ...(q ? listeler(c, g) : [])] };
  }, [L, dict, data, live, q, lang, ornek]);
  // seçili satır adresiyle tutulur: canlı sonuçlar listenin ortasına girince vurgu ve Enter aynı sonuçta kalır; adres listede yoksa ilk satır
  // (boş kutudaki örneklerde hiçbiri: Enter sayfa değiştirmesin)
  const active = Math.max(q ? 0 : -1, flat.findIndex((r) => r.href === picked));
  const step = (d) => setPicked(flat[Math.max(0, Math.min(active + d, flat.length - 1))]?.href ?? null);
  const yaz = (s) => { setYazi(s); setPicked(null); };
  const go = (r) => {
    if (!r) return;
    setOpen(false); yaz('');
    // sonuç açık olan listenin süzülmüş hali: sayfa yeniden kurulmaz, liste adresi bu olayla okur (Filters.jsx useListState)
    if (new URL(r.href, window.location.origin).pathname === window.location.pathname) { window.history.pushState(null, '', r.href); window.dispatchEvent(new Event('ls19:query')); return; }
    router.push(r.href);
  };
  const S = L ? L.search : kabuk(lang).search;
  return {
    S, yazi, yaz, q, open, setOpen, ensure, gruplar, flat, active, picked, setPicked, step, go,
    durum: durumMetni({ state, q, S, bulundu: gruplar.length > 0, live }),
  };
}
