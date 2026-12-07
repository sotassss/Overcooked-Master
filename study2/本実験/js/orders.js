// ====== 注文管理 ======
function addOrder() {
    const order = {
        id: Date.now(),
        type: 'salad',
        timeLeft: 30,
        ingredients: ['tomato_cut', 'lettuce_cut']
    };
    orders.push(order);
    updateOrderUI();

    // 注文タイマー
    const interval = setInterval(() => {
        if (!gameRunning) {
            clearInterval(interval);
            return;
        }
        const o = orders.find(ord => ord.id === order.id);
        if (o) {
            o.timeLeft--;
            if (o.timeLeft <= 0) {
                orders = orders.filter(ord => ord.id !== order.id);
                clearInterval(interval);
            }
            updateOrderUI();
        } else {
            clearInterval(interval);
        }
    }, 1000);
}

function updateOrderUI() {
    const list = document.getElementById('orderList');
    list.innerHTML = orders.map(o => {
        // バグ修正: 注文に必要材料を表示
        const ingredientIcons = o.ingredients.map(i => {
            if (i === 'tomato_cut') return '🍅';
            if (i === 'lettuce_cut') return '🥬';
            return '';
        }).join('+');

        return `<div class="order ${o.timeLeft < 10 ? 'urgent' : ''}">
            ${t('orderSalad', ingredientIcons, o.timeLeft)}
        </div>`;
    }).join('');
}
