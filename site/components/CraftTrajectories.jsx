'use client';
// araç sayfasında yollar: gittiği her yer için bir sahne; düğmelerle seçilir (aynı anda tek sahne: tarayıcıda tek WebGL bağlamı)
import { useState } from 'react';
import TrajectoryScene from '@/components/TrajectoryScene';

export default function CraftTrajectories({ lang, scenes, S, pick }) {
  const [k, setK] = useState(0), sc = scenes[k];
  return (
    <div className="crm">
      {scenes.length > 1 ? (
        <div className="crm__pick" role="group" aria-label={pick}>
          {scenes.map((x, i) => <button key={x.place} type="button" className="chip" aria-pressed={i === k} onClick={() => setK(i)}>{x.label}{x.track.file ? '' : ' ·'}</button>)}
        </div>
      ) : null}
      <TrajectoryScene key={sc.place} lang={lang} mode="craft" body={sc.body} moons={sc.moons} tracks={[sc.track]} S={S} />
    </div>
  );
}
