'use client';
// resimleri betiklerden önce istetir: dizinde diskler, kayıt sayfasında küre dokusu (cors: three'nin TextureLoader'ı crossOrigin ile ister, kip aynı
// olmalı). İstemci bileşeni olmalı: sunucu bileşenindeki <link rel="preload"> (ve lazy olmayan <img>) RSC yüküne ipucu olarak girer, sayfaya
// bağlantı veren her yerde ön getirmeyle resimler de iner (dizinde ölçüldü: 3,9 MB doku)
import { preload } from 'react-dom';

export default function TexPreload({ srcs, cors = false }) {
  for (const s of srcs) preload(s, { as: 'image', ...(cors ? { fetchPriority: 'low', crossOrigin: 'anonymous' } : { fetchPriority: 'high' }) });
  return null;
}
