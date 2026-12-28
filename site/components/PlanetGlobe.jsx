'use client';
// dokulu gezegen küresi (çizim: lib/gezegen3b). layers: görünüm düğmeleri (Dünya, Venüs). Sürükleyerek ya da yan oklarla çevrilir; azaltılmış harekette kendiliğinden dönmez.
// pitchMin: aşağı bakışın sınırı (radyan). Plüton'da güney hiç görüntülenmedi (gri); alttan bakınca küre gri bir diske dönmesin
import { useEffect, useRef, useState } from 'react';
import { gezegenKutusu } from '@/lib/gezegen3b/index';
import { StageMessage } from './ModelViewer';

export default function PlanetGlobe({ slug = null, r = 1, layers, ring = null, sun = null, front, tilt = 0, retro = false, pitchMin, label, loading, error, hint, names = null }) {
  const host = useRef(null), kutu = useRef(null), [state, setState] = useState('loading'), [lay, setLay] = useState(0), key = JSON.stringify([layers, sun]);
  useEffect(() => {
    const k = kutu.current = gezegenKutusu(host.current, { cisim: slug, r, gorunumler: layers, halka: ring, gunes: sun, on: front, egiklik: tilt, ters: retro, egimEnAz: pitchMin, durum: setState });
    setLay(0); return k.kapat;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, r, key, ring, tilt, retro, front, pitchMin]);
  return (
    <figure className="mv">
      <div className="mv__stage pg__stage" ref={host} tabIndex={0} role={state === 'error' ? 'group' : 'img'} aria-label={label} data-state={state}>
        <StageMessage state={state} loading={loading} error={error} retry={() => kutu.current.tekrar()} />
      </div>
      <figcaption className="mv__cap pg__cap">
        <span>{hint}</span>
        {names && layers.length > 1 ? <span className="pg__lay" role="group" aria-label={names.aria}>{layers.map((y, i) => <button key={y.k} type="button" className="chip" aria-pressed={lay === i} onClick={() => { setLay(i); kutu.current.goster(i); }}>{names[y.k]}</button>)}</span> : null}
      </figcaption>
    </figure>
  );
}
