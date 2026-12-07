#!/usr/bin/env node
// ====== テスト一括実行 (JS + Python) ======
const { execSync } = require('child_process');
const path = require('path');

let totalPassed = 0;
let totalFailed = 0;

// ====== JS テスト ======
const jsTestFiles = [
    'map.test.js',
    'game-mechanics.test.js',
    'agent-action.test.js',
];

console.log('====== JS Tests ======');

for (const file of jsTestFiles) {
    const filePath = path.join(__dirname, file);
    try {
        execSync(`node "${filePath}"`, { stdio: 'inherit' });
        totalPassed++;
    } catch (e) {
        totalFailed++;
    }
}

// ====== Python テスト ======
const pyTestFiles = [
    'test_models.py',
    'test_planner.py',
    'test_executor.py',
];

console.log('\n====== Python Tests ======');

const pyPaths = pyTestFiles.map(f => path.join(__dirname, f)).join(' ');
try {
    execSync(`pytest ${pyPaths} -v`, { stdio: 'inherit' });
    totalPassed++;
} catch (e) {
    totalFailed++;
}

// ====== 結果 ======
console.log('\n======================================');
console.log(`テストスイート: ${totalPassed} 成功, ${totalFailed} 失敗`);

if (totalFailed > 0) {
    process.exit(1);
}
