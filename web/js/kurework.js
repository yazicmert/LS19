// Dünya ve Ay'ın ince küre ağları (1024×512) iş parçacığında: dokular inerken hazırlanır, sahne kurulurken ana iş parçacığını tutmaz (sceneload.js inceAglar)
import { kureDizileri } from './kureag.js';
self.onmessage = (e) => {
  const { Re, Rm, seg, patch } = e.data, d = kureDizileri(Re, seg[0], seg[1], true, patch), a = kureDizileri(Rm, seg[0], seg[1], false);
  self.postMessage({ dunya: d, ay: a }, [d.pos.buffer, d.uv.buffer, d.idx.buffer, a.pos.buffer]);
};
