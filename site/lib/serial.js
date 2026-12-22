// tek sıralı istek kuyruğu (saf; Node'da sınanır): JPL eşzamanlı istek istemez, bu süreçte aynı anda en çok bir istek gider.
//  - bekleyen sayısı sınırlı: kuyruk doluysa yeni istek hemen hatayla döner (sayfa "şu an yanıt yok" der, işlev süresi boşuna dolmaz),
//  - kuyrukta bekleme süresi sınırlı: süresi dolan istek hiç gönderilmeden hatayla çıkar (sahibi çoktan gitmiş olabilir),
//  - aynı anahtar (adres) için tek uçuş: kuyrukta ya da yoldaysa aynı söz paylaşılır.
export class QueueError extends Error {}
export function serialQueue({ max = 20, waitMs = 20_000 } = {}) {
  const waiting = [], flights = new Map(); let busy = false;
  const next = async () => {
    if (busy) return;
    const job = waiting.shift(); if (!job) return;
    busy = true; clearTimeout(job.timer);
    try { job.resolve(await job.fn()); } catch (e) { job.reject(e); }
    busy = false; next();
  };
  return (key, fn) => {
    if (flights.has(key)) return flights.get(key);
    if (busy && waiting.length >= max) return Promise.reject(new QueueError(`istek kuyruğu dolu (${max})`));
    const p = new Promise((resolve, reject) => {
      const job = { fn, resolve, reject, timer: null };
      job.timer = setTimeout(() => { const i = waiting.indexOf(job); if (i >= 0) { waiting.splice(i, 1); reject(new QueueError('kuyrukta bekleme süresi doldu')); } }, waitMs);
      waiting.push(job);
    });
    flights.set(key, p);
    const land = () => { flights.delete(key); }; p.then(land, land);
    next();
    return p;
  };
}
