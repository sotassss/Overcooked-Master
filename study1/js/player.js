// ====== 入力処理 ======
function handleKeyDown(e) {
    if (!gameRunning) return;
    if (e.repeat) return; // 長押しリピートを無視

    const key = e.key;
    let dx = 0;
    let dy = 0;

    switch(key) {
        case 'ArrowUp':
            dy = -1;
            break;
        case 'ArrowDown':
            dy = 1;
            break;
        case 'ArrowLeft':
            dx = -1;
            break;
        case 'ArrowRight':
            dx = 1;
            break;
        default:
            return;
    }

    e.preventDefault();

    const newX = human.x + dx;
    const newY = human.y + dy;

    // 移動できる場合は移動
    if (canMove(newX, newY) && (isPracticeMode || !(newX === agent.x && newY === agent.y))) {
        human.x = newX;
        human.y = newY;
    } else {
        // 移動できない場合、その方向にアクション
        performActionInDirection(human, dx, dy);
    }
}

function canMove(x, y) {
    if (x < 0 || x >= GRID_WIDTH || y < 0 || y >= GRID_HEIGHT) return false;
    return map[y][x] === TILE.FLOOR;
}

// ====== アクション ======
// 指定した方向にアクション
function performActionInDirection(player, dx, dy) {
    const tx = player.x + dx;
    const ty = player.y + dy;

    if (tx < 0 || tx >= GRID_WIDTH || ty < 0 || ty >= GRID_HEIGHT) return;

    const success = doActionOnTile(player, tx, ty);
    if (success && player === human) {
        onPlayerAction();
    }
}

// タイルに対するアクション実行
function doActionOnTile(player, tx, ty) {
    const tile = map[ty][tx];
    const key = `${tx},${ty}`;

    // 材料を取る
    if (tile === TILE.TOMATO_CRATE && !player.holding) {
        if (!spawnEnabled && !(spawnCounts[key] > 0)) return false;
        if (!spawnEnabled) spawnCounts[key]--;
        player.holding = ITEM.TOMATO;
        return true;
    }
    if (tile === TILE.LETTUCE_CRATE && !player.holding) {
        if (!spawnEnabled && !(spawnCounts[key] > 0)) return false;
        if (!spawnEnabled) spawnCounts[key]--;
        player.holding = ITEM.LETTUCE;
        return true;
    }

    // 皿置き場
    if (tile === TILE.PLATE_STACK) {
        // 手が空いていれば皿を取る
        if (!player.holding) {
            if (!spawnEnabled && !(spawnCounts[key] > 0)) return false;
            if (!spawnEnabled) spawnCounts[key]--;
            player.holding = ITEM.PLATE;
            return true;
        }
        // 切った食材を持っていれば皿にのせてサラダにする
        if (player.holding === ITEM.TOMATO_CUT || player.holding === ITEM.LETTUCE_CUT) {
            const cutItem = player.holding;
            player.holding = ITEM.SALAD;
            player.saladContents = [cutItem];
            return true;
        }
        // サラダを持っていれば、まだ入っていない材料を追加
        if (player.holding === ITEM.SALAD && player.saladContents) {
            // 皿置き場では材料追加はできない（材料がないため）
            return false;
        }
    }

    // まな板
    if (tile === TILE.CUTTING_BOARD) {
        const stationItem = stationItems[key];

        // アイテムを置く
        if (player.holding && !stationItem) {
            if (player.holding === ITEM.TOMATO || player.holding === ITEM.LETTUCE) {
                stationItems[key] = player.holding;
                player.holding = ITEM.NONE;
                cuttingProgress[key] = 0;
                return true;
            }
            if (player.holding === ITEM.TOMATO_CUT || player.holding === ITEM.LETTUCE_CUT) {
                stationItems[key] = player.holding;
                player.holding = ITEM.NONE;
                return true;
            }
        }

        // 切る
        if (!player.holding && stationItem) {
            if (stationItem === ITEM.TOMATO || stationItem === ITEM.LETTUCE) {
                cuttingProgress[key] += 10;
                if (cuttingProgress[key] >= 100) {
                    stationItems[key] = stationItem === ITEM.TOMATO ? ITEM.TOMATO_CUT : ITEM.LETTUCE_CUT;
                    cuttingProgress[key] = 100;
                }
                return true;
            }
        }

        // 切った材料を取る
        if (!player.holding && (stationItem === ITEM.TOMATO_CUT || stationItem === ITEM.LETTUCE_CUT)) {
            player.holding = stationItem;
            stationItems[key] = ITEM.NONE;
            cuttingProgress[key] = 0;
            return true;
        }

        // 皿に盛り付け
        if (player.holding === ITEM.PLATE || player.holding === ITEM.SALAD) {
            if (stationItem === ITEM.TOMATO_CUT || stationItem === ITEM.LETTUCE_CUT) {
                if (player.holding === ITEM.SALAD && player.saladContents && player.saladContents.includes(stationItem)) {
                    return false;
                }
                if (player.holding === ITEM.PLATE) {
                    player.holding = ITEM.SALAD;
                    player.saladContents = [stationItem];
                } else {
                    if (!player.saladContents) player.saladContents = [];
                    player.saladContents.push(stationItem);
                }
                stationItems[key] = ITEM.NONE;
                cuttingProgress[key] = 0;
                return true;
            }
        }
    }

    // カウンター（壁）
    if (tile === TILE.WALL) {
        const stationItem = stationItems[key];

        // 盛り付け: 手に皿/サラダ + カウンターに切った材料
        if ((player.holding === ITEM.PLATE || player.holding === ITEM.SALAD) &&
            (stationItem === ITEM.TOMATO_CUT || stationItem === ITEM.LETTUCE_CUT)) {
            if (player.holding === ITEM.SALAD && player.saladContents && player.saladContents.includes(stationItem)) {
                return false;
            }
            if (player.holding === ITEM.PLATE) {
                player.holding = ITEM.SALAD;
                player.saladContents = [stationItem];
            } else {
                if (!player.saladContents) player.saladContents = [];
                player.saladContents.push(stationItem);
            }
            stationItems[key] = ITEM.NONE;
            return true;
        }

        // 盛り付け: 手に切った材料 + カウンターに皿/サラダ
        if ((player.holding === ITEM.TOMATO_CUT || player.holding === ITEM.LETTUCE_CUT) &&
            (stationItem === ITEM.PLATE || stationItem === ITEM.SALAD)) {
            const contents = stationSaladContents[key] || [];
            if (stationItem === ITEM.SALAD && contents.includes(player.holding)) {
                return false;
            }
            if (stationItem === ITEM.PLATE) {
                stationItems[key] = ITEM.SALAD;
                stationSaladContents[key] = [player.holding];
            } else {
                contents.push(player.holding);
                stationSaladContents[key] = contents;
            }
            player.holding = ITEM.NONE;
            return true;
        }

        // アイテムを置く
        if (player.holding && !stationItem) {
            stationItems[key] = player.holding;
            if (player.holding === ITEM.SALAD) {
                stationSaladContents[key] = player.saladContents;
            }
            player.holding = ITEM.NONE;
            player.saladContents = null;
            return true;
        }

        // アイテムを取る
        if (!player.holding && stationItem) {
            player.holding = stationItem;
            if (stationItem === ITEM.SALAD) {
                player.saladContents = stationSaladContents[key];
                stationSaladContents[key] = null;
            }
            stationItems[key] = ITEM.NONE;
            return true;
        }
    }

    // 提供
    if (tile === TILE.SERVING) {
        if (player.holding === ITEM.SALAD && player.saladContents) {
            const hasTomato = player.saladContents.includes(ITEM.TOMATO_CUT);
            const hasLettuce = player.saladContents.includes(ITEM.LETTUCE_CUT);

            if (hasTomato && hasLettuce) {
                score += 20;
                player.holding = ITEM.NONE;
                player.saladContents = null;
                return true;
            }
        }
    }

    // ゴミ箱
    if (tile === TILE.TRASH && player.holding) {
        player.holding = ITEM.NONE;
        player.saladContents = null;
        return true;
    }

    return false;
}

// エージェント用：全方向をチェックしてアクション
function performAction(player) {
    const directions = [{x: 0, y: -1}, {x: 0, y: 1}, {x: -1, y: 0}, {x: 1, y: 0}];

    for (const dir of directions) {
        const tx = player.x + dir.x;
        const ty = player.y + dir.y;

        if (tx < 0 || tx >= GRID_WIDTH || ty < 0 || ty >= GRID_HEIGHT) continue;

        if (doActionOnTile(player, tx, ty)) {
            return;
        }
    }
}
