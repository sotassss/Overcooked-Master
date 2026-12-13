// 操作練習（1 人・60 秒）の最初の 1 皿だけ、次にやることを案内する。
// - 次に触る場所だけを明るくし、ほかを暗くする
// - 「どこに立って、どのキーを押すか」を画面の下に出す
// - 案内しているあいだは制限時間を止める（読む時間で合格点に届かなくならないように）
// - 1 皿を提供したら案内は終わり。やり直しの練習や CPU との練習では出さない
// 案内は手順を決め打ちにせず、毎フレームいまの状態（手に持っている物・まな板・カウンター）から次の一手を決める。
// 参加者が順番を変えたり物を置いたりしても、そこから案内を続けられる。

let coachDone = sessionStorage.getItem('practice_coach_done') === '1';
let coachFinishedAt = 0;  // 完成メッセージを出し始めた時刻

function coachActive() {
    return !coachDone && gameRunning && isPracticeMode && practicePhase === 1;
}

// game.js のタイマーが見る。案内中は時間を減らさない
function coachPausesTimer() {
    return coachActive();
}

const COACH_KEY_LABEL = { '0,-1': '↑', '0,1': '↓', '-1,0': '←', '1,0': '→' };

function coachTilesOf(type) {
    const out = [];
    for (let y = 0; y < GRID_HEIGHT; y++)
        for (let x = 0; x < GRID_WIDTH; x++)
            if (map[y][x] === type) out.push({ x, y });
    return out;
}

// 目標のタイルの隣の床（そこに立って目標の方向を押す）。人に一番近いものを選ぶ
function coachStandFor(t) {
    let best = null;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const sx = t.x + dx, sy = t.y + dy;
        if (sx < 0 || sy < 0 || sx >= GRID_WIDTH || sy >= GRID_HEIGHT) continue;
        if (map[sy][sx] !== TILE.FLOOR) continue;
        const d = Math.abs(sx - human.x) + Math.abs(sy - human.y);
        if (!best || d < best.d) best = { x: sx, y: sy, key: COACH_KEY_LABEL[`${-dx},${-dy}`], d };
    }
    return best;
}

// カウンター（壁）とまな板に置かれた物を探す
function coachFind(pred) {
    for (const [k, item] of Object.entries(stationItems)) {
        if (!item) continue;
        const [x, y] = k.split(',').map(Number);
        if (pred(item, k, map[y][x])) return { x, y, key: k, item };
    }
    return null;
}

// 置き場所に使う空いたカウンター。皿置き場の近くを優先する
function coachEmptyCounter() {
    const plate = coachTilesOf(TILE.PLATE_STACK)[0] || { x: human.x, y: human.y };
    let best = null;
    for (const t of coachTilesOf(TILE.WALL)) {
        if (stationItems[`${t.x},${t.y}`]) continue;
        if (!coachStandFor(t)) continue;
        const d = Math.abs(t.x - plate.x) + Math.abs(t.y - plate.y);
        if (!best || d < best.d) best = { x: t.x, y: t.y, d };
    }
    return best;
}

const COACH_NAME = {
    tomato: 'トマト', lettuce: 'レタス',
    tomato_cut: '切ったトマト', lettuce_cut: '切ったレタス',
};

// 次の一手: { target:{x,y}, act:'トマトを取りましょう' など, note }
function coachNextStep() {
    const h = human.holding;
    const board = coachTilesOf(TILE.CUTTING_BOARD)[0];
    const boardItem = board ? stationItems[`${board.x},${board.y}`] : null;
    const isCut = i => i === ITEM.TOMATO_CUT || i === ITEM.LETTUCE_CUT;
    const isRaw = i => i === ITEM.TOMATO || i === ITEM.LETTUCE;

    // いま作っているサラダ（手の中か、カウンターの上）
    const counterSalad = coachFind((item, k, tile) => tile === TILE.WALL && (item === ITEM.SALAD || item === ITEM.PLATE));
    let contents = [];
    if (h === ITEM.SALAD) contents = human.saladContents || [];
    else if (counterSalad && counterSalad.item === ITEM.SALAD) contents = stationSaladContents[counterSalad.key] || [];
    const missing = [ITEM.TOMATO_CUT, ITEM.LETTUCE_CUT].filter(i => !contents.includes(i));
    const missingCutOnStation = coachFind(item => missing.includes(item));

    // 1. 完成したサラダを持っている → 提供口へ
    if (h === ITEM.SALAD && missing.length === 0) {
        return { target: coachTilesOf(TILE.SERVING)[0], act: '★（提供口）にサラダを届けましょう' };
    }
    // 2. 皿・作りかけのサラダを持っている
    if (h === ITEM.SALAD || h === ITEM.PLATE) {
        if (missingCutOnStation) {
            return { target: missingCutOnStation, act: `${COACH_NAME[missingCutOnStation.item]}を皿に盛りましょう` };
        }
        return { target: coachEmptyCounter(), act: '皿をこの台にいったん置きましょう', note: `${COACH_NAME[missing[0].replace('_cut', '')]}を取りに行くために、皿を置いておきます。` };
    }
    // 3. 切った材料を持っている
    if (isCut(h)) {
        if (!missing.includes(h)) {
            return { target: coachTilesOf(TILE.TRASH)[0], act: 'ゴミ箱に捨てましょう', note: 'その材料はもうサラダに入っています。' };
        }
        if (counterSalad) {
            return { target: counterSalad, act: `${COACH_NAME[h]}を、置いておいた皿に盛りましょう` };
        }
        return { target: coachTilesOf(TILE.PLATE_STACK)[0], act: `${COACH_NAME[h]}を皿にのせましょう` };
    }
    // 4. 切る前の材料を持っている
    if (isRaw(h)) {
        if (board && !boardItem) {
            return { target: board, act: `${COACH_NAME[h]}をまな板に置きましょう` };
        }
        return { target: coachEmptyCounter(), act: `${COACH_NAME[h]}をこの台にいったん置きましょう`, note: 'まな板があいていないので、先にまな板の上の物を片づけます。' };
    }
    // 5. 手が空いている
    if (board && isRaw(boardItem)) {
        return { target: board, act: `${COACH_NAME[boardItem]}を切りましょう`, note: 'ゲージがいっぱいになるまで、同じキーを何回も押します。' };
    }
    if (board && isCut(boardItem)) {
        return { target: board, act: `${COACH_NAME[boardItem]}を取りましょう` };
    }
    if (counterSalad && counterSalad.item === ITEM.SALAD && missing.length === 0) {
        return { target: counterSalad, act: '完成したサラダを取りましょう' };
    }
    const looseCut = coachFind((item, k, tile) => tile === TILE.WALL && missing.includes(item));
    if (looseCut && !counterSalad) {
        return { target: looseCut, act: `${COACH_NAME[looseCut.item]}を取りましょう` };
    }
    const looseRaw = coachFind((item, k, tile) => tile === TILE.WALL && isRaw(item) && missing.includes(item + '_cut'));
    if (looseRaw) {
        return { target: looseRaw, act: `${COACH_NAME[looseRaw.item]}を取りましょう` };
    }
    // 足りない材料を箱から取る（トマトから）
    const need = missing[0] === ITEM.LETTUCE_CUT ? 'lettuce' : 'tomato';
    const crate = coachTilesOf(need === 'tomato' ? TILE.TOMATO_CRATE : TILE.LETTUCE_CRATE)[0];
    return { target: crate, act: `${COACH_NAME[need]}を取りましょう` };
}

function coachSetMessage(html) {
    let el = document.getElementById('coachBox');
    if (!el) {
        el = document.createElement('div');
        el.id = 'coachBox';
        el.className = 'coach-box';
        (document.querySelector('.game-container') || document.body).appendChild(el);
    }
    if (html === null) { el.style.display = 'none'; return; }
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    el.style.display = 'block';
}

function coachDrawOverlay(target, stand) {
    const S = TILE_SIZE;
    ctx.save();
    // 目標と立つ場所以外を暗くする
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.rect(target.x * S, target.y * S, S, S);
    if (stand) ctx.rect(stand.x * S, stand.y * S, S, S);
    ctx.fill('evenodd');
    // 人は暗くしない
    drawPlayer(human);
    // 切るゲージは人の上に重なるので、いちばん上に描き直す（暗くもしない）
    coachDrawGauges();
    // 目標を黄色の枠で点滅させる
    const pulse = 0.55 + 0.45 * Math.abs(Math.sin(performance.now() / 350));
    ctx.strokeStyle = `rgba(241, 196, 15, ${pulse})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(target.x * S + 3, target.y * S + 3, S - 6, S - 6);
    // 立つ場所は点線、押すキーを出す
    if (stand) {
        const here = human.x === stand.x && human.y === stand.y;
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 3;
        ctx.strokeRect(stand.x * S + 4, stand.y * S + 4, S - 8, S - 8);
        ctx.setLineDash([]);
        if (!here) {
            ctx.fillStyle = 'rgba(120, 90, 0, 0.9)';
            ctx.font = `bold ${Math.round(S * 0.2)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('ここに', stand.x * S + S / 2, stand.y * S + S * 0.36);
            ctx.fillText('立つ', stand.x * S + S / 2, stand.y * S + S * 0.64);
        }
    }
    ctx.restore();
}

function coachDrawGauges() {
    const S = TILE_SIZE;
    for (const [key, progress] of Object.entries(cuttingProgress)) {
        if (!(progress > 0 && progress < 100)) continue;
        const [x, y] = key.split(',').map(Number);
        // ふだんはマスの上に細く出るが、人と重なって見えにくいので、案内中はまな板のマスの下側に太く出す
        const margin = S * 0.08, barH = S * 0.22, barY = y * S + S - barH - S * 0.06;
        ctx.fillStyle = '#333';
        ctx.fillRect(x * S + margin, barY, S - margin * 2, barH);
        ctx.fillStyle = '#2ecc71';
        ctx.fillRect(x * S + margin, barY, (S - margin * 2) * progress / 100, barH);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.strokeRect(x * S + margin, barY, S - margin * 2, barH);
    }
}

function coachUpdate() {
    // 1 皿できたら終わり。2.5 秒だけ「できました」を出す
    if (!coachDone && isPracticeMode && practicePhase === 1 && gameRunning && score > 0) {
        coachDone = true;
        coachFinishedAt = performance.now();
        sessionStorage.setItem('practice_coach_done', '1');
    }
    if (coachFinishedAt) {
        if (performance.now() - coachFinishedAt < 2500 && gameRunning) {
            coachSetMessage('<b>🎉 できました！ +20点</b><br>ここから制限時間が進みます。この調子で、自分でサラダを作って届けましょう。');
        } else {
            coachFinishedAt = 0;
            coachSetMessage(null);
        }
        return;
    }
    if (!coachActive()) { coachSetMessage(null); return; }

    const step = coachNextStep();
    if (!step || !step.target) { coachSetMessage(null); return; }
    const stand = coachStandFor(step.target);
    coachDrawOverlay(step.target, stand);

    const here = stand && human.x === stand.x && human.y === stand.y;
    const key = stand ? `<span class="coach-key">${stand.key}</span>` : '';
    const doIt = here
        ? `${key} を押して、${step.act}`
        : `点線の場所まで動いて、${key} を押して、${step.act}`;
    const note = step.note ? `<div class="coach-note">${step.note}</div>` : '';
    coachSetMessage(
        `<div class="coach-head">最初の1皿を一緒に作りましょう（このあいだ時間は止まっています）</div>` +
        `<div class="coach-do">${doIt}</div>${note}`
    );
}

// 毎フレームの描画のあとに案内を重ねる
(function () {
    const baseDraw = draw;
    draw = function () {
        baseDraw();
        if (ctx && map && map.length) coachUpdate();
    };
})();
