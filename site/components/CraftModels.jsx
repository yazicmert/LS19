'use client';
// araç sayfasındaki 3B model(ler): birden çok model varsa (Cassini + Huygens, Perseverance + Ingenuity…) düğmelerle seçilir; ModelViewer'ın
// kendi renkleri korunur. Props yalnız düz veri (dizgeler): istemci bileşenine işlev geçmez.
import { useState } from 'react';
import ModelViewer from '@/components/ModelViewer';
import { zoomHint } from '@/lib/modelzoom';

export default function CraftModels({ lang, models, pick, loading, error, hint, scaleLabel }) {
  const [k, setK] = useState(0), m = models[k];
  return (
    <div className="crm">
      {models.length > 1 ? (
        <div className="crm__pick" role="group" aria-label={pick}>
          {models.map((x, i) => <button key={x.src} type="button" className="chip" aria-pressed={i === k} onClick={() => setK(i)}>{x.label}</button>)}
        </div>
      ) : null}
      <ModelViewer key={m.src} src={m.src} keepMaterials yaw={m.yaw ?? -0.6} label={m.aria} loading={loading} error={error} hint={zoomHint(m.src, hint, lang)} scaleLabel={m.scale ? scaleLabel : ''} scaleValue={m.scale || ''} />
    </div>
  );
}
