// ====== シンプルなテストランナー ======
const assert = require('assert');

const tests = [];
let beforeEachFn = null;

function test(name, fn) {
    tests.push({ name, fn });
}

function beforeEach(fn) {
    beforeEachFn = fn;
}

function run(suiteName) {
    console.log(`\n  ${suiteName || 'Tests'}`);
    console.log('  ' + '-'.repeat(50));

    let passed = 0;
    let failed = 0;

    for (const t of tests) {
        try {
            if (beforeEachFn) beforeEachFn();
            t.fn();
            passed++;
            process.stdout.write(`    \x1b[32m✓\x1b[0m ${t.name}\n`);
        } catch (e) {
            failed++;
            process.stdout.write(`    \x1b[31m✗\x1b[0m ${t.name}\n`);
            console.log(`      \x1b[31m${e.message}\x1b[0m`);
        }
    }

    console.log(`\n    \x1b[32m${passed} passing\x1b[0m` +
        (failed > 0 ? `, \x1b[31m${failed} failing\x1b[0m` : ''));

    // テスト配列をクリア（同一プロセスでの再利用対応）
    tests.length = 0;
    beforeEachFn = null;

    if (failed > 0) {
        process.exitCode = 1;
    }

    return { passed, failed };
}

module.exports = { test, beforeEach, run, assert };
