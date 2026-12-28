'use client';
// resimleri betiklerden önce istetir: dizinde diskler, kayıt sayfasında küre dokusu (cors: küreyi çizen kitaplık fetch ile ister, tür ve kip
// aynı olmalı, yoksa dosya iki kez iner). İstemci bileşeni olmalı: sunucu bileşenindeki <link rel="preload"> (ve lazy olmayan <img>) RSC yüküne ipucu olarak girer, sayfaya
// bağlantı veren her yerde ön getirmeyle resimler de iner (dizinde ölçüldü: 3,9 MB doku)
import { preload } from 'react-dom';

export default function TexPreload({ srcs, cors = false }) {
  for (const s of srcs) preload(s, cors ? { as: 'fetch', fetchPriority: 'low', crossOrigin: 'anonymous' } : { as: 'image', fetchPriority: 'high' });
  return null;
}
