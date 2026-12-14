// Deneylerin gerçek ileti işleyicilerini gecikmiş ve ters sıradaki yanıtlarla sınar.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { LatestJob } from '../js/labjob.js';
import { engineFor, resolveView } from '../js/labui.js';
import { AyMC } from '../js/aymc.js';
register('./importmap_loader.mjs', import.meta.url);
const { ImpactUI } = await import('../js/impactui.js');
const { DeflectUI } = await import('../js/deflectui.js');

class FakeWorker {
  messages = [];
  postMessage(msg) { this.messages.push(msg); }
  terminate() { this.stopped = true; }
  reply(msg) { this.onmessage({ data: msg }); }
}
const nodes = new Map();
globalThis.document = {
  querySelector(s) {
    if (!nodes.has(s)) nodes.set(s, { replaceChildren() {}, value: '' });
    return nodes.get(s);
  },
};
globalThis.Worker = FakeWorker;
const delay = () => new Promise((resolve) => setTimeout(resolve, 10));

for (const exp of ['constructor', '__proto__', 'toString']) {
  assert.equal(engineFor('lab', exp, 'sky'), 'sky');
  assert.equal(resolveView({ mode: 'lab', exp }).exp, 'home');
}
{
  const out = [], record = (m) => out.push(m.result);
  const job = new LatestJob(() => new FakeWorker(), (input) => input.n);
  job.start('A', { n: 1 }, record);
  const first = job.worker;
  job.start('A', { n: 1 }, record);
  assert.equal(first.messages.length, 1);
  job.start('B', { n: 2 }, record);
  const second = job.worker;
  assert.ok(first.stopped);
  first.reply({ id: 1, result: 1 });
  first.onerror({});
  second.reply({ id: 2, type: 'done', result: 2 });
  job.start('C', { n: 3 }, record);
  assert.equal(job.worker, second);
  second.reply({ id: 2, type: 'done', result: 2 });
  second.onerror({});
  job.cancel();
  await delay();
  assert.deepEqual(out, [2]);
  const fallback = new LatestJob(() => { throw new Error('Worker'); }, (input) => input.n);
  fallback.start('D', { n: 4 }, record);
  await delay();
  assert.deepEqual(out, [2, 4]);
}
{
  const sat = (id) => ({ NORAD_CAT_ID: id });
  const events = [], worker = new FakeWorker();
  const ui = Object.assign(Object.create(ImpactUI.prototype), {
    active: true, loaded: true, mode: 'sat', decaySeq: 0, sats: { gp: [sat(11)] },
    renderSatList() {}, hook: (type) => events.push(type),
  });
  globalThis.Worker = class { constructor() { return worker; } };
  ui.computeSats(); ui.computeSats();
  assert.equal(ui.doneFor, null);
  assert.equal(worker.messages.length, 1);
  ui.hide(); ui.refresh();
  ui.active = true; ui.refresh();
  assert.deepEqual(worker.messages.map((d) => d.cmd), ['run', 'pause', 'resume']);
  ui.sats.gp = [sat(12)]; ui.refresh();
  worker.reply({ id: 1, type: 'done', out: [{}] });
  assert.equal(ui.res, null);
  worker.reply({ id: 2, type: 'done', out: [{}] });
  assert.equal(ui.res[0].id, 12);
  assert.equal(events.filter((e) => e === 'sats').length, 1);
  ui.refresh();
  assert.equal(worker.messages.length, 5);
  ui.sats.gp = []; ui.refresh();
  assert.ok(!ui.satsReady() && !ui.res);
}
{
  globalThis.Worker = FakeWorker;
  const received = [];
  const ui = Object.assign(Object.create(DeflectUI.prototype), {
    mode: '', emit: (event, d) => received.push([event, d.ca]),
    clearResult() {}, hide3d() {}, resetIc() {},
  });
  ui.session = ui.createSession();
  ui.request('path', { p: { ca: 0 } });
  const w = ui.session.worker, first = w.messages[0];
  ui.request('path', { p: { ca: 1 } });
  ui.request('path', { p: { ca: 2 } });
  w.reply({ id: first.id, type: 'path', ca: 0 });
  assert.equal(w.messages.length, 2);
  assert.equal(w.messages[1].p.ca, 2);
  w.reply({ id: w.messages[1].id, type: 'path', ca: 2 });
  ui.request('porkchop', { p: { ca: 2 } });
  ui.resetScan();
  assert.ok(w.stopped && !ui.pcBusy && !ui.busy);
  w.reply({ id: w.messages[2].id, type: 'porkchop', r: {} });
  assert.deepEqual(received, [['path', 2]]);
}
{
  const mc = Object.assign(Object.create(AyMC.prototype), {
    id: 0, ws: [], runs: [], get: () => ({ tStart: 0, design: {}, landing: 'zem' }),
  });
  Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 4 }, configurable: true });
  const w = new FakeWorker();
  let count = 0;
  globalThis.Worker = class { constructor() { if (++count > 1) throw new Error('limit'); return w; } };
  mc.start();
  assert.ok(w.stopped && !mc.busy && !nodes.get('#mcRun').disabled);
  w.reply({ id: w.messages[0].id, type: 'run', run: {} });
  assert.equal(mc.runs.length, 0);
  assert.ok(nodes.get('#mcOut').hidden);
}
console.log('TAMAM — Laboratuvar deneylerinde iptal, iş sırası ve hata sonrası toparlanma');
