# 图书馆书单（请 Ian 审）

核对日期 2026-12-24。书单数据在 `src/library/books.ts`，改书单时两边一起改。

## 需要你看的

1. **通读 4 本公版书。** 正文已全部放进游戏，没有删改。先看 Peter Rabbit，五分钟读完。
2. **Peter Pan 有歧视性旧称呼。** 原文里 redskin(s) 35 处、savage(s) 9 处、Piccaninny / Piccaninnies 5 处、squaw 1 处。按你的决定原文保留，书的介绍页会提示"和大人一起读"。
3. **8 本借阅书是我选的**，不合适的告诉我换掉。
4. **BorrowBox 按钮没有指向 Burnside 自己的页面。** Burnside 那个站现在只借报纸和杂志，电子书在全州的 Libraries SA 站，用 Burnside 借书证登录。

## 能在游戏里读全文的书

澳洲的一般规则：作者去世满 70 年进入公版。2026 年适用于 1955 年及以前去世的作者。

| 书 | 作者（去世） | 原版插画师（去世） | 译者 | 澳洲公版 | 正文来源 | 章 / 页 |
|---|---|---|---|---|---|---|
| The Tale of Peter Rabbit（1902） | Beatrix Potter（1943） | 作者本人 | 无，英文原著 | ✅ | [Gutenberg 14838](https://www.gutenberg.org/ebooks/14838) | 1 / 22 |
| The Wonderful Wizard of Oz（1900） | L. Frank Baum（1919） | W. W. Denslow（1915） | 无 | ✅ | [Standard Ebooks](https://standardebooks.org/ebooks/l-frank-baum/the-wonderful-wizard-of-oz) | 24 / 571 |
| Alice’s Adventures in Wonderland（1865） | Lewis Carroll（1898） | John Tenniel（1914） | 无 | ✅ | [Standard Ebooks](https://standardebooks.org/ebooks/lewis-carroll/alices-adventures-in-wonderland/john-tenniel) | 12 / 373 |
| Peter and Wendy，即 Peter Pan（1911） | J. M. Barrie（1937） | F. D. Bedford（1954） | 无 | ✅ | [Standard Ebooks](https://standardebooks.org/ebooks/j-m-barrie/peter-and-wendy) | 17 / 663 |

- **没有用任何原版插图**，封面是自己画的色块。插画师只是预先查好，方便以后加图。
- Peter Rabbit 第 1 章和 Alice 各章的插图是 Rumi 用 Muse 画的，不是原版插图。
- The Wonderful Wizard of Oz 各章的插图也是 Rumi 用 Muse 画的（`wizard-of-oz-<章>.webp`）。24 章都有图。
- Peter and Wendy 第 1–9、12、13、15–17 章的插图也是 Rumi 用 Muse 画的（`peter-pan-<章>.webp`）。第 10、11、14 章的图在重画，现在只有字。
- 一页是孩子看的一小段（最多约 90 词），不是纸书的页。
- **Standard Ebooks 的文本会统一旧拼写**，例如 to-night 改成 tonight；三本都用 CC0 发布。它的版本以 Gutenberg 转录为底本。
- 斜体没有保留，文字没有动。Alice 卷首诗和 Oz 作者序不是故事正文，没有放。
- Peter Rabbit 去掉了 Gutenberg 的许可证和所有字样。Standard Ebooks 没有收这一本。
- Peter Pan 在英国另有一项给 Great Ormond Street Hospital 的版税权，只在英国有效。
- "Peter Rabbit" 的名字和形象可能仍是商标。家里用问题不大，不要拿它做宣传或卖东西。这一条没有去查商标登记。

**我们自己写的书**（不是公版书，版权是我们自己的）：

| 书 | 作者名 | 正文 | 插图和封面 | 章 / 页 |
|---|---|---|---|---|
| Bo and the Foggy Post（2026） | SmartHog Stories | 我们自己写的，`src/library/texts/bo-foggy-post.json` | Rumi 用 Muse 画，6 页各一张，封面一张 | 1 / 6 |

## 只有书目卡的书（仍有版权）

游戏里只有书名、作者、我写的一句简介和自绘封面，没有正文、原封面或原插图。

| 书 | 作者 | 插画师 | 版权 |
|---|---|---|---|
| Matilda（1988） | Roald Dahl（1990 去世） | Quentin Blake（在世） | 有 |
| Charlotte’s Web（1952） | E. B. White（1985 去世） | Garth Williams（1996 去世） | 有 |
| The Magic Faraway Tree（1943） | Enid Blyton（1968 去世） | Dorothy M. Wheeler（1966 去世） | 有 |
| The 13-Storey Treehouse（2011） | Andy Griffiths（在世） | Terry Denton（⚠️ 见下） | 有 |
| Billie B Brown: The Bad Butterfly（2010） | Sally Rippin（在世） | Aki Fukuoka（在世） | 有 |
| Isadora Moon Goes to School（2016） | Harriet Muncaster（在世） | 作者本人 | 有 |
| Magic Tree House: Dinosaurs Before Dark（1992） | Mary Pope Osborne（在世） | Sal Murdocca（在世） | 有 |
| Winnie-the-Pooh（1926） | A. A. Milne（1956 去世） | E. H. Shepard（1976 去世） | 有，见下 |

**Winnie-the-Pooh 一周后就能放全文。** Milne 1956 年 1 月去世，文字从 2027 年 1 月 1 日起在澳洲进入公版。Shepard 的插图要等到 2047 年。

## 读完的星级

星星按书的长度给，读完才点亮，重读不加。站内的书在游戏里翻到最后一页才直接算读完；没翻到就点 Finished，会问是不是在别处读的，和借阅书一样，要家长输 PIN 确认后才给星和证书。数字在 `src/library/books.ts` 的 `stars`。

| 星 | 意思 | 书 |
|---|---|---|
| 1 | 一次读完 | Bo and the Foggy Post、Peter Rabbit、Billie B Brown |
| 2 | 短章节书，几天读完 | The 13-Storey Treehouse、Isadora Moon、Dinosaurs Before Dark |
| 3 | 长书，慢慢读 | Oz、Alice、Peter Pan、Matilda、Charlotte’s Web、The Magic Faraway Tree、Winnie-the-Pooh |

能在游戏里读的 5 本按正文长度分；8 本借阅书是凭常识估的长度，没有查证。

## 读完一章的理解题

题目在 `src/library/questions.json`：长书每章两道，一章的短书四道。每题三个选项，记着正确答案的位置、依据在这一章的第几页、依据的原文。答题不给金币和星，也不存档。

加一本站内的书要做三件事：正文放 `src/library/texts/`；在 `src/library/books.ts` 写 `load` 和总页数 `pages`；给每一章出题。改完跑 `npm run check:library`，它查依据是否一字不差、选项长短是否接近、答案位置是否均匀、页数对不对。

## 没有查实的

| 项目 | 情况 |
|---|---|
| Terry Denton | Wikidata 写 2026-09-21 去世，只有这一个来源。不影响结论，这本书仍有版权 |
| "在世"的作者和插画师 | 依据是 Wikidata 没有去世日期，不是逐个确认 |
| The 13-Storey Treehouse、Isadora Moon 的出版年 | 凭常识写，没有查到来源。不影响结论 |
| 图书馆有没有这 8 本 | 没有查馆藏，要登录才准。按钮只打开首页 |

## 依据

- 版权年限：[澳大利亚国家图书馆](https://www.library.gov.au/services/copyright-library-collections/how-long-does-copyright-last)、[Attorney-General’s Department](https://www.ag.gov.au/rights-and-protections/copyright/copyright-basics)。国家图书馆页面写于 2024 年，写的是"1955 年 1 月 1 日前去世"；每年往后推一年。四位作者和三位插画师都在这个更早的日期之前去世。
- 去世年份：Wikidata；Bedford 另有 [Art UK](https://artuk.org/discover/artists/bedford-francis-donkin-18641954) 印证。
- Peter Pan 英国版税权：[版权持有方说明](https://neverlandofficial.com/discover/peter-pan-copyright)
- 借阅入口：[Burnside Library Apps](https://www.burnsidelibrary.sa.gov.au/Digital-Library/Apps)、[Burnside BorrowBox 登录页](https://burnside.borrowbox.com/login)

以上是按公开资料核对，不是法律意见。
