// roket görünümünün ışığı: güneş, dolgu ve yansıma ortamı. Çıplak metal (çelik gövde, motor çanı) yansıyacak bir çevre ister; hazır resim
// indirmek yerine küçük bir oda (gök, ufuk, iki ışık paneli) kurulup bir kez ortam haritasına çevrilir.
function oda(THREE) {
  const s = new THREE.Scene(), panel = (c, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  const kure = new THREE.SphereGeometry(20, 32, 16), P = kure.attributes.position, renk = [], alt = new THREE.Color(0x1a2036), ust = new THREE.Color(0x7f8ca8), c = new THREE.Color();
  for (let i = 0; i < P.count; i++) { c.lerpColors(alt, ust, THREE.MathUtils.smoothstep(P.getY(i) / 20, -0.35, 0.6)); renk.push(c.r, c.g, c.b); }
  kure.setAttribute('color', new THREE.Float32BufferAttribute(renk, 3));
  s.add(new THREE.Mesh(kure, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  panel([7, 6.6, 6], 5, 22, 13, 2, 8); panel([2.2, 2.4, 3], 3, 22, -14, 0, 5);
  return s;
}
export function isikKur(THREE, renderer, scene) {
  const gunes = new THREE.DirectionalLight(0xfff4e6, 2.6), dolgu = new THREE.DirectionalLight(0xc9d3ff, 0.5);
  gunes.position.set(3.2, 1.6, 2.4); dolgu.position.set(-2, -0.5, 1.5); scene.add(gunes, dolgu, new THREE.HemisphereLight(0xc9d3ff, 0x0b1660, 0.3));
  const uretec = new THREE.PMREMGenerator(renderer), kaynak = oda(THREE), hedef = uretec.fromScene(kaynak, 0.03, 0.1, 60);
  scene.environment = hedef.texture; scene.environmentIntensity = 0.55;
  kaynak.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); uretec.dispose();
  return () => hedef.dispose();
}
