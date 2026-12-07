// 食材の定義。コードを変えずに追加できるよう、処理のルールもここに書く。
// state: raw → cut → grilled / boiled → burnt
//   cut:   まな板で切れるか（raw のときだけ）
//   grill: フライパンで焼ける状態（例: 'cut' のときに焼ける）
//   boil:  鍋で煮られる状態（例: 'cut' や 'raw'）
//   plate: 皿に載せられる状態の一覧
//   throwable: 投げられる状態の一覧
export const INGREDIENTS = {
  tomato:   { name: 'トマト',   crate: 't', cut: true, plate: ['cut'],              throwable: ['raw', 'cut'] },
  lettuce:  { name: 'レタス',   crate: 'l', cut: true, plate: ['cut'],              throwable: ['raw', 'cut'] },
  cucumber: { name: 'キュウリ', crate: 'c', cut: true, plate: ['cut'],              throwable: ['raw', 'cut'] },
  onion:    { name: 'タマネギ', crate: 'o', cut: true, boil: 'cut',  plate: ['boiled'], throwable: ['raw', 'cut'] },
  meat:     { name: '肉',       crate: 'm', cut: true, grill: 'cut', plate: ['grilled'], throwable: ['raw', 'cut'] },
  fish:     { name: '魚',       crate: 'f', cut: true, grill: 'cut', plate: ['cut', 'grilled'], throwable: ['raw', 'cut'] },
  bread:    { name: 'パン',     crate: 'b', cut: false, plate: ['raw'],             throwable: ['raw'] },
  rice:     { name: '米',       crate: 'r', cut: false, boil: 'raw', plate: ['boiled'], throwable: ['raw'] },
  nori:     { name: '海苔',     crate: 'n', cut: false, plate: ['raw'],             throwable: ['raw'] },
  cheese:   { name: 'チーズ',   crate: 'h', cut: true, plate: ['cut'],              throwable: ['raw', 'cut'] },
};

export const CRATE_TO_INGREDIENT = Object.fromEntries(
  Object.entries(INGREDIENTS).map(([id, d]) => [d.crate, id])
);

// 調理時間（秒）。難易度設定の「調理時間」倍率がかかる。
export const COOK = {
  cut: 2.5,      // 作業キーを押している間だけ進む
  grill: 9.0,    // 放置で進む
  boil: 13.0,    // 放置で進む（鍋）
  burn: 8.0,     // 完成から焦げるまで
  fire: 5.0,     // 焦げてから火事になるまで
  wash: 3.5,     // 皿洗い
  potCapacity: 3,
};
