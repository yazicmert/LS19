'use client';
// görev yolları sahnesi (3B, sinematik): dokulu cisim (Satürn'de halka), büyük uydular (oskülatör öğelerden Kepler ile, sahnenin saatine
// göre), uzay araçlarının yolları zamanla çizilir. Gerçek yollar JPL Horizons'tan (public/yol/*.json; cismin ekvator düzleminde, yarıçap
// birimi), şematikler GCAT öğelerinden (biçim ve boyut gerçek, yönelim temsilî; kesik çizgi).
//   mode 'craft': tek araç; varış kesiti, sonra varsa bilim yörüngesi. "Araca kilitlen" kamerayı aracın üstüne alır.
//   mode 'all'  : tarih kipi; saat yıllar boyunca ilerler, her görev varış tarihinde çizilir, geçmiştekiler soluk kalır. Lejanttan biri
//                 seçilirse yalnız o oynatılır.
// Kürenin yönelimi ve Güneş ışığı sahnenin saatine göre (body.rot: IAU dönme hızı + Horizons'tan yıllık yönelim ankrajları; body.sun: Güneş'in
// yönü, yıllık): gece yüzü karanlık. Hızlı oynatmada küre saniyede 0,3 turdan hızlı döneceğinse kesitin en yakın geçiş anındaki yönelimde durur.
// Küçük cisimlerde küre yerine cismin 3B şekil modeli (body.model; ortalama yarı boyutu 1 birime ölçeklenir); geçişler yüzlerce yarıçap
// uzaktan olabildiği için sahne boyutu en yakın geçişe göre büyür, araç noktası kamera uzaklığıyla ölçeklenir.
// Hesaplar lib/trajectoryMath.js'te, 3B kurulum trajectoryScene3d.js'te; burada yalnız düğmeler ve yazılar.
// Renkler belirteçlerden (kobalt alan üstünde --on-cobalt*). three yalnız görününce yüklenir; azaltılmış harekette kendiliğinden oynamaz.
import { useEffect, useMemo, useRef, useState } from 'react';
import { num } from '@/lib/i18n';
import { cleanupBag } from '@/lib/cleanup';
import { trajectoryScene } from './trajectoryScene3d';

const HUD_MS = 120;                                                         // üst yazı en çok saniyede ~8 kez yenilenir
const fmtDate = (lang, ms) => new Date(ms).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

export default function TrajectoryScene({ lang, mode = 'all', body, moons = [], tracks, S }) {
  const host = useRef(null), api = useRef(null), labelRef = useRef(null);
  const [state, setState] = useState('idle'), [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(1), [follow, setFollow] = useState(false);
  const [solo, setSolo] = useState(null), [hud, setHud] = useState({ date: '', name: '', seg: '' });
  const schem = useMemo(() => tracks.some((t) => !t.file), [tracks]);
  useEffect(() => {
    const el = host.current; if (!el) return undefined;
    const bag = cleanupBag(); let hudAt = 0;
    const onHud = ({ t, name, seg }) => {
      const now = performance.now(); if (now - hudAt <= HUD_MS) return;
      hudAt = now;
      setHud((h) => { const date = fmtDate(lang, t); return h.date === date && h.name === name && h.seg === seg ? h : { date, name, seg }; });
    };
    const start = async () => {
      setState('loading');
      try {
        const scene = await trajectoryScene(el, { mode, body, moons, tracks, bag, label: labelRef, onHud });
        if (bag.closed) return;
        api.current = scene; bag.add(() => { api.current = null; });
        if (scene) setPlaying(scene.playing);
        setState(scene ? 'ready' : 'error');
      } catch { if (!bag.closed) setState('error'); }
    };
    // yalnız görünür olunca yüklenir
    const lazy = new IntersectionObserver(([en]) => { if (en.isIntersecting) { lazy.disconnect(); start(); } }, { rootMargin: '200px' }); lazy.observe(el);
    bag.add(() => lazy.disconnect());
    return bag.close;
  }, [tracks, moons, body, mode, lang]);

  const ready = state === 'ready';
  const togglePlay = () => { setPlaying(!playing); api.current?.play(!playing); };
  const pickSpeed = (v) => { setSpeed(v); api.current?.speed(v); };
  const toggleFollow = () => { setFollow(!follow); api.current?.follow(!follow); };
  const pickSolo = (id) => { setSolo(id); if (api.current) { api.current.solo(id); setPlaying(true); } };
  return (
    <figure className="tj">
      <div className="mv__stage tj__stage" ref={host} tabIndex={0} role="img" aria-label={S.aria}>
        {!ready ? <p className="mv__msg" role="status">{state === 'error' ? S.error : S.loading}</p> : null}
        <span className="tj__lab mono" ref={labelRef} aria-hidden="true">{hud.name}</span>
        {ready ? <p className="tj__hud mono" aria-live="off"><b>{hud.date}</b>{hud.seg ? <span>{S.seg[hud.seg]}</span> : null}</p> : null}
      </div>
      <figcaption className="tj__bar">
        <button type="button" className="chip" onClick={togglePlay} disabled={!ready}>{playing ? S.pause : S.play}</button>
        <span className="tj__grp" role="group" aria-label={S.speed}>
          {[0.5, 1, 2, 4].map((v) => <button key={v} type="button" className="chip" aria-pressed={speed === v} disabled={!ready} onClick={() => pickSpeed(v)}>×{num(lang, v, v % 1 ? 1 : 0)}</button>)}
        </span>
        {mode === 'craft' ? <button type="button" className="chip" aria-pressed={follow} disabled={!ready} onClick={toggleFollow}>{S.follow}</button> : null}
        <span className="tj__hint">{S.hint}</span>
      </figcaption>
      {mode === 'all' ? (
        <div className="tj__legend" role="group" aria-label={S.legend}>
          <button type="button" className="chip" aria-pressed={solo === null} onClick={() => pickSolo(null)}>{S.allMissions}</button>
          {tracks.map((t) => (
            <button key={t.id} type="button" className={`chip${t.file ? '' : ' tj__schem'}`} aria-pressed={solo === t.id} onClick={() => pickSolo(t.id)}>
              {t.name}<span className="mono tj__yr">{(t.arrive || '').slice(0, 4)}</span>
            </button>
          ))}
        </div>
      ) : null}
      <p className="note">{S.note}{schem ? ` ${S.schemNote}` : ''}</p>
    </figure>
  );
}
