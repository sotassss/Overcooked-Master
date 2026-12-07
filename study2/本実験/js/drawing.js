// ====== 描画 ======
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // マップ描画
    for (let y = 0; y < GRID_HEIGHT; y++) {
        for (let x = 0; x < GRID_WIDTH; x++) {
            drawTile(x, y, map[y][x]);
        }
    }

    // ステーションのアイテム描画
    for (const [key, item] of Object.entries(stationItems)) {
        if (item) {
            const [x, y] = key.split(',').map(Number);
            drawItem(x, y, item);
        }
    }

    // プレイヤー描画
    drawPlayer(human);
    if (!isPracticeMode) drawPlayer(agent);

    // 切る進捗バー（最前面に描画）
    for (const [key, progress] of Object.entries(cuttingProgress)) {
        if (progress > 0 && progress < 100) {
            const [x, y] = key.split(',').map(Number);
            const barMargin = TILE_SIZE * 0.1;
            const barH = TILE_SIZE * 0.15;
            const barY = y * TILE_SIZE - barH - 4;
            ctx.fillStyle = '#333';
            ctx.fillRect(x * TILE_SIZE + barMargin, barY, TILE_SIZE - barMargin * 2, barH);
            // AIが切っている場合は赤色、人間は緑色
            const isAgentCutting = (agentCuttingTarget === key);
            ctx.fillStyle = isAgentCutting ? '#e74c3c' : '#2ecc71';
            ctx.fillRect(x * TILE_SIZE + barMargin, barY, (TILE_SIZE - barMargin * 2) * progress / 100, barH);
        }
    }
}

function drawTile(x, y, type) {
    const px = x * TILE_SIZE;
    const py = y * TILE_SIZE;
    const cx = px + TILE_SIZE / 2;
    const cy = py + TILE_SIZE / 2;
    const iconSize = TILE_SIZE * 1.0;

    switch(type) {
        case TILE.FLOOR:
            ctx.fillStyle = '#f2e8d5';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = '#e5d9c3';
            ctx.lineWidth = 1;
            ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
            break;
        case TILE.WALL:
            ctx.fillStyle = '#C69E6E';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = '#b08c5e';
            ctx.lineWidth = 2;
            ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
            break;
        case TILE.TOMATO_CRATE:
            ctx.fillStyle = '#C69E6E';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = '#b08c5e';
            ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
            if (spawnEnabled || spawnCounts[`${x},${y}`] > 0) {
                drawImageCentered(IMG.freshTomato, cx, cy, iconSize);
            }
            break;
        case TILE.LETTUCE_CRATE:
            ctx.fillStyle = '#C69E6E';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = '#b08c5e';
            ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
            if (spawnEnabled || spawnCounts[`${x},${y}`] > 0) {
                drawImageCentered(IMG.freshLettuce, cx, cy, iconSize);
            }
            break;
        case TILE.CUTTING_BOARD:
            ctx.fillStyle = '#C69E6E';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = '#b08c5e';
            ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
            drawImageCentered(IMG.cutboard, cx, cy, iconSize);
            break;
        case TILE.PLATE_STACK:
            ctx.fillStyle = '#C69E6E';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = '#b08c5e';
            ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
            if (spawnEnabled || spawnCounts[`${x},${y}`] > 0) {
                drawImageCentered(IMG.plate, cx, cy, iconSize);
            }
            break;
        case TILE.SERVING:
            ctx.drawImage(IMG.goal, px, py, TILE_SIZE, TILE_SIZE);
            break;
        case TILE.TRASH:
            ctx.fillStyle = '#C69E6E';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            ctx.strokeStyle = '#b08c5e';
            ctx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
            drawImageCentered(IMG.garbage, cx, cy, TILE_SIZE * 0.8);
            break;
    }
}

// 画像を中心座標指定で描画するヘルパー
function drawImageCentered(img, cx, cy, size) {
    if (img.complete && img.naturalHeight !== 0) {
        ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
    }
}

// 包丁描画
function drawKnife(x, y) {
    const s = TILE_SIZE / 50; // スケール係数
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 4);

    ctx.fillStyle = '#b0bec5';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(20 * s, -3 * s);
    ctx.lineTo(22 * s, 0);
    ctx.lineTo(20 * s, 3 * s);
    ctx.lineTo(0, 5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#78909c';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(-12 * s, -2 * s, 14 * s, 8 * s);
    ctx.strokeStyle = '#6d4c41';
    ctx.strokeRect(-12 * s, -2 * s, 14 * s, 8 * s);

    ctx.restore();
}

// 星描画
function drawStar(x, y, outerR, points, innerRatio) {
    ctx.fillStyle = '#ffc107';
    ctx.strokeStyle = '#ff8f00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? outerR : outerR * innerRatio;
        const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
        const px = x + Math.cos(angle) * r;
        const py = y + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
}

function drawItem(x, y, item) {
    const px = x * TILE_SIZE + TILE_SIZE / 2;
    const py = y * TILE_SIZE + TILE_SIZE / 2;
    const size = TILE_SIZE * 0.95;

    switch(item) {
        case ITEM.TOMATO:
            drawImageCentered(IMG.freshTomato, px, py, size);
            break;
        case ITEM.LETTUCE:
            drawImageCentered(IMG.freshLettuce, px, py, size);
            break;
        case ITEM.TOMATO_CUT:
            drawImageCentered(IMG.choppedTomato, px, py, size);
            break;
        case ITEM.LETTUCE_CUT:
            drawImageCentered(IMG.choppedLettuce, px, py, size);
            break;
        case ITEM.PLATE:
            drawImageCentered(IMG.plate, px, py, size);
            break;
        case ITEM.SALAD:
            const key = `${x},${y}`;
            const contents = stationSaladContents[key] || [];
            drawSaladByContents(px, py, size, contents);
            break;
    }
}

function drawPlayer(player) {
    const px = player.x * TILE_SIZE + TILE_SIZE / 2;
    const py = player.y * TILE_SIZE + TILE_SIZE / 2;
    const isHuman = player === human;

    const img = isHuman ? IMG.humanPlayer : IMG.agentPlayer;
    const imgSize = TILE_SIZE * 1.0;

    if (img.complete && img.naturalHeight !== 0) {
        ctx.drawImage(img, px - imgSize / 2, py - imgSize / 2, imgSize, imgSize);
    } else {
        ctx.fillStyle = player.color;
        ctx.beginPath();
        ctx.arc(px, py, TILE_SIZE * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isHuman ? '#2471a3' : '#b35900';
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    // 持っているアイテム
    if (player.holding) {
        const heldSize = TILE_SIZE * 0.45;
        const offsetX = TILE_SIZE * 0.38;
        const offsetY = TILE_SIZE * 0.2;
        if (player.holding === ITEM.SALAD) {
            drawSaladByContents(px + offsetX, py + offsetY, heldSize, player.saladContents || []);
        } else {
            const heldImg = getItemImage(player.holding);
            if (heldImg) {
                drawImageCentered(heldImg, px + offsetX, py + offsetY, heldSize);
            }
        }
    }
}

// サラダを中身に応じて描画
function drawSaladByContents(cx, cy, size, contents) {
    const hasTomato = contents.includes(ITEM.TOMATO_CUT);
    const hasLettuce = contents.includes(ITEM.LETTUCE_CUT);

    // 常に皿を下に描画
    drawImageCentered(IMG.plate, cx, cy, size);
    // 材料を上に重ねて描画
    const ingredientSize = size * 0.65;
    if (hasTomato && hasLettuce) {
        drawImageCentered(IMG.salad, cx, cy - size * 0.02, ingredientSize);
    } else if (hasTomato) {
        drawImageCentered(IMG.choppedTomato, cx, cy - size * 0.02, ingredientSize);
    } else if (hasLettuce) {
        drawImageCentered(IMG.choppedLettuce, cx, cy - size * 0.02, ingredientSize);
    }
}

// アイテムに対応する画像を返す
function getItemImage(item) {
    switch(item) {
        case ITEM.TOMATO:      return IMG.freshTomato;
        case ITEM.LETTUCE:     return IMG.freshLettuce;
        case ITEM.TOMATO_CUT:  return IMG.choppedTomato;
        case ITEM.LETTUCE_CUT: return IMG.choppedLettuce;
        case ITEM.PLATE:       return IMG.plate;
        case ITEM.SALAD:       return IMG.salad;
        default:               return null;
    }
}
