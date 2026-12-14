// Bağımsız laboratuvar hesapları. Yalnız son istek ekranı güncelleyebilir.
// Boştaki worker tekrar kullanılır. Sürmekte olan CPU hesabını iptal etmek için sonlandırılır.
export class LatestJob {
  constructor(create, fallback = null) {
    this.create = create;
    this.fallback = fallback;
    this.id = 0;
    this.current = null;
    this.worker = null;
  }
  cancel(dispose = false) {
    if (dispose || this.current) this.release();
    clearTimeout(this.timer);
    this.current = null;
  }
  release() {
    this.worker?.terminate();
    this.worker = null;
  }
  start(key, input, done, progress) {
    if (this.current?.key === key) return;
    this.cancel();
    const job = { id: ++this.id, key, input, done, progress };
    this.current = job;
    try {
      if (!this.worker) {
        const w = this.worker = this.create();
        w.onmessage = ({ data }) => {
          if (w !== this.worker || !this.current || data.id !== this.current.id) return;
          if (data.type === 'progress') this.current.progress?.(data);
          else this.finish(this.current, data);
        };
        w.onerror = w.onmessageerror = (e) => {
          if (w === this.worker) this.failed(e);
        };
      }
      this.worker.postMessage({ ...input, id: job.id });
    } catch (err) { this.failed(err); }
  }
  failed(err) {
    this.release();
    const job = this.current;
    if (!job) return;
    if (!this.fallback) {
      this.finish(job, { type: 'error', error: String(err.message || err) });
      return;
    }
    this.timer = setTimeout(() => {
      if (this.current !== job) return;
      let data;
      try { data = { type: 'done', result: this.fallback(job.input) }; }
      catch (e) { data = { type: 'error', error: String(e.message || e) }; }
      this.finish(job, data);
    }, 0);
  }
  finish(job, data) {
    this.current = null;
    job.done(data);
  }
}

// Durumlu hesaplarda (yakın geçiş taraması) worker bir sonraki adımın girdisini tutar.
// Ara istekler kuyruğa yığılmaz. Devam eden işlem bitince yalnız son seçim gönderilir.
export class WorkerSession {
  constructor(create, receive, error) {
    this.create = create;
    this.receive = receive;
    this.error = error;
    this.id = 0;
    this.worker = this.sent = this.next = null;
  }
  cancel() {
    ++this.id;
    this.next = null;
  }
  dispose() {
    this.cancel();
    this.worker?.terminate();
    this.worker = this.sent = null;
  }
  send(input) {
    this.next = { ...input, id: ++this.id };
    return this.dispatch();
  }
  dispatch() {
    if (this.sent || !this.next) return true;
    try {
      if (!this.worker) {
        const w = this.worker = this.create();
        w.onmessage = ({ data }) => {
          if (w !== this.worker || this.sent?.id !== data.id) return;
          if (data.type !== 'progress') this.sent = null;
          if (data.id === this.id) this.receive(data);
          this.dispatch();
        };
        w.onerror = w.onmessageerror = (err) => { if (this.worker === w) this.fail(err); };
      }
      this.sent = this.next;
      this.next = null;
      this.worker.postMessage(this.sent);
      return true;
    } catch (err) { this.fail(err); return false; }
  }
  fail(err) {
    this.dispose();
    this.error(err);
  }
}
