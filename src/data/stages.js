// ステージ定義。
// map 記号: ' ' 床 / ',' 渡り板（床）/ '_' 氷 / '.' 奈落・水 / '#' 壁 / '-' '=' カウンター / 'e' 消火器つきカウンター
//   t トマト l レタス c キュウリ o タマネギ m 肉 f 魚 b パン r 米 n 海苔 h チーズ（食材箱）
//   '/' まな板 / 's' 鍋コンロ / 'g' フライパンコンロ / 'k' シンク / 'p' 皿 / 'd' 汚れた皿の返却口
//   '*' 配膳口 / 'x' ゴミ箱 / '>' '<' '^' 'v' コンベア / '1'〜'9' ワープ（同じ数字どうし）
//   'L' レバー（引くとレバーつきの橋がすべて入れ替わる）
//   '@' 1P の開始位置 / '&' 2P の開始位置
// platforms: マップの矩形 rect=[x,y,w,h] を切り出して動く床にする。
//   path=[[dx,dy,停止秒],...] を speed（マス/秒）で巡回。under は元の場所に残すタイル。
// gimmicks: bridge（橋が周期的に沈む。lever:true ならレバーで入れ替わる、startDown で最初から沈む）/ rotator（2x2 カウンターが回る）/ tilt（床が傾く）/ blackout（停電）
//   traffic（車線 x 列を dir 方向に車が period 秒ごとに通る。':' は道路の床）
// script: 途中で厨房の形が変わる。[{ at 秒, warn 予告秒, msg 予告, after 変化後のお知らせ,
//   set: [[x,y,w,h,記号],...] 矩形をその記号に置き換える, recipes: 追加する注文 }]
// recipes: 注文に出るレシピと重み。stars を省くと自動で決める。
import { RECIPES } from './recipes.js';

const S = [];
const add = (s) => S.push(s);

// ---------------------------------------------------------------- World 1 基本
add({
  id: '1-1', world: 1, name: 'まかない厨房', theme: 'kitchen',
  note: 'ギミックなし。サラダだけ。',
  time: 150, orderInterval: 20, recipes: { tomato_salad: 1, mixed_salad: 2 },
  map: `
---t--l--*--/---
-              /
-  @           -
p     ----     -
-     ----     x
-           &  -
-              -
---/--p----t-l--`,
});

add({
  id: '1-2', world: 1, name: '仕切りのある厨房', theme: 'kitchen',
  note: '左右に分かれた厨房。真ん中のカウンターで受け渡す。',
  time: 150, orderInterval: 18, recipes: { mixed_salad: 2, garden_salad: 1 },
  map: `
--t--l-#--p---*-
/      -       -
-  @   -       -
/      -    &  x
-      -       -
c      -       -
--t--l-#----p---`,
});

add({
  id: '1-3', world: 1, name: '火の番', theme: 'kitchen',
  note: '焼く・煮る。焦がすと火事。消火器（赤）で消す。',
  time: 180, orderInterval: 20, recipes: { burger: 2, cheese_burger: 1, onion_soup: 1 },
  map: `
--g--g-*--s--s--
-              -
m  @           o
-    --/--/    -
b    -e--x-    -
-          &   -
p              h
---l--/--t--x---`,
});

// ---------------------------------------------------------------- World 2 動く会場
add({
  id: '2-1', world: 2, name: '離れる屋台', theme: 'water',
  note: '【分離】8秒ごとに左右の屋台が離れる。離れている間は投げて渡す。',
  time: 180, orderInterval: 16, recipes: { mixed_salad: 2, garden_salad: 2 },
  map: `
..-t--l--p--*-..
../    --    -..
..- @      & -..
../    --    x..
..-          -..
..x    --    -..
..-c--/-------..`,
  platforms: [
    { rect: [2, 0, 6, 7], path: [[0, 0, 8], [-2, 0, 6]], speed: 1.5 },
    { rect: [8, 0, 6, 7], path: [[0, 0, 8], [2, 0, 6]], speed: 1.5 },
  ],
});

add({
  id: '2-2', world: 2, name: 'スライドする作業台', theme: 'sky',
  note: '【移動する台】真ん中の作業台が左右にスライドし、厨房の区切りが変わる。押し出されるので注意。',
  time: 180, orderInterval: 18, recipes: { burger: 2, cheese_burger: 1, mixed_salad: 1 },
  map: `
-t--l--*---g--g-
/              -
-  @   -       m
/      =       -
x      -       b
-      =     & -
p      -       -
-              -
-h--p--/---x--e-`,
  platforms: [
    { rect: [7, 2, 1, 5], under: ' ', path: [[0, 0, 6], [-4, 0, 4], [0, 0, 6], [5, 0, 4]], speed: 2, style: 'counter' },
  ],
});

add({
  id: '2-3', world: 2, name: '渡し舟', theme: 'water',
  note: '【移動足場】食材の島と調理の島を、いかだが往復する。',
  time: 180, orderInterval: 18, recipes: { mixed_salad: 2, garden_salad: 1, onion_soup: 2 },
  map: `
-t-l-......--*--
/    ......    s
- @   =....  & s
/      ....    -
-      ....    p
c    ......    -
x    ......    x
-/-o-......-----`,
  platforms: [
    { rect: [5, 2, 2, 3], path: [[0, 0, 3], [4, 0, 3]], speed: 1.2, style: 'raft' },
  ],
});

add({
  id: '2-4', world: 2, name: '沈む飛び石', theme: 'water',
  note: '【沈む橋】3つの島をつなぐ橋が順番に沈む。沈む3秒前から橋が赤く点滅して秒読みが出る。沈んだ橋は「↑秒数」のあとに戻る。',
  time: 180, orderInterval: 18, recipes: { burger: 2, cheese_burger: 1, onion_soup: 1 },
  map: `
-tl-..-//-..-*p-
-   ..-  -..-  -
m @ ..g  g..  &-
b              -
-   ..s  s..   x
-   ..-  -..   -
h              -
-o--..----..---p`,
  gimmicks: [
    { type: 'bridge', tiles: [[4, 3], [5, 3]], period: 10, duration: 4, offset: 0 },
    { type: 'bridge', tiles: [[4, 6], [5, 6]], period: 10, duration: 4, offset: 5 },
    { type: 'bridge', tiles: [[10, 3], [11, 3]], period: 10, duration: 4, offset: 2.5 },
    { type: 'bridge', tiles: [[10, 6], [11, 6]], period: 10, duration: 4, offset: 7.5 },
  ],
});

// ---------------------------------------------------------------- World 3 流れる会場
add({
  id: '3-1', world: 3, name: 'ベルトの向こう', theme: 'factory',
  note: '【コンベア】左の部屋で切って、ベルトで右の部屋へ送る。右からは下のベルトで送り返せる。',
  time: 180, orderInterval: 16, recipes: { tomato_salad: 1, mixed_salad: 2, garden_salad: 2 },
  map: `
-t-l-c-#--p--*--
/      #       -
-  @   #    &  -
/    >>>>>>>>>--
-      #       -
x      #       x
-   -<<<<<<<<< -
/      #       p
--l-t--#--*--p--`,
});

add({
  id: '3-2', world: 3, name: '跳ね橋の厨房', theme: 'water',
  note: '【レバー】川をまたぐ橋は2本。黄色いレバーを引くと、上の橋と下の橋が入れ替わる。レバーは両岸に1本ずつ。橋の上にいる人がいると落ちるので声をかけて。',
  time: 180, orderInterval: 16, recipes: { burger: 2, deluxe_burger: 1, grilled_fish: 1, sashimi: 1 },
  map: `
-m-b-/-..L*--p--
-      ..      g
h  @           g
-      ..      -
/      ..   &  x
-      ..      -
f              g
-      ..      -
-/-t-lL..-x--p--`,
  gimmicks: [
    { type: 'bridge', tiles: [[7, 2], [8, 2]], lever: true },
    { type: 'bridge', tiles: [[7, 6], [8, 6]], lever: true, startDown: true },
  ],
});

add({
  id: '3-3', world: 3, name: '回る受け渡し台', theme: 'factory',
  note: '【回転台】壁の真ん中の2x2の台が6秒ごとに回る。置いた物が反対側へ届く。',
  time: 180, orderInterval: 18, recipes: { garden_salad: 1, onion_soup: 1, burger: 2 },
  map: `
-t-l-c-##-p-*-x-
/      ##      -
-  @   ##   &  -
/      --      g
-      --      g
x      ##      -
-      ##      -
-o--s--##--b-m--`,
  gimmicks: [{ type: 'rotator', at: [7, 3], period: 6 }],
});

add({
  id: '3-4', world: 3, name: 'ワープ厨房', theme: 'space',
  note: '【ワープ】左右の部屋は行き来できない。同じ番号のワープ床でつながる。',
  time: 180, orderInterval: 18, recipes: { garden_salad: 1, onion_soup: 1, burger: 2 },
  map: `
-t--l--#--p--*--
/      #       -
-  @  1#2   &  -
/      #       g
-      #       g
c      #       -
-     2#1      x
-      #       b
-o--s--#--m--p--`,
});

// ---------------------------------------------------------------- World 4 揺れる会場
add({
  id: '4-1', world: 4, name: '氷上の屋台', theme: 'ice',
  note: '【すべる床】氷の上は急に止まれない。穴に落ちると5秒後に復帰。',
  time: 180, orderInterval: 18, recipes: { sashimi: 1, grilled_fish: 1, burger: 1, mixed_salad: 1 },
  map: `
-t-l-/-*-/-p-c--
-______________-
x_@___.._____&_-
-____..____..__-
/______--______f
-__..______..__-
-______________g
--g-m-b-*-p-x-h-`,
});

add({
  id: '4-2', world: 4, name: '揺れる船', theme: 'water',
  note: '【傾く床】数秒ごとに船が左右に傾き、人も落ちた物も流される。手すりのない所から落ちる。汚れた皿あり。',
  time: 210, orderInterval: 18, dirtyPlates: true, plates: 3,
  recipes: { mixed_salad: 2, cheese_burger: 1, onion_soup: 1 },
  map: `
................
.-t--l-/-*-dk--.
.x            m.
./  @   --    p.
.   &    --    .
.b            /.
.-g--g--o-s--h-.
................`,
  gimmicks: [{ type: 'tilt', period: 9, duration: 3, force: 1.8, dirs: [[1, 0], [-1, 0]] }],
});

add({
  id: '4-3', world: 4, name: '並走トラック', theme: 'road',
  note: '【2台の移動足場】左のトラックは上下に、右のトラックは時々離れる。扉の位置が合ったときだけ渡れる。',
  time: 210, orderInterval: 18, recipes: { mixed_salad: 2, onion_soup: 2 },
  map: `
................
................
..-t-l-##-*-p-..
../    ##    s..
..-  @     & s..
../    --    -..
..-          -..
..x    ##    x..
..-c-o-##-p---..
................
................`,
  platforms: [
    { rect: [2, 2, 6, 7], path: [[0, 0, 4], [0, -2, 4], [0, 0, 4], [0, 2, 4]], speed: 1.2, style: 'truck' },
    { rect: [8, 2, 6, 7], path: [[0, 0, 5], [1, 0, 3]], speed: 1, style: 'truck' },
  ],
});

add({
  id: '4-4', world: 4, name: '巡回する配膳口', theme: 'sky',
  note: '【移動する設備】配膳口つきの台が厨房の中をぐるぐる回る。',
  time: 210, orderInterval: 16, recipes: { cheese_burger: 1, deluxe_burger: 1, onion_soup: 1, garden_salad: 1 },
  map: `
-t-l-c-/-/-p-p--
-              -
x  *           -
-  =         & g
/@             g
-              -
-              -
-              -
--m-b-h-x--o-s--`,
  platforms: [
    { rect: [3, 2, 1, 2], under: ' ', path: [[0, 0, 2], [8, 0, 2], [8, 4, 2], [0, 4, 2]], speed: 1.5, style: 'counter' },
  ],
});

add({
  id: '4-5', world: 4, name: '交差点の屋台', theme: 'road',
  note: '【車】道路の両側に屋台。2車線を車が通り、はねられると持ち物を落として1秒ほど動けない。信号が点滅したら車が来る。',
  time: 210, orderInterval: 17, recipes: { garden_salad: 1, onion_soup: 1, cheese_burger: 2, burger: 1 },
  map: `
-t-l-/-::-*--p--
/      ::      g
-  @   ::   &  g
x      ::      -
-      ::      m
c      ::      b
-      ::      x
/      ::      h
-o-s-e-::-/--p--`,
  gimmicks: [
    { type: 'traffic', x: 7, dir: 1, period: 7, offset: 3, speed: 6, colors: ['#4cc9f0', '#f72585', '#ffbe0b'] },
    { type: 'traffic', x: 8, dir: -1, period: 9, offset: 6.5, speed: 5, colors: ['#80ed99', '#ff7b00', '#9b5de5'] },
  ],
});

add({
  id: '4-6', world: 4, name: '流氷の渡り', theme: 'glacier',
  note: '【流氷】左岸で切って、右岸で焼く・炊く・配膳する。川の流氷は3列がそれぞれ上下に漂い、高さがそろったときだけ渡れる。流氷の上はすべる。',
  time: 210, orderInterval: 18, recipes: { sashimi: 1, grilled_fish: 2, fish_roll: 1, kappa_roll: 1 },
  map: `
-f-/-......-*-p-
c    __..__    g
- @  __..__  & g
/    ..__..    -
-  __..__..__  s
x  __......__  s
-    __..__    -
n    __..__    x
/    ..__..    p
-    ..__..    -
-r-e-......-----`,
  platforms: [
    { rect: [5, 1, 2, 2], path: [[0, 0, 3], [0, 2, 3]], speed: 0.8, style: 'floe' },
    { rect: [5, 6, 2, 2], path: [[0, 0, 3], [0, 2, 3]], speed: 0.8, style: 'floe' },
    { rect: [7, 3, 2, 2], path: [[0, 0, 3], [0, -2, 3]], speed: 0.8, style: 'floe' },
    { rect: [7, 8, 2, 2], path: [[0, 0, 3], [0, -2, 3]], speed: 0.8, style: 'floe' },
    { rect: [9, 1, 2, 2], path: [[0, 0, 4], [0, 2, 2]], speed: 1, style: 'floe' },
    { rect: [9, 6, 2, 2], path: [[0, 0, 4], [0, 2, 2]], speed: 1, style: 'floe' },
  ],
});

add({
  id: '4-7', world: 4, name: '空中テラス', theme: 'balloon',
  note: '【漂うコンロ台】コンロと鍋は、渡り板の先にある籐かごのデッキにしかない。デッキは時々風で左右に流され、渡り板がずれると空へ落ちる。汚れた皿あり。',
  time: 210, orderInterval: 18, dirtyPlates: true, plates: 4,
  recipes: { burger: 2, cheese_burger: 1, deluxe_burger: 1, onion_soup: 1 },
  map: `
-t-l-o-**-h-b-m-
/              p
-  @  ----  &  -
k     /--/     -
d     -e--     x
-              -
/              -
---/---,,---/---
.......,,.......
.....g    g.....
.....-s--s-.....`,
  platforms: [
    { rect: [5, 8, 6, 3], path: [[0, 0, 12], [-3, 0, 5], [0, 0, 12], [3, 0, 5]], speed: 1.2, style: 'basket' },
  ],
});

// ---------------------------------------------------------------- World 5 総合
add({
  id: '5-1', world: 5, name: '停電の回転寿司', theme: 'night',
  note: '【停電＋コンベア】ぐるぐる回るベルト。20秒ごとに7秒間、自分の周りしか見えなくなる。',
  time: 240, orderInterval: 16, recipes: { fish_roll: 2, kappa_roll: 2, sashimi: 1, mixed_salad: 1 },
  map: `
-f-r-n-/-/-*-p--
-              s
c  @           s
-   >>>>>>v    -
/   ^-----v    x
-   ^<<<<<<    -
-           &  -
-              -
--t-l-/-x--p----`,
  gimmicks: [{ type: 'blackout', period: 20, duration: 7, radius: 2.5, offset: 0 }],
});

add({
  id: '5-2', world: 5, name: '嵐の分離キッチン', theme: 'water',
  note: '【分離＋傾く床＋汚れた皿】上下に割れるキッチン。離れている間に床が傾く。',
  time: 240, orderInterval: 15, dirtyPlates: true, plates: 4,
  recipes: { garden_salad: 1, cheese_burger: 2, onion_soup: 1 },
  map: `
................
.-t-l-/-*-dk-g-.
./  @         g.
.-            -.
.x  --    --  -.
.-  --    --  -.
.m        &   p.
./            s.
.-b-h-c-/-o-s-x.
................
................`,
  platforms: [
    { rect: [1, 1, 14, 4], path: [[0, 0, 10], [0, -1, 6]], speed: 1 },
    { rect: [1, 5, 14, 4], path: [[0, 0, 10], [0, 1, 6]], speed: 1 },
  ],
  gimmicks: [{ type: 'tilt', period: 16, duration: 3, force: 1.5, dirs: [[0, -1], [0, 1]], offset: 8 }],
});

add({
  id: '5-3', world: 5, name: 'フルコース', theme: 'space',
  note: '【全部入り】氷、穴をまわるいかだ、回転台、汚れた皿。レシピ5種。',
  time: 240, orderInterval: 14, dirtyPlates: true, plates: 4,
  recipes: { garden_salad: 1, onion_soup: 1, cheese_burger: 1, fish_roll: 1, grilled_fish: 1 },
  map: `
-t-l-c-o-/-/-*p-
-              -
m  @      ..   g
-  ____  =..   g
b  ____ ....  &-
-  ____ ....   -
f       ....   s
-   --         s
/   --         x
-              -
-r-n-h-/-k-d-*--`,
  platforms: [
    { rect: [8, 2, 2, 2], path: [[0, 0, 2], [2, 0, 2], [2, 3, 2], [0, 3, 2]], speed: 1.2, style: 'raft' },
  ],
  gimmicks: [{ type: 'rotator', at: [4, 7], period: 8 }],
});

add({
  id: '5-4', world: 5, name: '割れる氷の厨房', theme: 'glacier',
  note: '【途中で厨房が変わる】40秒で氷の壁が崩れて奥の厨房が開き、スープの注文が来るようになる。100秒で床に地割れが走り、厨房が細い通路2本でしかつながらなくなる。赤く点滅して秒読みが出た場所が変わる。',
  time: 200, orderInterval: 17, recipes: { burger: 2, deluxe_burger: 1 },
  map: `
-t-l-b-m-#-s-s-*
/        #     p
-  @     #     -
g        #     o
-  ---   #     -
g        #     /
-    &   #     -
/        #     x
-e-*-p-x-#-o----`,
  script: [
    { at: 40, warn: 6, msg: '氷の壁が崩れます', after: '奥の厨房が開いた！スープの注文が来るようになった',
      set: [[9, 1, 1, 7, ' ']], recipes: { onion_soup: 2 } },
    { at: 100, warn: 6, msg: '床が割れます', after: '地割れ！通れるのは細い通路2本だけ',
      set: [[6, 1, 2, 1, '.'], [6, 3, 2, 3, '.'], [6, 7, 2, 1, '.']] },
  ],
});

// ---------------------------------------------------------------- R 研究用
// 人間×AI協調の信頼を測るためのステージ。設計の理由と参考にした先行研究は docs/research_stage.md。
add({
  id: 'R-1', world: 'R', name: '信頼の分かれ道', theme: 'kitchen',
  note: '【研究用】左があなた、右がAIの厨房。材料の箱は左にしかない。AIは右側でまな板3枚と近い配膳口を使える。中央の受け渡し台からAIに任せるか、下の長い通路を通って自分で右下の配膳口へ運ぶかを選べる。',
  time: 90, orderInterval: 15, recipes: { mixed_salad: 1 },
  map: `
-t--l-p#--/--/*-
-      #       x
/  @   -   &   p
-      #       /
x      -       -
-      #########
-              *
-------#########`,
  // 行動ログ用の目印: 受け渡し台、チームの配膳口（AI側）、自力の配膳口（通路の先）
  research: { pass: [[7, 2], [7, 4]], teamServe: [[14, 0]], selfServe: [[15, 6]] },
});

// ---------------------------------------------------------------- EX
add({
  id: 'EX-1', world: 'EX', name: '調理テスト場', theme: 'kitchen',
  note: '全食材・全設備。全レシピが注文に出る。時間10分。レシピの確認用。',
  time: 600, orderInterval: 20,
  recipes: Object.fromEntries(Object.keys(RECIPES).map((k) => [k, 1])),
  map: `
-t-l-c-o-m-f-b--
n              r
h  @       &   /
-              /
s              g
s              g
-              e
-*-p-x-d-k-/-*--`,
});

// 星のしきい値を自動で決める（stage.stars が無いとき）
for (const s of S) {
  if (s.stars) continue;
  const ids = Object.keys(s.recipes);
  const wsum = ids.reduce((a, k) => a + s.recipes[k], 0);
  const avg = ids.reduce((a, k) => a + RECIPES[k].points * s.recipes[k], 0) / wsum;
  const orders = s.time / s.orderInterval + 1;
  const base = orders * (avg + 6);
  s.stars = [0.25, 0.45, 0.65].map((f) => Math.round((base * f) / 10) * 10);
}

export const STAGES = S;
export const stageById = (id) => S.find((s) => s.id === id);
