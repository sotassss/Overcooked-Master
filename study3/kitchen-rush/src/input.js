// キーボード入力。press は次のステップで1回だけ true になる。
const P1 = {
  up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  action: ['Space'], work: ['KeyE'], dash: ['ShiftLeft'], throw: ['KeyQ'],
};
const P2 = {
  up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
  action: ['Enter', 'NumpadEnter'], work: ['ControlRight', 'Period'], dash: ['ShiftRight'], throw: ['Slash', 'Comma'],
};
export const KEYS_HELP = {
  p1: 'WASD 移動 / Space 拾う・置く / E 切る・洗う・消火（長押し） / Q 投げる / 左Shift ダッシュ',
  p2: '矢印 移動 / Enter 拾う・置く / 右Ctrl か . 作業 / / か , 投げる / 右Shift ダッシュ',
};

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this.onKey = null;
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Slash'].includes(e.code)) e.preventDefault();
      if (!e.repeat) { this.pressed.add(e.code); this.onKey?.(e); }
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
  }
  isDown(list) { return list.some((k) => this.down.has(k)); }
  wasPressed(list) { return list.some((k) => this.pressed.has(k)); }

  read(map) {
    let mx = 0, my = 0;
    if (this.isDown(map.left)) mx -= 1;
    if (this.isDown(map.right)) mx += 1;
    if (this.isDown(map.up)) my -= 1;
    if (this.isDown(map.down)) my += 1;
    return { mx, my, action: this.wasPressed(map.action), work: this.isDown(map.work), dash: this.wasPressed(map.dash), throw: this.wasPressed(map.throw) };
  }

  // mode 1: どちらのキーでも操作中のシェフを動かす（Tab で交代）
  frame(mode, active) {
    const a = this.read(P1), b = this.read(P2);
    let out;
    if (mode === 2) out = [a, b];
    else {
      const m = { mx: Math.max(-1, Math.min(1, a.mx + b.mx)), my: Math.max(-1, Math.min(1, a.my + b.my)), action: a.action || b.action, work: a.work || b.work, dash: a.dash || b.dash, throw: a.throw || b.throw };
      out = active === 0 ? [m, {}] : [{}, m];
    }
    this.pressed.clear();
    return out;
  }
}
