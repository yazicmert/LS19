'use client';
// "Nasıl ölçer?": yöntemin şeması. Görünürken kendiliğinden oynar, düğmeyle durur; hareketi azaltmak isteyende durağan şemayla başlar
import { useEffect, useRef, useState } from 'react';
import { SAHNE } from '@/components/ilkeSahneleri';

export default function Ilke({ tur, metin, S }) {
  const kutu = useRef(null), [gorunur, setGorunur] = useState(false), [acik, setAcik] = useState(false), Sahne = SAHNE[tur];
  useEffect(() => {
    setAcik(!matchMedia('(prefers-reduced-motion: reduce)').matches);
    const goz = new IntersectionObserver(([e]) => setGorunur(e.isIntersecting), { threshold: 0.3 });
    goz.observe(kutu.current);
    return () => goz.disconnect();
  }, []);
  return (
    <figure className="ilk" ref={kutu} data-oynar={(gorunur && acik) || undefined}>
      <svg viewBox="0 0 300 170" aria-hidden="true"><Sahne s={S.on} /></svg>
      <figcaption>
        <span className="ilk__ust"><strong>{S.title}</strong><button type="button" className="ilk__dug" onClick={() => setAcik(!acik)}>{acik ? S.stop : S.play}</button></span>
        {metin} <span className="ilk__not">{S.note}</span>
      </figcaption>
    </figure>
  );
}
