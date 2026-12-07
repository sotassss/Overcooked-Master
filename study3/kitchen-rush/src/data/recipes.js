// レシピ定義。need は「食材:状態」の多重集合。順番は問わない。
// time: 注文の制限時間（秒）。難易度設定の倍率がかかる。
export const RECIPES = {
  tomato_salad:  { name: 'トマトサラダ',     need: ['tomato:cut'], points: 20, time: 60 },
  mixed_salad:   { name: 'ミックスサラダ',   need: ['tomato:cut', 'lettuce:cut'], points: 30, time: 70 },
  garden_salad:  { name: 'ガーデンサラダ',   need: ['tomato:cut', 'lettuce:cut', 'cucumber:cut'], points: 40, time: 80 },
  onion_soup:    { name: 'オニオンスープ',   need: ['onion:boiled', 'onion:boiled', 'onion:boiled'], points: 40, time: 90 },
  burger:        { name: 'バーガー',         need: ['bread:raw', 'meat:grilled'], points: 50, time: 80 },
  cheese_burger: { name: 'チーズバーガー',   need: ['bread:raw', 'meat:grilled', 'cheese:cut'], points: 60, time: 90 },
  deluxe_burger: { name: 'デラックスバーガー', need: ['bread:raw', 'meat:grilled', 'lettuce:cut', 'tomato:cut'], points: 70, time: 100 },
  fish_roll:     { name: '魚の巻き寿司',     need: ['rice:boiled', 'nori:raw', 'fish:cut'], points: 60, time: 100 },
  kappa_roll:    { name: 'キュウリ巻き',     need: ['rice:boiled', 'nori:raw', 'cucumber:cut'], points: 60, time: 100 },
  sashimi:       { name: '刺身',             need: ['fish:cut'], points: 20, time: 60 },
  grilled_fish:  { name: '焼き魚',           need: ['fish:grilled'], points: 30, time: 70 },
};

const key = (list) => [...list].sort().join('|');
const RECIPE_KEYS = Object.fromEntries(Object.entries(RECIPES).map(([id, r]) => [id, key(r.need)]));

// 皿の中身（[{id,state}]）が一致するレシピIDを返す
export function matchRecipe(contents) {
  const k = key(contents.map((c) => `${c.id}:${c.state}`));
  for (const [id, rk] of Object.entries(RECIPE_KEYS)) if (rk === k) return id;
  return null;
}

// 皿の中身がレシピの途中まで（部分集合）になっているか
export function isPartialOf(contents, recipeId) {
  const need = [...RECIPES[recipeId].need];
  for (const c of contents) {
    const i = need.indexOf(`${c.id}:${c.state}`);
    if (i < 0) return false;
    need.splice(i, 1);
  }
  return true;
}
