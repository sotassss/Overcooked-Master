// 効果音（WebAudio で合成。音源ファイルなし）
const TONES = {
  pick: [[660, 0.04]], place: [[440, 0.04]], cut: [[880, 0.05], [1100, 0.05]],
  serve: [[784, 0.08], [988, 0.08], [1318, 0.12]], wrong: [[220, 0.2]], expire: [[180, 0.25]],
  cooked: [[1046, 0.08]], burnt: [[300, 0.15], [200, 0.2]], fire: [[150, 0.3]],
  fall: [[500, 0.1], [300, 0.1], [150, 0.2]], throw: [[520, 0.05]], catch: [[700, 0.05]],
  warp: [[400, 0.05], [800, 0.08]], end: [[523, 0.12], [659, 0.12], [784, 0.25]], wash: [[900, 0.06]],
  lever: [[330, 0.05], [660, 0.07]], quake: [[90, 0.25], [70, 0.3], [60, 0.35]],
};
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; }
  play(type) {
    const seq = TONES[type];
    if (!seq || this.muted) return;
    try {
      this.ctx ??= new AudioContext();
      let t = this.ctx.currentTime;
      for (const [f, d] of seq) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = 'square'; o.frequency.value = f;
        g.gain.setValueAtTime(0.04, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
        o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + d);
        t += d * 0.9;
      }
    } catch { /* 音が出せない環境でも遊べる */ }
  }
}
