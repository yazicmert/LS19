'use client';
// aletin 3B modeli: yalnız ekrana yaklaşınca yüklenir
import { useEffect, useRef, useState } from 'react';
import ModelViewer from '@/components/ModelViewer';

export default function AletModel(props) {
  const kutu = useRef(null), [yakin, setYakin] = useState(false);
  useEffect(() => {
    const goz = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setYakin(true); goz.disconnect(); } }, { rootMargin: '150px' });
    goz.observe(kutu.current);
    return () => goz.disconnect();
  }, []);
  return <div className="alt__3b" ref={kutu}>{yakin ? <ModelViewer {...props} keepMaterials fill yaw={0.5} /> : null}</div>;
}
