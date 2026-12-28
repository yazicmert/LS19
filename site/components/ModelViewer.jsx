'use client';
// uzay aracı, uydu ve gök taşı modeli kutusu (GLB; gök taşında hacim eşdeğeri yarıçap 1, +Y dönme ekseni). Kobalt alanda tek Güneş ışığıyla, kendi ekseni
// çevresinde yavaş döner (azaltılmış hareket tercihinde durur), sürükleme ve ok tuşlarıyla döndürülür. Çizim ve yükleme kendi kitaplığımızda: lib/model3b
import { useEffect, useRef, useState } from 'react';
import { modelKutusu } from '@/lib/model3b/izleyici';
import { zoomOf } from '@/lib/modelzoom';

const RETRY = { en: 'Try again', tr: 'Yeniden dene' };
// 3B kutunun iletisi: yükleniyor ya da hata ve "yeniden dene" (PlanetGlobe.jsx de kullanır)
export function StageMessage({ state, loading, error, retry }) {
  if (state === 'ready') return null;
  return (
    <div className="mv__msg" role="status">
      <p>{state === 'error' ? error : loading}</p>
      {state === 'error' ? <button type="button" className="btn btn--paper" onClick={retry}>{RETRY[document.documentElement.lang === 'tr' ? 'tr' : 'en']}</button> : null}
    </div>
  );
}
// keepMaterials: uydu modellerinin kendi renkleri (folyo, paneller) korunur; asteroitlerde dokusuz yüzey kaya grisine çevrilir
// shape: GLB yerine ışık eğrisi modeli (src: /models/damit kovası, shape: asteroidin gösterimi; lib/asteroit3b)
// fill: gölgede kalan yüzler için güçlü dolgu ışığı (temsili uydu tipleri: anten yüzü de okunur kalsın)
// olcu: { lang, unit } verilirse yazılan ölçü modelin kendi en uzun kenarıdır (metreyle çizilen modeller)
// alet: uzay aracı aletinin dosya adı; yüzeyine malzemesinin deseni işlenir (lib/alet3b)
export default function ModelViewer({ src, label, loading, error, hint, scaleLabel, scaleValue, keepMaterials = false, yaw = 0, fill = false, shape = null, olcu = null, alet = null }) {
  const host = useRef(null), kutu = useRef(null);
  const [state, setState] = useState('loading'), [boy, setBoy] = useState(null);
  useEffect(() => {
    const k = kutu.current = modelKutusu(host.current, { yol: src, sekil: shape, kaya: !keepMaterials, alet, dolgu: fill, yaw, yakin: zoomOf(src), durum: (ad, b) => { setState(ad); if (b) setBoy(b); } });
    return k.kapat;
  }, [src, keepMaterials, yaw, fill, shape, alet]);
  return (
    <figure className="mv">
      <div className="mv__stage" ref={host} tabIndex={0} role={state === 'error' ? 'group' : 'img'} aria-label={label} data-state={state}>
        <StageMessage state={state} loading={loading} error={error} retry={() => kutu.current.tekrar()} />
      </div>
      <figcaption className="mv__cap">
        <span>{hint}</span>
        <span className="mv__scale">{olcu ? (boy ? <>{scaleLabel} <b>{new Intl.NumberFormat(olcu.lang, { maximumFractionDigits: boy < 10 ? 1 : 0 }).format(boy)} {olcu.unit}</b></> : null) : <>{scaleLabel} <b>{scaleValue}</b></>}</span>
      </figcaption>
    </figure>
  );
}
