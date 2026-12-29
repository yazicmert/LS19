// Çizici, sahne, kamera ve ışıklar: hepsi bir kez kurulur. 1 birim = 1 km; kamera merkezli çizim ve logaritmik derinlik.
import * as THREE from 'three';

export function ciziciKur(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  return r;
}
export const sahneKur = () => ({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(50, 1, 1e-5, 1e11) });

// gunesI: tonlamadan önce Güneş aydınlığı. Işık sayısı programların anahtarına girer: hepsi baştan eklenir, sonradan eklenen ışık programları yeniden derletirdi
export function isikKur(S, gunesI) {
  const sunLight = new THREE.DirectionalLight(0xffffff, Math.PI * gunesI);
  sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048); sunLight.shadow.bias = -0.00015; sunLight.shadow.normalBias = 0.00003;
  const ambient = new THREE.AmbientLight(0x8899bb, 0.02);
  // sinematik kipte soğuk dolgu ışığı (kameradan): gölgedeki gövde silüete dönmesin
  const cineFill = new THREE.DirectionalLight(0xaec3ff, 0);
  // uydu modellerinin dolgu ışığı (uydu3b/yakin.js kullanır)
  const satFill = new THREE.DirectionalLight(0xbfd0ff, 0); satFill.name = 'satFill';
  S.add(sunLight, sunLight.target, ambient, cineFill, cineFill.target, satFill, satFill.target);
  // motor ışığı görünmezken sayılan yedek ışık (scenewarm.js isikDengele)
  const yedekIsik = new THREE.PointLight(0x000000, 0, 0.1, 2); yedekIsik.name = 'yedekIsik'; S.add(yedekIsik);
  return { sunLight, ambient, cineFill, satFill, yedekIsik };
}
