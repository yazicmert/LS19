// Sabit çekimde analitik çözümler. Konum km, zaman s.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Mission } from '../js/mission.js';
import { loadEphemeris } from '../js/engine.js';
import { zemThrust, joinPlan, terminalAccel } from '../js/descent.js';
import { add, sub, scale, norm } from '../js/vec3.js';

function close(actual, expected) {
  assert.ok(norm(sub(actual, expected)) < 1e-12, `${actual} ≠ ${expected}`);
}

const zero = [0, 0, 0], g = [0, 0, -0.00162], p = [1, -2, 4];
const v = [-0.15, 0.2, -0.03];
for (const t of [2, 17.5, 60]) {
  // Havada asılı kalmak için yalnızca bir kez −g gerekir.
  close(zemThrust(p, zero, g, p, zero, t), scale(g, -1));
  // İtkisiz düşüşte ve bilinen sabit itki altında hedef durumu ileri hesapla.
  for (const thrust of [zero, [0.001, -0.002, 0.003]]) {
    const vf = add(v, scale(add(g, thrust), t));
    const pf = add(p, scale(add(v, vf), t / 2));
    close(zemThrust(p, v, g, pf, vf, t), thrust);
  }
}
close(terminalAccel(zero, [0, 0, -0.001], g), scale(g, -1));

// 10 m yükseklik, 10 m yatay belirsizlik. Konum kazancı yarıya
// inerken radar ile ölçülen yatay hızın sönümü değişmez.
const low = [0.002, 0, 0.01], drift = [0, 0.0002, -0.0017];
close(terminalAccel(low, drift, g, 0, 100), [-0.00006, -0.0001, 0.00162]);

// Yeni plan ilk aralıkta iki uç komuta kesintisiz bağlanmalı ve
// iki yarım aralığın toplam itki büyüklüğü integralini korumalı.
const previous = [1, 0, 0], plan = { u: [[0, 2, 0], [0, 0, 2]], dt: 4 };
const start = joinPlan(previous, plan, 0);
const middle = joinPlan(previous, plan, plan.dt / 2);
const end = joinPlan(previous, plan, plan.dt);
close(start, previous);
close(end, plan.u[1]);
assert.ok(Math.abs((norm(start) + 2 * norm(middle) + norm(end)) / 4 - norm(plan.u[0])) < 1e-12);
// Aynı yarıçapta farklı boylamdaki bir noktanın radyal irtifası sıfır,
// teğet düzleme göre yüksekliği ise R(cos θ − 1) olmalı.
loadEphemeris(JSON.parse(fs.readFileSync(new URL('../data/rocsim_eph_2026Q4.json', import.meta.url))));
const radius = 1737, angle = Math.PI / 20;
const site = { r: radius, icrf: () => [radius, 0, 0] };
const rs = [radius * Math.cos(angle), -radius * Math.sin(angle), 0];
const local = Mission.prototype.localState.call({ site }, 1200000, rs, [0, 1, 0]);
close(local.plane, [rs[1], 0, radius * (Math.cos(angle) - 1)]);
close(local.p, [rs[1], 0, 0]);
console.log('TAMAM ZEM/ZEV, son iniş ve plan geçişi');
