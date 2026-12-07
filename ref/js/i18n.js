// ====== i18n: 日本語/英語切り替え ======
let _currentLang = 'japanese';

const _dict = {
    // タイトル
    'title': { japanese: '🥗 Overcooked協調タスク 🥗', english: '🥗 Overcooked 🥗' },

    // タイマー・スコア
    timer: { japanese: '⏱️ 制限時間: {0}秒', english: '⏱️ Time: {0}s' },
    score: { japanese: '🏆 獲得スコア: {0}点', english: '🏆 Score: {0}pts' },

    // アドバイスヘッダー
    adviceHeader: { japanese: '💡 アドバイス:', english: '💡 Advice:' },

    // アイテム名
    'item.tomato': { japanese: 'トマト', english: 'Tomato' },
    'item.lettuce': { japanese: 'レタス', english: 'Lettuce' },
    'item.tomatoCut': { japanese: 'カットトマト', english: 'Chopped Tomato' },
    'item.lettuceCut': { japanese: 'カットレタス', english: 'Chopped Lettuce' },
    'item.plate': { japanese: '皿', english: 'Plate' },
    'item.salad': { japanese: 'サラダ', english: 'Salad' },
    'item.saladWith': { japanese: 'サラダ({0})', english: 'Salad({0})' },
    'item.none': { japanese: '空', english: 'Empty' },

    // 注文表示
    orderSalad: { japanese: '🥗 サラダ [{0}] ({1}秒)', english: '🥗 Salad [{0}] ({1}s)' },

    // 凡例ラベル
    'legend.tomato': { japanese: 'トマト', english: 'Tomato' },
    'legend.lettuce': { japanese: 'レタス', english: 'Lettuce' },
    'legend.plate': { japanese: '皿', english: 'Plate' },
    'legend.salad': { japanese: '完成サラダ', english: 'Salad' },
    'legend.cuttingBoard': { japanese: 'まな板', english: 'Board' },
    'legend.serving': { japanese: '提供口', english: 'Serve' },
    'legend.trash': { japanese: 'ゴミ箱', english: 'Trash' },

    // 操作方法
    'controls.title': { japanese: '操作方法', english: 'Controls' },
    'controls.move': { japanese: '・移動', english: '・Move' },
    'controls.action': { japanese: '・アクション', english: '・Action' },
    'controls.actionDesc': { japanese: '方向キー2度押し', english: 'Double-tap arrow key' },
    'controls.actionSub': { japanese: '取る/置く/切る/提供', english: 'Pick/Put/Cut/Serve' },

    // 凡例タイトル
    'legend.title': { japanese: '凡例', english: 'Legend' },

    // プレイヤー名
    'player.you': { japanese: 'あなた', english: 'You' },
    'player.agent': { japanese: 'エージェント', english: 'Agent' },

    // ゲームオーバー
    'gameOver.title': { japanese: '終了です！お疲れ様でした！', english: 'Game Over! Well done!' },
    'gameOver.questionnaire': { japanese: 'アンケートに回答してください。', english: 'Please answer the questionnaire.' },
    'gameOver.finalScore': { japanese: '最終スコア: {0}点', english: 'Final Score: {0}pts' },
    'gameOver.toQuestionnaire': { japanese: '📝 アンケートへ', english: '📝 Questionnaire' },
    'gameOver.nextTrial': { japanese: '次の試行へ', english: 'Next Trial' },
    'gameOver.warmupDone': { japanese: 'ウォームアップ完了！次の試行に進みます。', english: 'Warmup complete! Moving to the next trial.' },

    // 練習終了
    'practiceOver.title': { japanese: '練習終了！', english: 'Practice Over!' },
    'practiceOver.score': { japanese: 'スコア: {0}点', english: 'Score: {0}pts' },
    'practiceOver.failMsg': { japanese: '60点以上で合格です。もう一度練習しましょう。', english: 'Score 60+ to pass. Let\'s practice again.' },
    'practiceOver.retry': { japanese: '🔄 もう一度練習', english: '🔄 Retry Practice' },
    'practiceOver.toObserver': { japanese: '▶️ Observer付き練習へ', english: '▶️ Practice with Observer' },
    'practiceOver.toExperiment': { japanese: '▶️ 実験を始める', english: '▶️ Start Experiment' },

    // 条件表示
    'condition.highPerf': { japanese: '高性能', english: 'High' },
    'condition.midPerf': { japanese: '中性能', english: 'Mid' },
    'condition.lowPerf': { japanese: '低性能', english: 'Low' },
    'condition.highAcc': { japanese: '高正確', english: 'High Acc' },
    'condition.lowAcc': { japanese: '低正確', english: 'Low Acc' },
    'condition.none': { japanese: 'なし(BL)', english: 'None(BL)' },

    // Observer不在メッセージ
    'observer.absent': { japanese: 'この試行ではアドバイスAIはいません', english: 'No Advice AI in this trial' },

    // 試行表示
    trialProgress: { japanese: '試行 {0}/{1}', english: 'Trial {0}/{1}' },

    // 画面の見方チュートリアル
    'tutorial.step1': {
        japanese: '制限時間内にサラダを作って提供しましょう',
        english: 'Make and serve salads within the time limit'
    },
    'tutorial.step2': {
        japanese: '完成サラダを提供口に届けると20点獲得できます。\nたくさん届けて高スコアを目指しましょう',
        english: 'Deliver a completed salad to earn 20 points.\nDeliver as many as possible for a high score'
    },
    'tutorial.step3': {
        japanese: '青があなた、赤がCPUです。協力してサラダを作ります',
        english: 'Blue is you, red is CPU. Cooperate to make salads'
    },
    'tutorial.step4': {
        japanese: 'アドバイスAIからのアドバイスがここに表示されます',
        english: 'Advice from the Advice AI appears here'
    },
    'tutorial.step5': {
        japanese: '矢印キーで移動、方向キー2度押しでアクション',
        english: 'Arrow keys to move, double-tap to act'
    },

    // 地図チュートリアル
    'mapTutorial.step1': {
        japanese: '食材を取りましょう！\nトマト棚・レタス棚から食材を手に取れます',
        english: 'Get ingredients!\nPick up from the tomato & lettuce shelves'
    },
    'mapTutorial.step2': {
        japanese: '食材を切りましょう！\nまな板に食材を置いて、方向キー2度押しでカットできます',
        english: 'Chop ingredients!\nPlace on a cutting board and double-tap to cut'
    },
    'mapTutorial.step3': {
        japanese: '皿に盛り付けましょう！\n皿を取って、切った食材を乗せれば完成サラダに',
        english: 'Plate it up!\nPick up a plate and add chopped ingredients to complete a salad'
    },
    'mapTutorial.step4': {
        japanese: '提供口に届けましょう！\n完成サラダをここに届けると20点獲得！',
        english: 'Deliver!\nBring the completed salad here to earn 20 points!'
    },
    'mapTutorial.step5': {
        japanese: 'ゴミ箱に注意！\nいらないものを捨てられますが、捨てたら消えるので慎重に',
        english: 'Watch the trash!\nYou can discard items, but they\'re gone forever—be careful'
    },

    // 地図チュートリアルボタン
    'mapTutorial.toPractice': { japanese: '練習へ進む', english: 'Go to Practice' },
    'mapTutorial.next': { japanese: '次へ', english: 'Next' },

    // ゲーム開始ボタン
    'game.start': { japanese: '🎮 ゲーム開始', english: '🎮 Start Game' },
    'game.practiceStart': { japanese: '🎮 練習開始', english: '🎮 Start Practice' },
};

function t(key, ...args) {
    const entry = _dict[key];
    if (!entry) return key;
    let text = entry[_currentLang] || entry['japanese'] || key;
    for (let i = 0; i < args.length; i++) {
        text = text.replace(`{${i}}`, args[i]);
    }
    return text;
}

function setLanguage(lang) {
    _currentLang = lang;
}

function getLanguage() {
    return _currentLang;
}

function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        el.textContent = t(key);
    });
}
