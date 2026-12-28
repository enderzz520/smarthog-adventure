# SmartHog 彩铅画风规范

目标：所有画面放在一起，像同一个孩子在同一本速写本上画的。样子以孩子的四个英雄为准（Zoe、Mia、Rosebud、Lucy）。**英雄原画永远不重画、不修线、不磨皮。**

## 两种画法

| 用在哪 | 画法 | 标准图 |
|---|---|---|
| **背景** | **细腻彩铅**（Ian 选定，见下节） | `public/assets/art/bg-archipelago.webp` |
| **路边物、小刺猬、野餐食物** | **细腻彩铅**（见“路边物、小刺猬、野餐”） | `public/assets/pencil/scene/prop-*`、`scene/buddy.webp`、`picnic/` |
| **书封面** | **细腻彩铅**，Rumi 用 Muse 画，图上没有字，不用出版社的图 | `public/assets/library/cover-*.webp`（原图 1344×1792，缩成 480×640、每张 60 KB 以内；书名在最上、作者在最下各压一条，脸不要画在那里；被压住时用 `books.ts` 的 `coverAt` 把图往下移，如 Alice） |
| **书的章节插图** | **细腻彩铅**，Rumi 用 Muse 画，不用原版插图 | `public/assets/library/chapters/<书>-<章>.webp`（原图 1600×1600，缩成 720×720、每张 180 KB 以内；用 `cwebp -metadata xmp` 缩，AI 来源信息跟着走） |
| **Contract Hall 背景** | **细腻彩铅**，Rumi 用 Muse 画 | `public/assets/art/bg-contract-hall.webp`（2048×1152、300 KB 以内；`contracts.css` 用固定的一层铺满屏幕，中间留空给卡片） |
| **Year 5 岛三章背景** | **细腻彩铅**，Rumi 用 Muse 画 | `public/assets/art/bg-castle-garden.webp`、`bg-spell-library.webp`、`bg-fire-castle.webp`（2048×1152，`cwebp -q 78 -metadata xmp`；地平线在 `src/biomes.ts` 的 `BACKDROPS`。这三处标 `chaptersOnly`，没有路边物图） |
| **装备** | **细腻彩铅**（Ian 选定，见“装备：细笔”） | `public/assets/items/hat_crown.png`、`hat_flower.png` |
| **小镇** | **细腻彩铅**（见“小镇”） | `public/assets/pencil/town/` |
| 木栈道、答题木牌 | 粗蜡笔（见“五条规则”） | `public/assets/pencil/` |
| **怪物和 Boss** | **细腻彩铅**，和宠物是同一张图（见“怪物和 Boss”） | `public/assets/pencil/pets/pet_mon_puff-grown.webp` |
| **小图标** | **细腻彩铅**，大形状、少细节（见“小图标”） | `public/assets/pencil/ui/` |
| **小游戏的棋盘、七巧板、天平，技能树** | **细腻彩铅**：代码画形状，盖一层透明的铅笔笔触，细的手画线 | `src/minigames/pencil.ts`、`public/assets/pencil/ui/hatch.webp`（`pencil-ui.py hatch`，四边能接上）；盖在数字下面时用 `--mg-strokes`，笔触淡一些 |
| 孩子画的怪物 | 孩子自己画，拍照抠图，**一笔都不改** | `monster-mutant.webp`、`monster-octopus.webp` |

`scene/` 里的 `sky`、`far`、`mid`、`cloud-*`、`grass`、`sand`、`lilac`、`ember` 是粗蜡笔旧样板，游戏已不用，**不要照着画**。

## 背景：细腻彩铅

- **线条**：细，约 2–3 px（按 1600 宽的图），深灰褐色，平滑但有轻重变化。远处的山和树线更细更淡，海和天空没有轮廓线。
- **上色**：细密的平行短排线，叠两三层相近的颜色，慢慢过渡深浅。看得见笔触和纸纹，但**不留大块白缝**，也不用粗黑边。
- **颜色**：柔和明亮。海 `107,199,208`、浅水 `138,213,223`、天 `177,226,236`、云和纸 `242,244,239`、远处植物 `115,146,125`；沙用偏暖的浅黄。暗面用同色加深或加一点冷蓝，不用黑。
- **立体感**：每个物体分亮面、中间、暗面三层；石头和山有明确的块面。越远越淡、越偏蓝。
- **剪纸边**：单独的物体（树、船、灯塔、云）外圈留一道窄白边，右下有很淡的影子，像剪下来贴上去的。
- **分层**：天空、远景、近景、地面、路边物分开出图，`src/game/pencilWorld.ts` 按层移动。每层的地平线要对齐，地面图上下左右能接上。
- **不要**：粗黑描边、大锯齿涂抹、照片质感、光滑的数码渐变。

`pencil-draw.py` 的粗笔触**不适合**直接画背景。

## 装备：细笔

用 `pencil-draw.py` 里的 `Fine`，不用粗笔 `Sheet`。

- **线条**：细，深灰褐色，不用粗黑边。
- **上色**：细密短排线叠两三层，分亮面、中间、暗面，光从左上来。
- **剪纸边**：外圈一道窄白边（`cut_out`）。
- 商店图标和穿在身上的是同一张图。

身上穿的装备已全部换成这种画法。

眼镜用 `specs()`：给一片镜片的外框和内框，两片镜片自动对准眼珠。镜片是透明的，眼睛要看得见；镜框要粗、颜色要深，在跑图的实际大小下也认得出是哪一副。会碰到嘴的英雄在 `rig` 里用 `specs` 缩小。脸彩只画一边脸颊，另一边自动镜像。

## 小镇

`scripts/pencil-town.py` 画全部 101 张，笔刷从 `pencil-draw.py` 引用。文件名就是编号：`bakery-2`（地点和级数）、`plots`（四种空地牌子并排一张，`town/art.ts` 的 `PLOT_LOOK` 决定哪块地用哪种）、`sea`（横屏时地图两边的海）、`house-`、`resident-`、`decor-`、`fx-`、`treat-`。`check:town` 查每张都在、没有多余的。

- **坐标**：房子画在 100×100 的格子里，脚在底边；地图 400×300。`zoom` 把低级的房子整体画小。
- **升级**：每一级都要在 iPad 实际大小（约 110 px）看得出变大。不要只加小细节。
- **底图的树**没有白边、颜色偏淡，只站在第一排房子之间的后方和沙滩外圈。装饰和居民的脚最高在地图 26% 处，所以树永远在它们后面。中间的草地只画草和小花点。
- **天空和海**：横向 22–77% 留给每天的小变化（彩虹、鲸鱼、鱼形云、风筝），云、远山、帆船画在两边或空档里。
- **主色**：砖红橙只给 Factory 和 Bakery。其余：Garden 玻璃和玫瑰粉、Park 青绿、Post Office 浅蓝、Bookshop 紫、Playground 粉黄、Treehouse 树绿、Bandstand 玫红和淡紫、Dock 奶黄和深蓝、Clock Tower 灰石和金、Star House 夜蓝、Lighthouse 蓝绿条纹。

## 路边物、小刺猬、野餐

`scripts/pencil-road.py` 画全部 52 张，房子、树、花、脸这些小工具从 `pencil-town.py` 引用。

- **每个场景 4 件**，一眼认得出是哪里：grove 松树、猫头鹰树、蘑菇、树桩；reef 珊瑚、珍珠贝、海螺、海草和小丑鱼；volcano 火山、熔岩石、火焰花、余烬树；crystal 冰晶、紫晶洞、雪松、雪石；circuit 灯泡灯、齿轮、风车、机器人；meadow 向日葵、雏菊、苹果树、蜂箱；ruins 断柱、拱门、陶罐、石猫；market 水果摊、苹果桶、橙子箱、灯笼；lighthouse 灯塔、路牌、船锚、帆船。
- **图多大，路边就多大**：`thing(s, 像素)`。树、灯塔 320，中等的 260–300，蘑菇、陶罐这类小东西 210–230。`pencilWorld.ts` 的 `PROP_SCALE` 统一换算。小东西不能比英雄高很多。
- **不压路**：`pencilWorld.ts` 的 `CLEAR` 按图的宽度把路边物推到木栈道外面，新图不用自己留位置。
- **画纸用 `Page`**：四周自动留空，白边不会被裁掉。
- **小刺猬**：蓝刺、头顶星星、笑脸，正面朝我们走。跑步、4 岁岛图标、每日拼图用同一张。
- **野餐**：食物存成 `picnic/<编号>.webp`，和 emoji 的对应表在 `src/coop/picnicExpress.ts` 的 `FOOD`。来吃的动物直接用小镇居民的图。

4、6、8、9 岁岛用木栈道、答题木牌和路边物；7 岁岛有自己的路。

## 五条规则（木栈道、木牌）

| 项 | 做法 | 不要 |
|---|---|---|
| **线条** | 深灰黑 `rgb(52,50,58)`，不用纯黑。描两遍，两遍略微错开，粗细不匀 | 均匀的矢量描边、完美圆和直线 |
| **笔触** | 来回的斜线涂色，方向跟着形状走，留白缝，边上可以略涂出线。大块约 10–17 px 一笔，小物件更密 | 纯色填充、平滑渐变、发光 |
| **纸** | 暖白 `rgb(254,252,249)`，纸纹从颜色里透出来。白色的东西就是露出纸 | 纯白、灰底 |
| **颜色** | 一盒蜡笔：橙 `243,128,42` 红 `224,52,64` 粉 `236,84,128` 青 `38,150,136` 蓝 `92,164,220` 紫 `142,84,178` 黄 `250,204,44` 绿 `92,176,74` 棕 `150,98,58`。变深用同色乘 0.62 | 霓虹色、一张图超过 5 种主色 |
| **立体感** | 光从左上来，所以右下再涂一层更深的同色；物体脚下一块淡灰影子；远的东西更浅、更小、动得更慢 | 3D 模型、投影滤镜、镜面高光 |

**留清楚**：答题木牌中间是干净的纸，字用印刷体，字后面不放笔触。装饰只在路两边。Calm Motion 开着时，云和路边物不动。

## 出图办法

`scripts/pencil-draw.py` 用代码画蜡笔：每张图是几个点加颜色，笔触、纸纹、描边由同一只"手"完成。

```
uv run --with pillow --with numpy python3 scripts/pencil-draw.py              # 全部，约 4 秒
uv run --with pillow --with numpy python3 scripts/pencil-draw.py gear/hat_wizard   # 一张
```

| 比较 | 代码画（选用） | agy 出图 |
|---|---|---|
| 一致性 | 同一套笔触，同一编号每次结果相同 | 每次都不同，像专业插画师，不像孩子 |
| 批量 | 64 张约 4 秒，没有额度 | 试了约 15–20 张就用完额度，中间还报 503 |
| 隐私 | 不联网 | 图要发到外部服务 |
| 短处 | 复杂的动物、人物画不好 | 细节漂亮 |

所以：木牌、路面、装备用代码画；**新怪物由孩子画，拍照抠图**；能收成宠物的怪物用宠物的图；英雄用孩子原画。背景的出图办法由背景 worker 另定，符合上面的细腻彩铅标准即可。

## 图片尺寸

装备长边约 256–340，孩子画的怪物 340，会当 Boss 的图 640，路边物 210–320，地面 384×384 可循环，天空和远景宽 1440。都用 webp，单张不超过 130 KB。

## 怪物和 Boss

路上见到的和收回家的是同一只，所以直接引用宠物的成年图，不另存一份：

| 路上 | 图 | Boss |
|---|---|---|
| `t1` 橙色带钳子 | `pet_mon_puff-grown` | Captain Claw、Fuzzy Crab |
| `t2` 紫色 | `pet_mon_sparkling-grown` | Grumble Berry |
| `t3` 云龙 | `pet_boss_cloud_dragon-grown` | Twin Dragon、Cloud-Dragon、Cuddly Puff |
| 只当 Boss | `pet_boss_storm_king-grown` | Little Storm、Storm King |
| `snail` 蜗牛 | `monster-snail.webp`（`pencil-pets.py monster-snail`） | Swirly Snail、Tiny Snail |

- 改了宠物的图，路上、Boss、拼图、岛屿卡片会一起变。会当 Boss 的图最长边要 640。
- **大小和脚**：路上的在 `src/game/monsterArt.ts`（`height`、`foot`），Boss 的在 `src/game/bosses.ts`（`tall`、`foot`）。`foot` 是脚底在图上的位置（从上往下的比例）。换图后和旧图并排看：身体要一样大，脚踩在影子上。
- **Boss 不能被题目框或血条框盖住**：`RunnerScene.ts` 的 `getBossScreenPos()` 会量框的下沿，把头放到框下面；矮屏幕上大 Boss 会略微缩小。横屏出两扇门、以及数字石和荷叶这两招时，Boss 站到路的右边。这些只改画面，血量、时间、命中都不看它。换图后头顶不要留大块透明边，否则会放得太低。
- **题牌**：还没答的时候，所有怪物都从题牌后面走出来，不会盖住字。
- Boss 靠大小、护盾圈和光环认出来，表情保持开心，不画凶脸。

## 小图标

`scripts/pencil-ui.py` 画底部五个按钮（`nav_*`）、经验（`xp`）和过关的星星（`star`、`star_empty`）。显示大小只有 24–70 px，所以：两三个大形状、颜色深、线条比别处粗一点，不画小细节。底部按钮要在米色和选中的黄色上都看得清。

- **金币只有一枚**：`public/assets/items/coin.png`。宝箱用 `chest_<级别>_closed.png`（过关页正中的大宝箱用 `chest_<级别>_big.webp`，同一张原图，宽 640），材料用 `food/mat_*.webp`，宠物用它现在这个阶段的图。不要再画第二套。
- **字里带图标**：用 `src/ui/dom.ts` 的 `artText('🪙 90')`，它把 🪙 换成金币图；别的图标把 emoji 和图一起传进去。文字和数字不动。
- 家长页面、股票页、题目和答案里的 emoji 保持原样。

## 边框：只有两种

| 用在哪 | 边框 | 写法 |
|---|---|---|
| **一级面板**：直接放在页面背景上的卡片，和弹出来的卡片 | 彩铅框 | `crayon-frame` |
| **面板里的小卡片**，和所有按钮 | 3 px 墨线，圆角 18 px | `border: var(--outline); border-radius: 18px` |

- **框里不再套框。** 一长排小卡片（关卡、图鉴）先放进一个面板，卡片自己用墨线。
- **框的颜色只说明在哪个分区**，设一次 `--frame`，整页跟着变；通往分区的卡片用同一种颜色。完成、下一步、稀有这些状态用纸的底色和文字表示，不换框的颜色。
- **虚线只表示“这里还空着”**：小镇空地、还没有的装饰、等着放东西的格子。
- 小标签（圆角药丸）用细一点的墨线。家长页面和 Island Exchange 不受这条限制。

| 颜色 | 分区 |
|---|---|
| 金 | 首页、Today、图书馆、Style Studio、弹出的卡片 |
| 橙、蓝、红、紫 | 6、7、8、9 岁岛：首页的卡、选关页、过关页 |
| 绿 | 小镇和里面的房子（工厂、宠物、合同）、Island Workshop |
| 红 | Mia & Zoe Co-op（Mia 的盘子蓝、Zoe 的红）、圣诞挑战 |
| 每个小游戏自己的颜色 | 它的卡片和它的游戏页 |

Fusion Lab 的“朋友 1、朋友 2、秘方”是同一页里的三个分区，各用一种颜色。

## 加一个怪物（Adding a monster）

1. 孩子画在**一张白纸上，不要剪下来**。外圈用深色笔描一圈，尽量不断线。
2. 从正上方拍，光线均匀，画的四周都要留白纸。
3. 运行（一页有几只时，最后加裁剪范围，四个数是左、上、右、下的百分比）：
   `uv run --with pillow --with numpy --with scipy python3 scripts/cutout-photo.py monster <编号> <照片> [0,0,50,100]`
4. 把它打印的那一行贴进 `src/game/monsterArt.ts`。`height` 是大小，`foot` 是脚底位置，`tier` 1 是小怪、2 是大怪。

**已经剪下来的画**也可以。平放在**素灰色**的桌垫上，从正上方拍，把 `monster` 换成 `cut`，换一张照片就能直接用：
`uv run --with pillow --with numpy --with scipy python3 scripts/cutout-photo.py cut <编号> <照片> [trim]`
桌垫、阴影和从照片边上伸进来的手指会自动去掉，剪出来的形状原样保留。画的外面还留着大块白纸时，最后加 `trim`。抠完放大看一眼最细的地方。

孩子给怪物起了名字，就在那一行加 `name`。每一关它第一次走出来时会显示一次。

## 宠物（Pets）

`scripts/pencil-pets.py` 借用 `pencil-draw.py` 的 `Fine` 细笔，画宠物、围巾、小屋、家具、食物和按钮图标。总表：`docs/pets-overview.webp`、`docs/pet-room-overview.webp`。

- 每只三个阶段（baby、young、grown），各有醒着和睡着两张；开心、吃东西由 `pets.css` 让醒着的图动起来。
- 袋熊、考拉、小袋鼠、鸭嘴兽、笑翠鸟醒着用最早的原图，只有睡姿是新画的。
- 不带参数全部重画，同时写 `src/pets/necks.ts`（围巾位置）、`src/pets/faces.ts`（孩子自己融合的徽章里的小脸）和 `src/pets/facesAsleep.ts`（闭眼的小脸，进小镇才载入）。只重写小脸：最后加 `faces`。

## 加一件装备（Adding gear）

1. 在 `pencil-draw.py` 画图，存到 `public/assets/pencil/gear/<编号>.webp`。
2. `src/rewards.ts`：加商品，并把编号加进 `PENCIL_GEAR`。
3. `src/gearFit.ts`：加一行。`pivot` 是图上对准挂点的位置，`size` 是相对大小（眼镜和妆按两眼距离，帽子按头宽，头发按头宽，披风按肩宽，鞋按脚长，手持物按身高，盾按挂点宽度）。帽子另有三个开关：`behind` 从头后面伸出来（兔耳）、`face` 罩住整张脸（太空头盔）、`keep` 不擦掉原画头顶的东西（小苗、发髻）。四个英雄自动合适。披风加 `tall`（高度占身体的比例）；翅膀不加，保持原图比例。披风大多被身体挡住，所以加 `front`：领口的一小件，存成 `<编号>_front.webp`，不能碰到脸。

新装备要画得比身体宽才看得见（披风、翅膀）。脸上的东西不能碰到眼睛和嘴。新头发要盖住原画的头发，露在外面的部分由 `swap.hair` 让开；每款都要在四个英雄头上看一遍。头发用 `head_of_hair()`，画纸宽 1500，发际线在 y=400，这样大小自动合适；发夹一类不遮头发的加 `keep`。戴太空头盔时头发不画。

## 加一个英雄（Adding a hero）

1. 图放 `public/assets/art/hero-<编号>.png`，条目加进 `src/guests.ts`。Year 5 岛的玩家再加一行 `year5: true`。
2. 填 `rig`，全部是图上的像素：头和两条腿的轮廓与转轴；帽子、头发（两眼上方发际线中点和头宽）、眼睛、脸颊、领口、手、盾、脚的位置（盾的 `hand` 是握盾的手，会再画一次压在盾边上，盾就不会悬空）；`swap` 是穿装备时要让开的原画道具；`clothes` 是衣服轮廓，买的颜色只染这里。
3. `npm run dev`，打开 `/tools/rig-check.html?hero=<编号>&mounts=1&rest=1` 逐格看。

画的顺序固定：披风 → 腿和鞋 → 身体 → 领结 → 头、妆、发、镜、帽 → 手持物 → 手指 → 盾。装备画在所属部位里面，部位转它就跟着转，所以不会滑开。
