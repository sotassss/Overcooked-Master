// ひょっこりシェフ（Arduino＋サーボの物理ロボット）との通信と、ポップ予定表
//
// Arduino 側のプログラム: 研究計画/Study2/ロボ/arduino/hyokkori/hyokkori.ino
// 通信: Web Serial（Chrome / Edge）、115200 bps、1行1メッセージ
//   PC → Arduino:  P<id>,<保持ms> / D / E1 / E0 / Q / T / C<角度>
//   Arduino → PC:  A<id>,<ms>（受信） / U<id>,<ms>（上げ終わり） / H<id>,<ms>（下げ終わり）
//                  S<id>,<ms>（禁止中で動かず） / Q<ms>（時刻） / R（起動）

// 乱数（シード固定）
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

// ポップ予定表: 基準時刻 ± jitter 秒。試行の長さを超えるものは除く
export function makeSchedule(seed, duration, base = [20, 45, 70], jitter = 3) {
  const r = rng(seed);
  return base.map((t) => +(t + (r() * 2 - 1) * jitter).toFixed(2)).filter((t) => t > 1 && t < duration - 5).sort((a, b) => a - b);
}

export class RobotLink {
  constructor() {
    this.port = null; this.writer = null; this.reader = null;
    this.status = 'none';            // none / connected / error / unsupported
    this.offset = null;              // performance.now() − Arduino の millis()
    this.onLine = null;              // (msg) => void  受信した行（解析済み）
    this.onStatus = null;            // (status) => void
    this.lastPing = 0;
    if (!('serial' in navigator)) this.status = 'unsupported';
  }
  get connected() { return this.status === 'connected'; }

  async connect() {
    if (!('serial' in navigator)) { this.setStatus('unsupported'); return false; }
    try {
      this.port = await navigator.serial.requestPort();
      await this.port.open({ baudRate: 115200 });
      const enc = new TextEncoderStream();
      enc.readable.pipeTo(this.port.writable);
      this.writer = enc.writable.getWriter();
      this.setStatus('connected');
      this.readLoop();
      // Arduino は接続時にリセットされるので、少し待ってから時刻合わせ
      setTimeout(() => this.ping(), 2200);
      return true;
    } catch (e) {
      console.warn('robot connect failed', e);
      this.setStatus('error');
      return false;
    }
  }
  setStatus(s) { this.status = s; this.onStatus?.(s); }

  async readLoop() {
    const dec = new TextDecoderStream();
    this.port.readable.pipeTo(dec.writable).catch(() => {});
    this.reader = dec.readable.getReader();
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await this.reader.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (line) this.handle(line, performance.now());
        }
      }
    } catch (e) {
      console.warn('robot read error', e);
    }
    this.setStatus('error');
  }

  handle(line, now) {
    const c = line[0];
    if (c === 'Q') {
      const ms = +line.slice(1);
      if (this.lastPing) this.offset = (this.lastPing + now) / 2 - ms;   // 往復の真ん中で合わせる
      this.onLine?.({ type: 'sync', ms, offset: this.offset, raw: line });
      return;
    }
    const m = /^([AUHS])(\d+),(\d+)$/.exec(line);
    if (m) {
      const ms = +m[3];
      this.onLine?.({ type: { A: 'ack', U: 'up', H: 'down', S: 'suppressed' }[m[1]], id: +m[2], ms,
        pc: this.offset == null ? now : ms + this.offset, raw: line });
      return;
    }
    this.onLine?.({ type: line === 'R' ? 'ready' : 'other', raw: line });
  }

  async send(line) {
    if (!this.writer) return false;
    try { await this.writer.write(line + '\n'); return true; } catch { this.setStatus('error'); return false; }
  }
  ping() { this.lastPing = performance.now(); return this.send('Q'); }
  pop(id, holdMs = 3000) { return this.send(`P${id},${holdMs}`); }
  enable(on) { return this.send(on ? 'E1' : 'E0'); }
  test() { return this.send('T'); }
}
