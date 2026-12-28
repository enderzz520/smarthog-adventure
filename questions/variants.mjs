/**
 * "Same skill, other numbers" for the maths and Soroban topics of islands 6 to 9 and the Year 5 island (10).
 *
 * Each rule is [original numbers, [other numbers, ...], write]. `write` builds the whole question from the numbers:
 * p prompt, r right option, w wrong option (a mistake children really make), why, and where they change with the numbers
 * fact, explain, abacus, and er / ew (picture of the right / wrong option: both or neither). Nothing here is an answer typed by hand.
 * scripts/build-islands.mjs refuses a rule that does not give back the original question word for word.
 */

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
/** 637 -> six hundred and thirty-seven */
const word = (n) =>
  n < 20 ? ONES[n]
  : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
  : `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${word(n % 100)}` : ''}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const PART = { 2: 'half', 3: 'third', 4: 'quarter', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth' };
const parts = (d) => (d === 2 ? 'halves' : `${PART[d]}s`);
const plural = (n) => (n === 6 ? 'sixes' : `${ONES[n]}s`);
const num = (n) => n.toLocaleString('en-AU');
const ones = (n) => n % 10;
const tens = (n) => Math.floor(n / 10) % 10;
const hundreds = (n) => Math.floor(n / 100) % 10;
const digits = (n) => [...String(n)].map(Number);
const money = (cents) => `$${(cents / 100).toFixed(2)}`;
const time = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
const dec = (thousandths, places) => (thousandths / 1000).toFixed(places);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const mixed = (n, d) => `${Math.floor(n / d)} ${n % d}/${d}`;
const simple = (n, d) => `${n / gcd(n, d)}/${d / gcd(n, d)}`;
const round = (n, to) => Math.round(n / to) * to;
const keycap = (n) => `${n}\uFE0F\u20E3`;
const clock = (h) => String.fromCodePoint(0x1f550 + ((h + 11) % 12));
const list = (from, to) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + (to < from ? -i : i));
/** Takes the smaller digit from the larger one in every column instead of swapping a ten */
const noSwap = (a, b) => Number(digits(a).map((d, i) => Math.abs(d - digits(String(b).padStart(String(a).length, '0').replace(/,/g, ''))[i])).join(''));
const beads = (n, s = 'Earth bead') => `${n} ${s}${n === 1 ? '' : 's'}`;
/** The beads of one rod in words */
const rod = (n) => (n < 5 ? beads(n) : n === 5 ? 'Heaven alone' : `Heaven plus ${n - 5}`);
const no = (n, s) => (n === 0 ? `No ${s}s` : n === 1 ? `Only 1 ${s}` : `Only ${n} ${s}s`);
const upTo = (n) => (n === 0 ? 'no Earth up' : `${n} Earth up`);
const heavenEarth = (n, verb) => (n === 5 ? `Heaven alone ${verb}` : `Heaven plus ${n - 5} Earth ${verb}`);

export const RULES = {
  // ---------- Island 6 ----------
  'mt_ezc2m_0dzN': [[8, 10, 4], [[7, 10, 4], [6, 10, 5]], (a, t, w) => ({ p: `Which number fits: ${a} + ? = ${t}?`, r: t - a, w, why: `${a} + ${t - a} = ${t}, just like ${t} - ${a} = ${t - a}.` })],
  'mt_ehGS_uVSJv': [[15, 7], [[14, 8], [13, 6]], (a, b) => ({ p: `Which checks that ${a} + ${b} = ${a + b}?`, r: `${a + b} - ${b}`, w: `${a} - ${b}`, why: `Subtraction undoes addition: ${a + b} - ${b} brings you back to ${a}.` })],
  'mt_oIzycTBeE4': [[4, 2], [[6, 3], [3, 5]], (a, b) => ({ p: 'Which number sentence is balanced and true?', r: `${a}+${b} = ${a + 1}+${b - 1}`, w: `${a}+${b - 1} = ${a + 1}+${b}`, why: `Both sides equal ${a + b}, so the equals sign balances them.` })],
  'mt_PpWSHA-0kv': [[3, 8], [[3, 9], [4, 7]], (n, a) => ({ p: `Count on ${n} from ${a}. Which number do you reach?`, r: a + n, w: a - n, why: `Start at ${a} and count on ${word(n)}: ${list(a + 1, a + n).join(', ')}.` })],
  'mt_QCgbiVrwnp': [[3, 8], [[4, 9], [5, 7]], (a, b) => ({ p: `Which equals the exact same as ${a} + ${b}?`, r: `${b} + ${a}`, w: `${b} - ${a}`, why: `You can add numbers in any order and get ${a + b}.` })],
  'mt_Zx1xZM-RbX': [[5, 7, 3], [[4, 8, 2], [5, 6, 4]], (a, b, c) => ({ p: `In ${a} + ${b} + ${c}, which pair makes 10?`, r: `${b} + ${c}`, w: `${a} + ${b}`, why: `${b} + ${c} makes 10, then 10 + ${a} = ${a + b + c}!` })],
  'mt_Eqk6oSbySH': [[4, 7, 6], [[3, 8, 7], [2, 9, 8]], (a, b, c) => ({ p: `Sam has ${a} red, ${b} blue, ${c} green pens. Total?`, r: `${a + b + c} pens`, w: `${a + b + c - 2} pens`, why: `Make 10 first: ${a} + ${c} = 10, plus ${b} makes ${a + b + c}.` })],
  'mt_aHAM29nidj': [[3, 3], [[3, 9], [3, 15]], (d, a) => ({ p: `Count by ${d}s: ${a}, ${a + d}, ${a + 2 * d}, ${a + 3 * d}, ___?`, r: a + 4 * d, w: a + 4 * d - 1, why: `Counting forward by ${d}s from ${a + 3 * d} gives ${a + 4 * d}.` })],
  'mt_W3VOAuFwVw': [[5, 3], [[3, 4], [4, 2]], (a, d) => ({ p: `What comes next: ${a}, ${a + d}, ${a + 2 * d}, ${a + 3 * d}, ___?`, r: a + 4 * d, w: a + 4 * d - 1, why: `The rule adds ${d} each time, so ${a + 3 * d} + ${d} = ${a + 4 * d}.` })],
  'mt_1VSfm9yiLn': [[5, 4, 3], [[6, 2, 5], [4, 7, 2]], (a, b, c) => ({ p: `Tally shows ${a} apples, ${b} pears, ${c} plums. Total fruit?`, r: `${a + b + c} fruit`, w: `${a + b} fruit`, why: `Add all categories together: ${a} + ${b} + ${c} = ${a + b + c}.` })],
  'mt_VhBH8wrFC6': [[9, 6], [[8, 5], [10, 6]], (a, b) => ({ p: `Bar graph: ${a} votes for cats, ${b} for dogs. Difference?`, r: `${a - b} more`, w: `${a + b} more`, why: `${a} - ${b} = ${a - b}, so cats got ${a - b} more votes.` })],
  'mt_hyvHv2BCwb': [[2, 4], [[2, 3], [3, 4]], (a, b) => ({ p: 'Of the same pizza, which slice is bigger?', r: `One ${PART[a]}`, w: `One ${PART[b]}`, why: 'Cutting into fewer equal shares makes each piece bigger.' })],
  'mt_cFltwUQi-d': [[3, 12], [[3, 18], [4, 12]], (d, n) => ({ p: `What is 1/${d} of ${n} strawberries?`, r: `${n / d} strawberries`, w: `${n / 2} strawberries`, why: `Sharing ${n} into ${d} equal groups gives ${n / d} in each.` })],
  'mt_Xp-rj46S2w': [[3], [[4], [5]], (d) => ({ p: `Cut a circle into ${d} equal shares. Each share is?`, r: `A ${PART[d]}`, w: d === 3 ? 'A fourth' : `A ${PART[d + 1]}`, why: `${cap(word(d))} equal shares of a whole are called ${parts(d)}.` })],
  'mt_EBYGhd8X3x': [[14, 5], [[13, 4], [12, 6]], (a, b) => ({ p: `${a} ducks swim. ${b} more join. Which equation matches?`, r: `${a} + ${b}`, w: `${a} - ${b}`, why: `${b} more joining means adding: ${a} + ${b} = ${a + b}.` })],
  'mt_f67qGDhyfi': [[9, 6], [[8, 5], [7, 9]], (a, b) => ({ p: `A ribbon is ${a} cm plus ${b} cm. How long?`, r: `${a + b} cm long`, w: `${a + b} ribbons`, why: `Match your number back to the story: ${a + b} centimetres long.` })],
  'mt_HNOPGJYiRK': [[9], [[4], [7]], (h) => ({ p: `How do we write quarter past ${h}?`, r: `${h}:15`, w: `${h}:45`, why: `Quarter past means 15 minutes past, so it is ${h}:15!` })],
  'mt_pbuhUQJjtt': [[150], [[120], [140]], (c) => ({ p: `Which amount is the same as ${money(c)}?`, r: `${c} cents`, w: `${c - 100} cents`, why: `100 cents make $1, so ${money(c)} equals ${c} cents!` })],
  'mt_AF2BeFQwfX': [[5, 3], [[4, 5], [6, 5]], (n, w) => ({ p: `Which coins make the exact same total as ${n * 10}c?`, r: `${cap(word(n))} 10c coins`, w: `${cap(word(w))} 10c coins`, why: `${cap(word(n))} 10c coins add up to ${n * 10}c: ${list(1, n).map((i) => i * 10).join(', ')}.` })],
  'mt_6J1wmCWf41': [[50, 35], [[50, 25], [50, 30]], (a, b) => ({ p: `You pay ${a}c for a ${b}c sticker. What's your change?`, r: `${a - b}c`, w: `${a - b + 10}c`, why: `${b}c + ${a - b}c = ${a}c, so you get ${a - b}c change.` })],
  'mt_0u4KLbvBa1': [[8, 7], [[6, 9], [4, 5]], (a, b) => ({ p: 'Which number is an even number?', r: a, w: b, why: `${a} splits into two equal groups of ${a / 2} with none left.`, er: keycap(a), ew: keycap(b) })],
  'mt_C9ZfT-4cgn': [[3, 5], [[2, 6], [4, 5]], (a, b) => ({ p: `Which equals the same as ${a} × ${b}?`, r: `${b} × ${a}`, w: `${b} + ${a}`, why: `Swapping numbers in multiplication gives the same answer: ${a * b}!` })],
  'mt_HhuSDxwDNM': [[5, 3], [[5, 4], [10, 3]], (a, b) => ({ p: `What is ${a} × ${b}?`, r: a * b, w: a * (b - 1), why: `Counting by ${plural(a)} ${word(b)} times gives ${list(1, b).map((i) => i * a).join(', ')}!` })],
  'mt_76SPWvdI7r': [[57], [[46], [83]], (n) => ({ p: `Which number is ${word(n)}?`, r: n, w: ones(n) * 10 + tens(n), why: `${cap(TENS[tens(n)])} means ${tens(n)} tens, and ${word(ones(n))} means ${ones(n)} ones: ${n}!` })],
  'mt_THl9GLxwoL': [[47], [[62], [85]], (n) => ({ p: `In the number ${n}, what does ${tens(n)} mean?`, r: `${tens(n)} tens`, w: `${tens(n)} ones`, why: `The first digit in ${n} shows ${tens(n)} tens, which is ${tens(n) * 10}.` })],
  'mt__t4afSyZRm': [[15, 8, 9], [[14, 6, 7], [13, 7, 5]], (a, b, w) => ({ p: `Quick! What is ${a} - ${b}?`, r: a - b, w, why: `${b} + ${a - b} = ${a}, so ${a} - ${b} = ${a - b}.` })],
  'mt_OkSJfrmFb_': [[7], [[4], [9]], (a) => ({ p: `Count by tens: ${a}, ${a + 10}, ${a + 20}, ___?`, r: a + 30, w: a + 21, why: `Adding 10 changes the tens digit, keeping ${a} ones: ${a + 30}.` })],
  'mt_DW2D1c0fKx': [[3, 9], [[2, 8], [4, 7]], (a, b) => ({ p: `For ${a} + ${b}, which order is easier to count?`, r: `${b} + ${a}`, w: `${a} + ${b}`, why: `Starting at the bigger number ${b} means fewer steps to count.` })],
  'mt_9L3NQqgqRd': [[47], [[62], [38]], (n) => {
    const [near, far] = ones(n) >= 5 ? [round(n, 10), round(n, 10) - 10] : [round(n, 10), round(n, 10) + 10];
    return { p: `On a number line, ${n} is closer to...`, r: near, w: far, why: `${n} is only ${Math.abs(n - near)} away from ${near}, but ${Math.abs(n - far)} from ${far}.` };
  }],
  'mt_Bt-iORUzdO': [[34], [[52], [46]], (n) => ({ p: `Which also equals ${n}?`, r: `${(tens(n) - 1) * 10} + ${10 + ones(n)}`, w: `${(tens(n) - 1) * 10} + ${ones(n)}`, why: `Trading 1 ten makes ${tens(n) - 1} tens and ${10 + ones(n)} ones: still ${n}!` })],
  'mt_kJGCjnuelW': [[34, 20], [[43, 30], [25, 40]], (a, b) => ({ p: `What is ${a} + ${b}?`, r: a + b, w: a + tens(b), why: `Add ${tens(b)} tens to ${tens(a)} tens: ${a} + ${b} equals ${a + b}.` })],
  'mt_kw7xmp68rU': [[56], [[34], [72]], (a) => ({ p: `What is 10 more than ${a}?`, r: a + 10, w: a + 1, why: 'Adding 10 makes the tens digit go up by 1.' })],
  'mt_glPPG-kTQY': [[38, 40], [[27, 50], [46, 30]], (a, b) => ({ p: `What is ${a} + ${b}?`, r: a + b, w: a + tens(b), why: `Adding ${tens(b)} tens to ${a} changes ${tens(a)} tens to ${tens(a + b)} tens.` })],
  'mt_fZTn0W_iZR': [[6], [[7], [8]], (a) => ({ p: `Double ${a} is ${2 * a}. So what is ${a} + ${a + 1}?`, r: 2 * a + 1, w: 2 * a + 2, why: `${a} + ${a + 1} is just one more than double ${a}: ${2 * a + 1}.` })],
  'mt_U0waNfD8PB': [[98, 104, 34], [[97, 102, 25], [89, 101, 16]], (a, b, c) => ({ p: 'Which comparison is true?', r: `${a} < ${b}`, w: `${ones(c) * 10 + tens(c)} < ${c}`, why: `${b} has 1 hundred, so ${a} is less than ${b}.` })],
  'mt_BFJ-ch_8QU': [[45, 32], [[38, 61], [57, 49]], (a, b) => ({ p: `Which sign makes ${a} cm ___ ${b} cm true?`, r: a > b ? '>' : '<', w: a > b ? '<' : '>', why: `${a} cm is ${a > b ? 'greater' : 'less'} than ${b} cm, so use ${a > b ? '>' : '<'}.` })],

  // ---------- Island 7 ----------
  'mt_cChv2j_-Da': [[83, 25], [[72, 38], [64, 27]], (a, b) => ({ p: `What is ${a} − ${b}?`, r: a - b, w: noSwap(a, b), why: `You can't take ${ones(b)} from ${ones(a)}, so swap a ten: ${a - b}.`, fact: `Check it by adding: ${a - b} + ${b} = ${a}.` })],
  'mt_19j_5AuuQI': [[50, 20], [[60, 40], [80, 30]], (a, b) => ({ p: `On a number line, ${a} − ${b} means jumping...`, r: `Back to ${a - b}`, w: `Forward to ${a + b}`, why: 'Taking away moves you back, towards smaller numbers.' })],
  'mt_TiQbi027PE': [[14, 26, 15, 15], [[12, 28, 25, 15], [13, 17, 34, 26]], (a, b, c, d) => ({ p: `What is ${a} + ${b} + ${c} + ${d}?`, r: a + b + c + d, w: a + b + c + d - 10, why: `Pair them up: ${a + b} plus ${c + d} makes ${a + b + c + d}.`, fact: `Look for pairs that make 10, like ${ones(a)} and ${ones(b)}.` })],
  'mt_3JgrHY221M': [[5, 3], [[7, 2], [4, 3]], (a, b) => ({ p: `Find the missing number: ${a} = ? − ${b}`, r: a + b, w: a - b, why: `${a + b} take away ${b} leaves ${a}, so the box is ${a + b}.`, fact: `You can check with adding: ${a} + ${b} = ${a + b}.`, er: keycap(a + b), ew: keycap(a - b) })],
  'mt_yTWxkzzoOZ': [[35, 12, 5], [[48, 15, 10], [45, 20, 5]], (a, b, c) => ({ p: `Had ${a}c, spent ${b}c, then found ${c}c. Now?`, r: `${a - b + c}c`, w: `${a - b - c}c`, why: `${a} − ${b} = ${a - b}, then finding ${c} more makes ${a - b + c}c.` })],
  'mt_IzQvs7k_sE': [[8, 8], [[8, 24], [4, 16]], (d, a) => ({ p: `Count in ${d}s: ${a}, ${a + d}, ${a + 2 * d}, what's next?`, r: a + 3 * d, w: a + 2.5 * d, why: `${a + 2 * d} + ${d} = ${a + 3 * d}. Every jump adds ${d}.` })],
  'mt_ndGqFPWyen': [[3, 4], [[2, 3], [1, 4]], (n, d) => ({ p: `What does ${n}/${d} of a pizza mean?`, r: `${n} of ${d} equal pieces`, w: `${n} eaten, ${d} left`, why: `Cut it into ${d} equal pieces, then take ${n} of them.`, fact: `The pieces must be equal sizes, or they aren't really ${parts(d)}.` })],
  'mt_YzM5goBctT': [[3], [[7], [4]], (n) => ({ p: `What is ${n} ÷ 10?`, r: `${n} tenths`, w: n * 10, why: `Dividing makes it smaller. ${n} shared into 10 is ${n}/10.` })],
  'mt_Kr3IyA6m-O': [[1, 3], [[1, 4], [2, 3]], (n, d) => ({ p: `On a 0 to 1 number line, ${n}/${d} is...`, ...(2 * n < d ? { r: 'Before the half', w: 'After the half' } : { r: 'After the half', w: 'Before the half' }), why: `${n}/${d} is ${2 * n < d ? 'smaller' : 'bigger'} than 1/2, so it sits closer to ${2 * n < d ? 0 : 1}.` })],
  'mt_a1FdAsRKOF': [[2, 2, 5], [[2, 4, 7], [3, 4, 8]], (a, b, d) => ({ p: `What is ${a}/${d} + ${b}/${d}?`, r: `${a + b}/${d}`, w: `${a + b}/${2 * d}`, why: `${cap(parts(d))} plus ${parts(d)} are still ${parts(d)}. Just add the tops.`, fact: `${d}/${d} makes one whole, so ${a + b}/${d} is just one ${PART[d]} short.` })],
  'mt_Ep7TDFuYUa': [[2], [[4], [5]], (d) => ({ p: `Which fraction lands on the same spot as 1/${d}?`, r: `2/${2 * d}`, w: `2/${d + 1}`, why: `2 ${parts(2 * d)} cover exactly ${d === 2 ? 'half' : `one ${PART[d]}`}, so they land together.`, fact: `3/${3 * d} is also the same as 1/${d}!` })],
  'mt_IfEgu0X449': [[3, 5], [[4, 6], [2, 8]], (a, b) => ({ p: `Which pizza slice is bigger: 1/${a} or 1/${b}?`, r: `1/${a}`, w: `1/${b}`, why: `Fewer people sharing means bigger slices. ${a} is fewer than ${b}.` })],
  'mt_dXq9VWm31W': [[300, 120], [[400, 150], [500, 230]], (a, b) => ({ p: `Had ${a} stickers, gave ${b} away. Which equation fits?`, r: `${a} − ${b}`, w: `${a} + ${b}`, why: `Giving away makes fewer, so take away: ${a - b} left.` })],
  'mt_5J2quSTspi': [['IX', 9, 11, 'I before X means one less than ten'], [['IV', 4, 6, 'I before V means one less than five'], ['XI', 11, 9, 'I after X means one more than ten']], (roman, r, w, how) => ({ p: `On a Roman-numeral clock, what number is ${roman}?`, r, w, why: `${how}: ${r}.`, er: clock(r), ew: clock(w) })],
  'mt_6_O6THdEDK': [[350], [[320], [260]], (c) => ({ p: `A toy costs ${money(c)}. You pay $5. Change?`, r: money(500 - c), w: money(600 - c), why: `Count up: ${money(c)} + ${money(500 - c)} = $5.` })],
  'mt_e4x3l2JeLI': [[3, 10], [[4, 12], [5, 11]], (a, b) => ({ p: `A bug goes from ${a} cm to ${b} cm. Length?`, r: `${b - a} cm`, w: `${b} cm`, why: `It doesn't start at 0, so ${b} − ${a} = ${b - a} cm.` })],
  'mt_mayItsxMUu': [[3, 12], [[4, 9], [5, 14]], (n, l) => ({ p: `A line plot has ${n} Xs above ${l} cm. Meaning?`, r: `${n} things were ${l} cm`, w: `${l} things were ${n} cm`, why: 'Each X is one thing; the number below is its length.' })],
  'mt_tVvZVWO5d6': [[3, 17], [[5, 21], [8, 20]], (a, b) => ({ p: `How many days from ${a} June to ${b} June?`, r: `${b - a} days`, w: `${b - a + 1} days`, why: `${b} − ${a} = ${b - a}. Count the jumps, not the dates.` })],
  'mt_UNzojLkNdm': [[9, 57], [[4, 56], [7, 58]], (h, m) => ({ p: `What's another way to say ${h}:${m}?`, r: `${cap(word(60 - m))} minutes to ${word(h + 1)}`, w: `${cap(word(60 - m))} minutes to ${word(h)}`, why: `${m} minutes past ${h} is just ${60 - m} minutes before ${h + 1}.`, fact: `At ${h}:${m} the hour hand is almost touching the ${h + 1}.` })],
  'mt_4emC463IyW': [[10, 15], [[8, 20], [2, 25]], (h, m) => ({ p: `A class runs from ${h}:${m} to ${h + 1}:00. How long?`, r: `${60 - m} minutes`, w: `${100 - m} minutes`, why: `An hour has 60 minutes, not 100. ${m} + ${60 - m} = 60.` })],
  'mt_xWg0lI_gG4': [[15, 8], [[17, 9], [16, 7]], (a, b) => ({ p: `A pencil is ${a} cm, a crayon ${b} cm. Difference?`, r: `${a - b} cm`, w: `${a + b} cm`, why: `Difference means take away: ${a} − ${b} = ${a - b} cm.`, fact: `Always say the unit, like '${a - b} cm longer'.` })],
  'mt_DLcEzmmj2r': [[45, 18], [[64, 28], [71, 35]], (a, b) => ({ p: `A ${a} cm rope has ${b} cm cut off. Now?`, r: `${a - b} cm`, w: `${noSwap(a, b)} cm`, why: `You can't take ${ones(b)} from ${ones(a)}, so swap a ten: ${a - b} cm.` })],
  'mt_iQYPw8bMfN': [[6, 2], [[4, 3], [3, 2]], (a, b) => ({ p: `Book $${a}, stickers $${b}. You pay $10. Change?`, r: `$${10 - a - b}`, w: `$${10 - a}`, why: `$${a} + $${b} = $${a + b}, and $10 − $${a + b} = $${10 - a - b}.` })],
  'mt_y1n0Zwhoca': [[3, 4], [[4, 5], [3, 5]], (a, b) => ({ p: `A rug is ${a} rows of ${b} unit squares. Area?`, r: `${a * b} square units`, w: `${2 * (a + b)} units`, why: `${a} rows of ${b} squares makes ${a * b} squares inside.` })],
  'mt_gtTl3R5buH': [[4, 6], [[3, 8], [5, 4]], (a, b) => ({ p: `Which story matches ${a} × ${b}?`, r: `${a} bags with ${b} each`, w: `${a} apples and ${b} more`, why: `${a} × ${b} means ${a} equal groups of ${b}. That's ${a * b}.`, fact: `${a} × ${b} and ${b} × ${a} both make ${a * b}.` })],
  'mt_iNdrM2-oJf': [[12, 3], [[15, 5], [20, 4]], (n, d) => ({ p: `What does ${n} ÷ ${d} mean?`, r: `Share ${n} into ${d} groups`, w: `Make ${n} groups of ${d}`, why: `${n} ÷ ${d} means ${n} things shared into ${d} equal groups.`, fact: `It also means: how many ${d}s fit in ${n}? ${cap(word(n / d))}!` })],
  'mt_wQ89AEXhz3': [[8, 54, 'Remember 56 = 7 × 8 as 5, 6, 7, 8!'], [[6, 48], [9, 56]], (a, w, fact = `7 × ${a} gives the same answer: ${7 * a}.`) => ({ p: `What is ${a} × 7?`, r: a * 7, w, why: `${a} fives (${a * 5}) plus ${a} twos (${a * 2}) makes ${a * 7}.`, fact })],
  'mt_2jbUekyTu4': [[100], [[250], [600]], (a) => ({ p: `Rule: add 50 each time. ${a}, ${a + 50}, ${a + 100}, then?`, r: a + 150, w: a + 105, why: `${a + 100} + 50 = ${a + 150}. Fifty is 5 tens, not 5 ones.` })],
  'mt_Zdv-b-iW5K': [[4, 28], [[5, 30], [3, 24]], (d, n) => ({ p: `How many ${d} cm pieces from a ${n} cm ribbon?`, r: `${n / d} pieces`, w: `${n - d} pieces`, why: `How many ${d}s fit in ${n}? ${n / d} × ${d} = ${n}.` })],
  'mt_aPBzD28_mT': [[362], [[745], [528]], (n) => ({ p: `In ${n}, what is the ${hundreds(n)} worth?`, r: hundreds(n) * 100, w: hundreds(n), why: `The ${hundreds(n)} is in the hundreds place, so it's ${hundreds(n) * 100}.` })],
  'mt_ewmuMMPAzP': [[450, 270], [[380, 250], [560, 180]], (a, b) => ({ p: `What is ${a} + ${b}?`, r: a + b, w: a + b - 100, why: `${a % 100} + ${b % 100} = ${(a % 100) + (b % 100)}, which makes one more hundred.` })],
  'mt_QaYfeVL-0C': [[495, 210, 785], [[595, 310, 290], [390, 505, 695]], (...c) => {
    const near = c.map((x) => round(x, 100) / 100);
    const sum = near.reduce((a, b) => a + b);
    return { p: `About how much is ${c.map(money).join(' + ')}?`, r: `About $${sum}`, w: `About $${sum - 2}`, why: `Round each one: ${near.map((x) => `$${x}`).join(' + ')} makes about $${sum}.` };
  }],
  'mt_SrrsLiJkr3': [[346, 128], [[257, 136], [438, 245]], (a, b) => ({ p: `What is ${a} + ${b} in columns?`, r: a + b, w: a + b - 10, why: `${ones(a)} + ${ones(b)} = ${ones(a) + ones(b)}, so carry the ten. That makes ${a + b}.` })],
  'mt_XuHmIn2xje': [[245, 380], [[365, 590], [425, 690]], (a, t) => {
    const h = hundreds(t - a) * 100;
    return { p: `What number is missing in ${a} + ? = ${t}?`, r: t - a, w: t - a + 10, why: `${a} + ${h} = ${a + h}, then ${t - a - h} more makes ${t}.`, fact: `Subtraction checks it: ${t} − ${a} = ${t - a}.` };
  }],
  'mt_zxST3MarI9': [[48, 19], [[57, 18], [36, 27]], (a, b) => ({ p: `For ${a} + ${b}, you add ${round(b, 10)}. Then what?`, r: `Take away ${round(b, 10) - b}`, w: `Add ${round(b, 10) - b} more`, why: `${round(b, 10)} is ${round(b, 10) - b} too many, so take ${round(b, 10) - b} back: ${a + b}.` })],
  'mt_M2v1A9OEuM': [[250], [[320], [580]], (a) => ({ p: `Count by 100s: ${a}, ${a + 100}, ${a + 200}, what's next?`, r: a + 300, w: a + 210, why: `Counting by 100s changes the hundreds digit: ${a + 200}, ${a + 300}.` })],
  'mt_FAXjFkgG6X': [[345, 200, 'hundreds', 'tens and ones'], [[462, 30, 'tens', 'hundreds and ones'], [731, 5, 'ones', 'hundreds and tens']], (a, b, place, rest) => ({ p: `What happens to ${a} when you add ${b}?`, r: `Only ${place} change`, w: 'All digits change', why: `${b} is just ${digits(b)[0]} ${place}, so ${rest} stay.`, fact: b < 100 ? `Adding 200 changes the hundreds instead: ${a} becomes ${a + 200}.` : `Adding 20 changes the tens instead: ${a} becomes ${a + 20}.` })],
  'mt_RKeheOL9uo': [[120, 30, 50], [[150, 40, 60], [240, 50, 80]], (a, b, c) => ({ p: `Had ${a} shells, found ${b}, gave ${c} away. Left?`, r: `${a + b - c} shells`, w: `${a + b + c} shells`, why: `${a} + ${b} = ${a + b}, then ${a + b} − ${c} = ${a + b - c}.`, fact: `Check backwards: ${a + b - c} + ${c} − ${b} gets you back to ${a}.` })],
  'mt_DyGBW3ZHh3': [[23, 4], [[24, 3], [17, 5]], (a, b) => ({ p: `What is ${a} × ${b}?`, r: a * b, w: a * b - 10, why: `${tens(a) * 10} × ${b} is ${tens(a) * 10 * b}, ${ones(a)} × ${b} is ${ones(a) * b}: ${a * b}.` })],
  'mt_AQcVRBddko': [[642, 624], [[358, 385], [573, 537]], (a, b) => ({ p: `Which sign makes it true: ${a} ? ${b}`, ...(a > b ? { r: '>', w: '<' } : { r: '<', w: '>' }), why: `Same hundreds, but ${Math.max(tens(a), tens(b))} tens beats ${Math.min(tens(a), tens(b))} tens. ${Math.max(a, b)} is bigger.` })],
  'mt_6oxQPNLHNv': [[250, 400], [[300, 450], [350, 200]], (a, b) => ({ p: `Pour ${a} mL and ${b} mL of juice. Total?`, r: `${a + b} mL`, w: `${Math.abs(a - b)} mL`, why: `Pouring together means adding: ${a} + ${b} = ${a + b} mL.` })],
  'mt_wE7-Gs9ENL': [[4], [[6], [5]], (s) => ({ p: `A square has ${s} cm sides. What is its perimeter?`, r: `${4 * s} cm`, w: `${2 * s} cm`, why: `Four sides of ${s} cm: 4 × ${s} = ${4 * s} cm.` })],
  'mt_F_zEAJ8VIo': [[3, 14, 2], [[2, 13, 5], [3, 12, 6]], (h, t, o) => ({ p: `${h} hundreds, ${t} tens and ${o} ones make...`, r: h * 100 + t * 10 + o, w: `${h}${t}${o}`, why: `${t} tens is ${t * 10}, so ${h * 100} + ${t * 10} + ${o} = ${h * 100 + t * 10 + o}.` })],
  'mt_izien3ZX51': [[395], [[293], [594]], (a) => ({ p: `What is 10 more than ${a}?`, r: a + 10, w: a - 90, why: `9 tens plus 1 ten is 10 tens, a new hundred: ${a + 10}.`, fact: `100 less than ${a} is ${a - 100}. Only the hundreds digit changes.` })],
  'mt_oDU_8zMZjp': [[345, 40], [[256, 30], [624, 50]], (a, b) => ({ p: `What is ${a} + ${b} in your head?`, r: a + b, w: a + tens(b), why: `${b} is ${tens(b)} tens, so only the tens digit grows: ${a + b}.`, fact: `Adding hundreds only changes the hundreds digit: ${a} + 200 = ${a + 200}.` })],
  'mt_98c2qwEF7Q': [[3, 5, 2], [[4, 2, 3], [5, 3, 4]], (h, t, o) => ({ p: `${h} $100 notes, ${t} $10 notes, ${o} $1 coins. Total?`, r: `$${h * 100 + t * 10 + o}`, w: `$${h + t + o}`, why: `${h} hundreds, ${t} tens and ${o} ones make $${h * 100 + t * 10 + o}.` })],
  'mt_VFsuftfvYM': [[637], [[482], [954]], (n) => ({ p: `Which number equals ${hundreds(n) * 100} + ${tens(n) * 10} + ${ones(n)}?`, r: n, w: hundreds(n) * 100 + ones(n) * 10 + tens(n), why: `${hundreds(n)} hundreds, ${tens(n)} tens, ${ones(n)} ones: ${n}.`, fact: `We say ${n} as ${word(n)}.` })],

  // Soroban, island 7
  'bonus_ab_02': [[2], [[3], [4]], (n) => ({ p: `Heaven bead plus ${n} Earth beads equals what?`, r: 5 + n, w: 4 + n, why: `One Heaven bead (5) plus ${n} Earth beads makes ${5 + n}.`, explain: `Mia and Zoe, pinch them together! Slide the Heaven bead down to the beam for 5. Then push ${n} bottom Earth beads up to count ${list(6, 5 + n).join(', ')}. Together they show ${5 + n}!`, abacus: [5 + n] })],
  'bonus_ab_03': [[4], [[3], [2]], (n) => ({ p: `${cap(word(n))} Earth beads pushed up, Heaven away. Value?`, r: n, w: n + 5, why: `Each Earth bead is 1, so ${word(n)} together make ${n}.`, explain: `Check the beam, Mia! The top Heaven bead is tucked up and away, so it adds zero. Below the beam, ${n} Earth beads touch the bar. Count ${list(1, n).join(', ')}—the value is ${n}!`, abacus: [n] })],
  'bonus_ab_06': [[1, '4 Earth beads'], [[2, 'Heaven + 3 Earth'], [3, '3 Earth beads']], (n, w) => ({ p: `Which beads make the number ${5 + n} on one rod?`, r: `Heaven + ${n} Earth`, w, why: `Pinch Heaven (5) and ${beads(n)} together for ${5 + n}.`, explain: `To build ${5 + n}, Mia, use a crab-pinch! Bring the Heaven bead down to the beam for 5 while pushing ${beads(n)} up for ${n}. Five plus ${n} makes ${5 + n} right away!`, abacus: [5 + n] })],
  'bonus_ab_07': [[1, 6], [[2, 7], [3, 8]], (t, o) => ({ p: `${t} ten-rod plus ${o} ones-rod shows which number?`, r: t * 10 + o, w: o * 10 + t, why: 'Tens go on the left, ones go on the right.', explain: `Read a Soroban left to right just like a book, Zoe! On the left tens rod, ${beads(t)} ${t === 1 ? 'equals' : 'equal'} ${t * 10}. On the right ones rod, Heaven plus ${o - 5} makes ${o}. So ${t * 10} + ${o} = ${t * 10 + o}!`, abacus: [t, o] })],
  'bonus_ab_08': [[2], [[3], [4]], (t) => ({ p: `${t} Earth tens plus Heaven on ones equals?`, r: t * 10 + 5, w: t * 10 + 1, why: `${cap(word(t))} tens make ${t * 10}, and Heaven on ones adds 5.`, explain: `Mia and Zoe, scan left to right! ${cap(word(t))} Earth beads up on the tens rod show ${t * 10}. One Heaven bead down on the ones rod shows 5. Put them together: ${t * 10} and 5 make ${t * 10 + 5}!`, abacus: [t, 5] })],
  'bonus_ab_18': [[3], [[4], [1]], (a) => ({ p: `Start at ${a}, add 4 with Small Friend!`, r: a + 4, w: a + 3, why: `Bring down 5 and drop 1 from ${a} to get ${a + 4}.`, explain: `Set ${beads(a)} up, Mia. ${no(4 - a, 'Earth bead')} ${4 - a === 1 ? 'is' : 'are'} left, so use +4 = +5 − 1! Pull Heaven down while pushing 1 Earth bead down. You see ${a === 1 ? 'Heaven alone' : `Heaven plus ${a - 1} Earth`}: ${a + 4}!`, abacus: [a + 4] })],
  'bonus_ab_19': [[4], [[3], [2]], (a) => ({ p: `Start at ${a}, add 3 with Small Friend 5.`, r: a + 3, w: a + 4, why: `From ${a}, add 5 and take away 2 to make ${a + 3}.`, explain: `Start with ${a === 4 ? 'all ' : ''}${a} Earth beads up, Zoe. ${no(4 - a, 'Earth bead')} ${4 - a === 1 ? 'remains' : 'remain'}, so use +3 = +5 − 2! Slide Heaven down and push 2 Earth beads down. ${heavenEarth(a + 3, 'reads')} ${a + 3}!`, abacus: [a + 3] })],
  'bonus_ab_22': [[2, 4], [[4, 4], [3, 2]], (a, b) => ({ p: `Start at ${a}, add ${b} using Small Friend 5.`, r: a + b, w: a + b - 1, why: `From ${a}, add Heaven 5 and drop ${5 - b} Earth for ${a + b}.`, explain: `Start with ${a} Earth beads up, Zoe. ${no(4 - a, 'empty Earth bead')} ${4 - a === 1 ? 'sits' : 'sit'} below, so use +${b} = +5 − ${5 - b}! Pull Heaven down and slide ${5 - b} Earth down. ${heavenEarth(a + b, 'shows')} ${a + b}!`, abacus: [a + b] })],
  'bonus_ab_20': [[6], [[7], [5]], (a) => ({ p: `Start at ${a}, take away 3 using Small Friend.`, r: a - 3, w: a - 4, why: `Lift 5 away and push 2 Earth up to reach ${a - 3}.`, explain: `Picture ${a} on one rod, Mia and Zoe: Heaven down and ${upTo(a - 5)}. ${no(a - 5, 'Earth bead')} can drop, so use −3 = −5 + 2! Lift Heaven up and push 2 Earth up: ${a - 3}!`, abacus: [a - 3] })],
  'bonus_ab_21': [[7], [[8], [6]], (a) => ({ p: `Start at ${a}, subtract 4 with Small Friend 5.`, r: a - 4, w: a - 3, why: `Lift Heaven 5 away and add 1 Earth to get ${a - 4}.`, explain: `Set ${a}, Mia: Heaven down and ${upTo(a - 5)}. You cannot drop 4 Earth beads, so use −4 = −5 + 1! Push Heaven up and slide 1 Earth bead up. ${cap(word(a - 4))} Earth beads remain: ${a - 4}!`, abacus: [a - 4] })],
  'bonus_ab_33': [[4, 3], [[4, 1], [3, 1]], (a, c) => ({ p: `Mental Anzan: ${a} + 5 − ${c} = ?`, r: a + 5 - c, w: a + 6 - c, why: `${a} plus Heaven 5 hits ${a + 5}; drop ${c} leaves ${a + 5 - c}.`, explain: `Close your eyes, Mia and Zoe, and picture the rod! Push ${a} Earth beads up for ${a}. Pull Heaven down (+5) to see ${a + 5}. Now slide ${beads(c)} down—Heaven plus ${a - c} stays: ${a + 5 - c}!`, abacus: [a + 5 - c] })],

  // ---------- Island 8 ----------
  'mt_HFRYjTb-Z5': [[487, 356], [[368, 457], [596, 278]], (a, b) => {
    const o = ones(a) + ones(b);
    const t = tens(a) + tens(b) + 1;
    const about = [round(a, 50), round(b, 50)];
    return { p: `What is ${a} + ${b}?`, r: a + b, w: a + b - 100, why: `${ones(a)}+${ones(b)}=${o}, ${tens(a)}+${tens(b)}+1=${t}, ${hundreds(a)}+${hundreds(b)}+1=${hundreds(a + b)}: so ${a + b}.`, fact: `Estimate first: about ${about[0]} + ${about[1]} = ${about[0] + about[1]}, so ${a + b} makes sense.` };
  }],
  'mt_7rJM8eWUfw': [[7, 42, 'Trick: 56 = 7 × 8 uses digits 5, 6, 7, 8 in order.'], [[7, 56], [6, 36]], (d, a, fact = `Counting back works too: ${a + 2 * d}, ${a + d}, ${a}.`) => ({ p: `Counting in ${d}s: ${a}, ${a + d}, what comes next?`, r: a + 2 * d, w: a + 2 * d - 2, why: `${a + d} plus ${d} is ${a + 2 * d}, which is ${d} × ${a / d + 2}.`, fact })],
  'mt_r8XnXwRA6g': [[5, 6, 4], [[10, 7, 4], [5, 8, 5]], (s, a, b) => ({ p: `Each square = ${s} pets. Dogs ${a}, cats ${b}. Difference?`, r: `${(a - b) * s} more dogs`, w: `${a - b} more dogs`, why: `${a - b} more squares, and each square is ${s} pets: ${(a - b) * s}.` })],
  'mt_09sySPqM9Z': [[4, 3, 3, 4], [[3, 2, 2, 3], [3, 4, 4, 3]], (n, d, wn, wd) => ({ p: `Which sum equals ${n}/${d}?`, r: Array(n).fill(`1/${d}`).join('+'), w: Array(wn).fill(`1/${wd}`).join('+'), why: `${n}/${d} means ${word(n)} lots of one ${PART[d]} added together.`, fact: `${n}/${d} is ${n > d ? 'more' : 'less'} than one whole, because ${word(d)} ${parts(d)} make 1.` })],
  'mt_AYzE1EAvI0': [[3], [[4], [6]], (n) => ({ p: `Which fraction equals the whole number ${n}?`, r: `${2 * n}/2`, w: `${2 * n}/${n}`, why: `${2 * n} halves make ${n} wholes, so ${2 * n}/2 = ${n}.` })],
  'mt_CBHwluE6Lp': [[7, 3, 8], [[5, 4, 6], [4, 3, 5]], (a, b, d) => ({ p: `What is ${a}/${d} + ${b}/${d}?`, r: `${a + b}/${d}`, w: `${a + b}/${2 * d}`, why: `${cap(parts(d))} stay ${parts(d)}: ${a} + ${b} = ${a + b} ${parts(d)}.`, fact: `${a + b}/${d} is more than one whole: it equals 1 and ${a + b - d}/${d}.` })],
  'mt_3y7xKP9MjU': [[24, 3, 8], [[30, 5, 6], [20, 2, 5]], (n, a, d) => ({ p: `${n} sweets, ${a}/${d} are red. How many red?`, r: `${(n / d) * a} sweets`, w: `${n / a} sweets`, why: `${n} ÷ ${d} = ${n / d}, then ${n / d} × ${a} = ${(n / d) * a}.` })],
  'mt_doX1BhmFgk': [[0], [[1], [2]], (t) => ({ p: `Count in hundredths: 0.${t}8, 0.${t}9, what's next?`, r: `0.${t + 1}0`, w: `0.${t || '0'}10`, why: t === 0 ? 'Ten hundredths make one tenth, written 0.10 or 0.1.' : `Ten hundredths make one more tenth, written 0.${t + 1}0 or 0.${t + 1}.` })],
  'mt_HnKbuCliNS': [[2, 3, 5], [[3, 5, 8], [4, 7, 9]], (n, a, b) => ({ p: `Which is bigger: ${n}/${b} or ${n}/${a}?`, r: `${n}/${a}`, w: `${n}/${b}`, why: `${cap(parts(a))} are bigger pieces than ${parts(b)}, so ${n}/${a} is more.` })],
  'mt_W17Kbwm0-u': [[5, 7], [[3, 4], [8, 6]], (w, h) => ({ p: `In ${w}.0${h}, what is the ${h} worth?`, r: `${h} hundredths`, w: `${h} tenths`, why: `The 0 holds the tenths, so ${h} sits in hundredths.` })],
  'mt_TqDq6jyOmL': [[6], [[4], [8]], (n) => ({ p: `How is ${n}/100 written as a decimal?`, r: `0.0${n}`, w: `0.${n}`, why: `${n} hundredths needs a 0 in the tenths place: 0.0${n}.`, fact: `0.${n} is ${word(n)} tenths, which is ten times bigger than 0.0${n}.` })],
  'mt_DRlbMok2lT': [[1, 4, '0.4', '1/2 = 0.5 and 3/4 = 0.75; quarters are just 25 hundredths.'], [[1, 5, '0.5'], [3, 4, '0.34']], (n, d, w, fact = '1/2 = 0.5 and 1/4 = 0.25 are handy ones to remember too.') => ({ p: `Which decimal equals ${n}/${d}?`, r: String(n / d), w, why: `${cap(word(n))} ${n > 1 ? parts(d) : PART[d]} of 100 is ${(100 * n) / d}, so ${n}/${d} = ${n / d}.`, fact })],
  'mt_Fl7b8q9pI1': [[8], [[6], [3]], (n) => ({ p: `Round ${n}.5 to the nearest whole number.`, r: n + 1, w: n, why: `Halfway (5 tenths) rounds up, so ${n}.5 becomes ${n + 1}.` })],
  'mt_IegHBHERVa': [[6, 9, 1], [[4, 7, 3], [8, 5, 2]], (w, a, b) => ({ p: 'Which of these decimals is larger?', r: `${w}.${a}${b}`, w: `${w}.${b}${a}`, why: `Compare tenths first: ${a} tenths beats ${b} tenth${b === 1 ? '' : 's'}.` })],
  'mt_kDMKJ5Ztt6': [[4], [[7], [3]], (n) => ({ p: `What is ${n} ÷ 100?`, r: `0.0${n}`, w: `0.${n}`, why: `Dividing by 100 moves digits two places right: 0.0${n}.` })],
  'mt_wB-GBDkoNr': [[320], [[240], [360]], (c) => ({ p: `What is one quarter of ${money(c)}?`, r: `${c / 4} cents`, w: `${c / 40} cents`, why: `${money(c)} is ${c} cents, and ${c} ÷ 4 = ${c / 4} cents.` })],
  'mt_hR2Y7NhMSY': [[2], [[3], [4]], (n) => ({ p: `Dot is ${n} squares left of mirror. Reflection goes?`, r: `${n} squares right`, w: `${2 * n} squares right`, why: 'A reflection is the same distance from the mirror line.' })],
  'mt_jBQS-CicNn': [[4, 2], [[3, 5], [6, 2]], (x, y) => ({ p: `Point (${x}, ${y}): how far along the x-axis?`, r: `${x} squares`, w: `${y} squares`, why: 'The first number in a pair is always along the x-axis.' })],
  'mt_i5_HnoFOYw': [[1, 1, 4, 5], [[1, 2, 5, 4], [2, 1, 3, 6]], (a, b, c, d) => ({ p: `Rectangle corners: (${a},${b}), (${a},${c}), (${d},${c}). Fourth corner?`, r: `(${d}, ${b})`, w: `(${c}, ${b})`, why: `It's straight below (${d},${c}) and level with (${a},${b}).` })],
  'mt__Itf4aQZUj': [[34], [[57], [82]], (n) => ({ p: `What is ${n} × 10?`, r: num(n * 10), w: num(n * 100), why: `Times 10 moves each digit one place left: ${n * 10}.`, fact: `Times 100 moves digits two places left: ${n} × 100 = ${num(n * 100)}.` })],
  'mt_a3dov8CZkq': [[6], [[7], [4]], (n) => ({ p: `If ${n}×10=${n * 10}, then ${n}×8 is ${n * 10} minus?`, r: n * 2, w: 2, why: `Two fewer ${plural(n)}, so take away ${n} × 2 = ${n * 2}.` })],
  'mt_mywsN77hGZ': [[7, 9], [[6, 8], [5, 9]], (a, b) => ({ p: `A tile is ${a} cm by ${b} cm. Area?`, r: `${a * b} cm²`, w: `${a * b} cm`, why: 'Area is measured in square units, so write cm².' })],
  'mt_d8al9JcajP': [[150], [[130], [140]], (s) => ({ p: `${s} seconds is how long?`, r: `2 min ${s - 120} sec`, w: `1 min ${s - 100} sec`, why: `A minute is 60 seconds: ${s} = 60 + 60 + ${s - 120}.` })],
  'mt_Cqm8iy48UI': [[585, 35], [[530, 25], [160, 45]], (from, d) => {
    const toHour = 60 - (from % 60);
    const [a, b] = [from, from + d].map((x) => Math.floor(x / 60) * 100 + (x % 60));
    return { p: `Bus leaves ${time(from)}, arrives ${time(from + d)}. How long?`, r: `${d} minutes`, w: `${b - a} minutes`, why: `${time(from)} to ${time(from + toHour)} is ${toHour} minutes, plus ${d - toHour} makes ${d}.` };
  }],
  'mt_ghK1mnEstc': [[2], [[5], [7]], (n) => ({ p: `On a ruler, what's halfway between ${n} and ${n}½?`, r: `${n}¼`, w: `${n}¾`, why: `Half of a half is a quarter, so the middle is ${n}¼.` })],
  'mt_GzcJEVkNRn': [[8, 5], [[7, 4], [9, 6]], (a, b) => ({ p: `A garden is ${a} m by ${b} m. Area?`, r: `${a * b} m²`, w: `${2 * (a + b)} m²`, why: `Area is length times width: ${a} × ${b} = ${a * b} square metres.`, fact: `${2 * (a + b)} m would be the fence around it—that's the perimeter.` })],
  'mt_aivrWs6jrS': [[6], [[5], [8]], (n) => ({ p: 'Which fraction is equal to one half?', r: `${n}/${2 * n}`, w: `${n}/${2 * n - 2}`, why: `${n} is half of ${2 * n}, so ${n}/${2 * n} is one half.` })],
  'mt_K3R0yaHVcx': [[6, 8], [[5, 7], [4, 9]], (a, b) => ({ p: `A floor has ${a} rows of ${b} tiles. Which matches?`, r: `${a} × ${b} = ${a * b}`, w: `${a} + ${b} = ${a + b}`, why: 'Equal rows make an array, so multiply rows by tiles.' })],
  'mt_AQo4u7O4sM': [[5, 7, 3], [[4, 6, 5], [6, 8, 2]], (a, b, c) => ({ p: `Which equals ${a} × (${b} + ${c})?`, r: `${a}×${b} + ${a}×${c}`, w: `${a}×${b} + ${c}`, why: `Both parts get multiplied by ${a}: ${a * b} + ${a * c} = ${a * (b + c)}.` })],
  'mt_3VmBdlAeOZ': [[5, 1, 2, '1/5'], [[2, 1, 5, '1/2'], [4, 2, 5, '1/4']], (t, n, d, w) => ({ p: `Which fraction is the same as 0.${t}?`, r: `${n}/${d}`, w, why: `0.${t} means ${t} tenths, and ${t} tenths is ${d === 2 ? 'one half' : `${word(n)} ${n > 1 ? parts(d) : PART[d]}`}.` })],
  'mt_eMtV6tBSJm': [[3, 5, 2, 4], [[4, 6, 3, 2], [5, 4, 2, 3]], (a, b, c, d) => ({ p: `L-shaped room: ${a} m×${b} m plus ${c} m×${d} m. Area?`, r: `${a * b + c * d} m²`, w: `${a + b + c + d} m²`, why: `${a * b} m² plus ${c * d} m² makes ${a * b + c * d} m² altogether.` })],
  'mt_IL86kadLSS': [[605, 45], [[670, 30], [555, 40]], (end, d) => ({ p: `Show ends ${time(end)} am, lasted ${d} minutes. Start time?`, r: `${time(end - d)} am`, w: `${time(end + d)} am`, why: `Count back ${d} minutes from the finish to find the start.` })],
  'mt_mFJ-2ZF6Tk': [[1500, 1200], [[1300, 1600], [2500, 2300]], (kg, g) => ({ p: 'Which is heavier?', ...(kg > g ? { r: `${kg / 1000} kg`, w: `${num(g)} g` } : { r: `${num(g)} g`, w: `${kg / 1000} kg` }), why: `${kg / 1000} kg is ${num(kg)} g, which is ${kg > g ? 'more' : 'less'} than ${num(g)} g.` })],
  'mt_NSC3LT_-ch': [[1], [[3], [5]], (l) => ({ p: `A ${l}-litre jug is half full. How much water?`, r: `${num(l * 500)} mL`, w: `${l} litre${l > 1 ? 's' : ''}`, why: `Half of ${l} litre${l > 1 ? 's' : ''} (${num(l * 1000)} mL) is ${num(l * 500)} mL.` })],
  'mt_WfrE_4r-kY': [['20'], [['45'], ['05']], (m) => ({ p: `What is 12:${m} a.m. in 24-hour time?`, r: `00:${m}`, w: `12:${m}`, why: 'Just after midnight, 24-hour time starts again at 00.', fact: `12:${m} p.m. stays 12:${m}, and 7:30 p.m. becomes 19:30.` })],
  'mt_WtcFrxGOgw': [[30, 24], [[40, 31], [35, 28]], (p, s) => ({ p: `Pentagon perimeter ${p} cm. Four sides total ${s} cm. Missing?`, r: `${p - s} cm`, w: `${p + s} cm`, why: `Take the known sides away: ${p} − ${s} = ${p - s} cm.` })],
  'mt_SmghasIvbT': [[3, 4], [[3, 5], [2, 7]], (n, c) => ({ p: `${n} pies cost $${c} each. Change from $20?`, r: `$${20 - n * c}`, w: `$${n * c}`, why: `${n} pies cost $${n * c}, and $20 take away $${n * c} is $${20 - n * c}.` })],
  'mt_eiB3-6pu6a': [[48, 8], [[35, 7], [54, 9]], (a, l) => ({ p: `Room area ${a} m², length ${l} m. Width?`, r: `${a / l} m`, w: `${a - l} m`, why: `Width times ${l} must make ${a}, and ${a / l} × ${l} = ${a}.`, fact: `A ${a / l} m by ${l} m room has a perimeter of ${2 * (a / l + l)} m.` })],
  'mt_GDG9_SZmsO': [[42, 6], [[56, 8], [45, 9]], (n, d) => ({ p: `Which fact helps solve ${n} ÷ ${d}?`, r: `${d} × ${n / d} = ${n}`, w: `${n} − ${d} = ${n - d}`, why: `${d} × ${n / d} = ${n}, so ${n} ÷ ${d} is ${n / d}.` })],
  'mt_K5jM7vlVhA': [[7, 8, 54, 'Remember 5, 6, 7, 8: 56 = 7 × 8.'], [[6, 9, 48], [8, 9, 64]], (a, b, w, why = `${b} × ${a - 1} = ${b * (a - 1)}, and one more ${word(b)} makes ${a * b}.`) => ({ p: `Quick! What is ${a} × ${b}?`, r: a * b, w, why })],
  'mt_18fK9sQdIz': [[47, 6], [[38, 4], [56, 7]], (a, b) => ({ p: `Use short multiplication: ${a} × ${b} = ?`, r: a * b, w: tens(a) * b * 10 + ones(ones(a) * b), why: `${tens(a) * 10} × ${b} = ${tens(a) * 10 * b}, ${ones(a)} × ${b} = ${ones(a) * b}, total ${a * b}.`, fact: `Estimate to check: ${round(a, 10)} × ${b} = ${round(a, 10) * b}, close to ${a * b}.` })],
  'mt_Lb2ZnMdkYR': [[8, 7], [[6, 8], [9, 7]], (a, b) => ({ p: `${a} × ${b} = ${a} × 5 + what?`, r: `${a} × ${b - 5}`, w: b - 5, why: `Split ${b} into 5 and ${b - 5}; both parts get times ${a}.` })],
  'mt_AR-K72OIIO': [[3, 4], [[4, 5], [3, 6]], (a, b) => ({ p: `${a} breads, ${b} fillings. How many different sandwiches?`, r: a * b, w: a + b, why: `Each bread goes with ${b} fillings: ${a} × ${b} = ${a * b}.`, fact: `Add 2 drink choices and there are ${2 * a * b} different lunch combos!` })],
  'mt_nZkL5-XjRX': [[4, 9, "36 also pairs with itself: 6 × 6 = 36. It's a square number!"], [[5, 9], [4, 7]], (a, b, fact = `Every number also pairs with 1: 1 × ${a * b} = ${a * b}.`) => ({ p: `Which is a factor pair of ${a * b}?`, r: `${a} and ${b}`, w: `${a} and ${b - 1}`, why: `${a} × ${b} = ${a * b} exactly; ${a} × ${b - 1} is only ${a * (b - 1)}.`, fact })],
  'mt_U4cIBXVug4': [[8, 3], [[7, 3], [9, 4]], (n, k) => ({ p: `Tom has ${n} stickers; Sara, ${k} times as many. Sara?`, r: `${n * k} stickers`, w: `${n + k} stickers`, why: `${k} times as many means ${n} × ${k}, which is ${n * k}.`, fact: `'${k} more' means add ${k}, but '${k} times as many' means multiply.` })],
  'mt_zQfWqImxva': [[5], [[9], [13]], (a) => {
    const m = (a + 1) / 2;
    const rest = [];
    for (let x = m + 1; x !== 1; ) rest.push((x = x % 2 ? x + 1 : x / 2));
    return { p: `Even? Halve it. Odd? Add 1. After ${a}, ${a + 1}, ${m}?`, r: m + 1, w: m / 2, why: `${m} is odd, so add 1 to get ${m + 1}.`, fact: `Keep going: ${[m + 1, ...rest].join(', ')}. The flowchart stops when it reaches 1.` };
  }],
  'mt_A-FyLLLLzy': [[1, 3], [[2, 5], [5, 2]], (a, d) => {
    const odd = a % 2 === 1;
    const flips = odd ? 'Odd, even, odd, even' : 'Even, odd, even, odd';
    const same = odd ? 'Always odd' : 'Always even';
    return { p: `Start at ${a}, add ${d} each time. The pattern?`, ...(d % 2 ? { r: flips, w: same } : { r: same, w: flips }), why: `${list(0, 3).map((i) => a + i * d).join(', ')}: adding ${d} ${d % 2 ? 'flips odd and even' : `keeps them all ${odd ? 'odd' : 'even'}`}.` };
  }],
  'mt_jY7uf0Cb7o': [[7345], [[4826], [6517]], (n) => ({ p: `In ${num(n)}, what is the ${hundreds(n)} worth?`, r: hundreds(n) * 100, w: num(hundreds(n) * 1000), why: `The ${hundreds(n)} is in the hundreds place, so it's worth ${hundreds(n) * 100}.`, fact: `In ${num(n)}, the ${digits(n)[0]} is worth ${num(digits(n)[0] * 1000)}—${word(digits(n)[0])} thousands.` })],
  'mt_mpS-JK_p_m': [[4002, 1357], [[5003, 2468], [6001, 3274]], (a, b) => ({ p: `What is ${num(a)} − ${num(b)}?`, r: num(a - b), w: num(noSwap(a, b)), why: 'Exchange from the thousands across the zeros, then subtract each column.', fact: `Check subtraction by adding: ${num(a - b)} + ${num(b)} = ${num(a)}.` })],
  'mt_CDa5AVakLE': [[32, 9, 14], [[28, 9, 15], [41, 13, 8]], (a, b, c) => ({ p: `${a} on a bus. ${b} off, ${c} on. How many?`, r: `${a - b + c} people`, w: `${a + b + c} people`, why: `${a} take away ${b} is ${a - b}, then add ${c} makes ${a - b + c}.` })],
  'mt_ish_uH8vZe': [[83, 5], [[62, 7], [48, 6]], (a, b) => ({ p: `Calculator shows ${a} × ${b} = ${num(a * b * 10)}. Is that right?`, r: `No, about ${round(a, 10) * b}`, w: "Yes, that's right", why: `${a} is near ${round(a, 10)}, and ${round(a, 10)} × ${b} is only ${round(a, 10) * b}.`, fact: `The real answer is ${a * b}—always check a calculator with an estimate.` })],
  'mt_pjfmCMMPjO': [[358, 0], [[472, 1], [906, 0]], (n, k) => ({ p: `What is ${n} × ${k}?`, r: n * k, w: k ? 1 : n, why: k ? 'One group of any number is just that number.' : 'Zero groups of anything is always zero.', fact: k ? `Times 0 is different: ${n} × 0 = 0.` : `Times 1 keeps a number the same: ${n} × 1 = ${n}.` })],
  'mt_9XVFje6Tyr': [[4562], [[7381], [5946]], (n) => ({ p: `What is 1,000 less than ${num(n)}?`, r: num(n - 1000), w: num(n - 100), why: `Only the thousands digit changes: ${digits(n)[0]} thousands becomes ${digits(n)[0] - 1}.` })],
  'mt_lC_Q5mSL_I': [[3, 4, 5], [[6, 2, 8], [4, 7, 3]], (t, h, o) => ({ p: `Which is ${num(t * 1000)} + ${h * 100} + ${o}?`, r: num(t * 1000 + h * 100 + o), w: num(t * 1000 + h * 100 + o * 10), why: 'There are no tens, so a zero holds the tens place.' })],
  'mt_MewIRdzpzz': [['X', 10, 'L', 50], [['X', 10, 'C', 100], ['C', 100, 'D', 500]], (s, sv, l, lv) => ({ p: `What number is the Roman numeral ${s}${l}?`, r: lv - sv, w: lv + sv, why: `${s} before ${l} means ${sv} less than ${lv}, so it's ${lv - sv}.` })],
  'mt_MHaiUd2FLA': [[6204, 6099], [[4310, 4098], [8503, 8297]], (a, b) => ({ p: 'Which number is greater?', r: num(a), w: num(b), why: `Same thousands, then ${hundreds(a)} hundreds beats ${hundreds(b)} hundreds.`, fact: `The < sign points to the smaller number: ${num(b)} < ${num(a)}.` })],
  'mt_NLSfvB9vUl': [[4367], [[5283], [2848]], (n) => {
    const up = ones(n) >= 5;
    return { p: `Round ${num(n)} to the nearest ten.`, r: num(round(n, 10)), w: num(round(n, 10) + (up ? -10 : 10)), why: `${ones(n)} ones is ${up ? '5 or more, so we round up' : 'less than 5, so we round down'}.`, fact: `${num(n)} rounded to the nearest thousand is ${num(round(n, 1000))}.` };
  }],
  'mt_anAe11HAEH': [[4, 3, 5], [[3, 5, 6], [5, 2, 7]], (a, b, n) => ({ p: `${a} × n + ${b} = ${a * n + b}. What is n?`, r: `n = ${n}`, w: `n = ${a * n}`, why: `${a * n + b} minus ${b} is ${a * n}; ${a * n} divided by ${a} is ${n}.`, fact: `Check by putting it back: ${a} × ${n} + ${b} = ${a * n + b}.` })],
  'mt__sMrmOv3bx': [[4560], [[7640], [3280]], (n) => {
    const up = round(n, 1000) > n;
    const half = Math.floor(n / 1000) * 1000 + 500;
    return { p: `A town has ${num(n)} people. Round to nearest thousand.`, r: num(round(n, 1000)), w: num(round(n, 1000) + (up ? -1000 : 1000)), why: `${num(n)} is ${up ? 'past' : 'below'} ${num(half)}, so it rounds ${up ? 'up' : 'down'} to ${num(round(n, 1000))}.` };
  }],
  'mt_vXRzMbiPff': [[2, 5], [[3, 7], [1, 6]], (t, d) => ({ p: `It's ${t}°C in Canberra. It drops ${d} degrees. Now?`, r: `−${d - t}°C`, w: `${d - t}°C`, why: `Count down past zero: ${list(t - 1, t - d).map((x) => String(x).replace('-', '−')).join(', ')}.` })],
  'mt_J4j7d3iAfg': [[60, 'getting 8 or 13 sixes'], [[30], [120]], (n, some = 'a few more or a few less') => ({ p: `Roll a die ${n} times. About how many sixes?`, r: `About ${n / 6}`, w: `About ${n / 2}`, why: 'A six is 1 of 6 faces: about 1 roll in 6.', fact: `Real results wobble—${some} is normal too.` })],
  'mt_UcGn2hjhYU': [[3, 1, 5], [[4, 1, 6], [5, 2, 7]], (a, b, n) => ({ p: 'Which bag makes picking red most likely?', r: `${a} red, ${b} blue`, w: `${n} red, ${n} blue`, why: `${a} of ${a + b} counters are red there; the other is half.`, fact: `${n} red and ${n} blue is an even chance, like flipping a coin.` })],

  // Soroban, island 8
  'bonus_ab_09': [[3], [[2], [4]], (n) => ({ p: `Heaven on tens plus ${n} Earth on ones?`, r: 50 + n, w: n * 10 + 5, why: `Heaven on tens is 50; ${word(n)} ones beads add ${n}.`, explain: `Careful with place value, Zoe! On the tens rod, the Heaven bead is worth five tens, which is 50. On the ones rod, ${n} Earth beads count as ${n}. Slide them together: ${50 + n}!`, abacus: [5, n] })],
  'bonus_ab_10': [[8], [[7], [9]], (t) => ({ p: `Tens shows ${t}, ones rod is empty. Value?`, r: t * 10, w: t, why: 'An empty ones rod is 0, holding the tens place.', explain: `Mia, never skip an empty rod! The tens rod shows Heaven (5) plus ${t - 5} Earth beads, making ${t} tens—that is ${t * 10}. The empty ones rod means 0 ones, so the answer is ${t * 10}!`, abacus: [t, 0] })],
  'bonus_ab_11': [[4], [[3], [2]], (n) => ({ p: `Tens has all beads; ones has ${n} Earth. Value?`, r: 90 + n, w: n * 10 + 9, why: `All beads on tens make 90; ${word(n)} Earth add ${n}.`, explain: `Mia and Zoe, read the left rod first! All beads touching the beam on tens equals 9 tens, or 90. ${cap(word(n))} Earth beads pushed up on ones equals ${n}. Together they show ${90 + n}!`, abacus: [9, n] })],
  'bonus_ab_12': [[2, 7], [[4, 8], [3, 6]], (h, o) => ({ p: `Hundreds: ${h}, tens: 0, ones: ${o}. What number?`, r: h * 100 + o, w: h * 10 + o, why: `Keep the zero tens rod so ${h} stays ${word(h)} hundred.`, explain: `Big number alert, Zoe! The hundreds rod shows ${h} Earth beads for ${h * 100}. The empty tens rod writes a 0 in the middle. The ones rod shows Heaven plus ${o - 5} for ${o}—giving ${h * 100 + o}!`, abacus: [h, 0, o] })],
  'bonus_ab_27': [[26], [[17], [38]], (a) => ({ p: `Soroban shows ${a}. Add 9 using Big Friend!`, r: a + 9, w: a + 8, why: `Add 1 ten for ${a + 10}, then drop 1 one for ${a + 9}.`, explain: `Start at ${a}, Mia: ${tens(a)} on tens, ${ones(a)} on ones. Use +9 = +10 − 1! Push 1 Earth bead up on tens to make ${a + 10}. Then slide 1 Earth bead down on ones: ${a + 9}!`, abacus: digits(a + 9) })],
  'bonus_ab_28': [[32], [[41], [26]], (a) => ({ p: `Start at ${a}. Subtract 8 with Big Friend 10!`, r: a - 8, w: a - 6, why: `Take 1 ten to get ${a - 10}, then add 2 for ${a - 8}.`, explain: `Set ${a}, Zoe: ${tens(a)} on tens, ${ones(a)} on ones. Use −8 = −10 + 2! Slide 1 Earth bead down on tens to leave ${a - 10}. Then push 2 Earth beads up on ones: ${a - 8}!`, abacus: digits(a - 8) })],
  'bonus_ab_29': [[18], [[28], [19]], (a) => ({ p: `Beads show ${a}. Add 7 with Big Friend 10!`, r: a + 7, w: a + 6, why: `Add 1 ten to get ${a + 10}, then take 3 for ${a + 7}.`, explain: `Mia and Zoe, start at ${a}: ${tens(a)} on tens, ${ones(a)} on ones. Use +7 = +10 − 3! Push 1 Earth bead up on tens for ${a + 10}. Slide 3 Earth beads down on ones: ${a + 7}!`, abacus: digits(a + 7) })],
  'bonus_ab_30': [[45, 8], [[46, 8], [45, 7]], (a, b) => ({ p: `Beads show ${a}. Add ${b} using Soroban Friends!`, r: a + b, w: a + b - 1, why: `Add 10 to make ${a + 10}, then drop ${10 - b} for ${a + b}.`, explain: `Awesome combo, Mia! From ${a}, use +${b} = +10 − ${10 - b}. On tens, +1 uses Small Friend (+5 − 4) to make ${a + 10}. On ones, −${10 - b} uses Small Friend (−5 + ${b - 5}) to reach ${a + b}!`, abacus: digits(a + b) })],
  'bonus_ab_31': [[51], [[52], [53]], (a) => ({ p: `Start at ${a}. Subtract 9 on the Soroban!`, r: a - 9, w: a - 10, why: `Take 10 to reach ${a - 10}, then add 1 for ${a - 9}.`, explain: `Zoe, set ${a}: Heaven on tens, ${ones(a)} Earth on ones. Use −9 = −10 + 1! On tens, −1 uses Small Friend (−5 + 4) to make ${a - 10}. Then push 1 Earth up on ones: ${a - 9}!`, abacus: digits(a - 9) })],
  'bonus_ab_32': [[29], [[19], [39]], (a) => ({ p: `Start at ${a}. Add 6 using Big Friend 10!`, r: a + 6, w: a + 5, why: `Add 1 ten for ${a + 10}, then drop 4 ones for ${a + 6}.`, explain: `Mia and Zoe, 6's Big Friend is 4! From ${a}, use +6 = +10 − 4. Push 1 Earth bead up on tens for ${a + 10}, then slide all 4 Earth beads down on ones: ${a + 6}!`, abacus: digits(a + 6) })],
  'bonus_ab_34': [[7, 6, 4], [[9, 4, 5], [8, 6, 7]], (a, b, c) => {
    const [up, over] = [10 - a, a + b - 10];
    return { p: `Mental Anzan: ${a} + ${b} − ${c} = ?`, r: a + b - c, w: a + b - c - 1, why: `${a} + ${b} is ${a + b}, then ${a + b} − ${c} leaves ${a + b - c}.`, explain: `Mia, picture ${a} first. Split ${b} into ${up} and ${over}: ${a} plus ${up} hits 10, plus ${over} makes ${a + b}. Now drop ${c} in two hops: ${a + b} minus ${over} is 10, minus ${c - over} leaves ${a + b - c}!`, abacus: [a + b - c] };
  }],
  'bonus_ab_35': [[9, 8], [[9, 7], [9, 9]], (a, b) => ({ p: `Mental Anzan! Picture: ${a} + ${b} − 5 = ?`, r: a + b - 5, w: a + b - 4, why: `${a} + ${b} makes ${a + b}; drop Heaven 5 leaves ${a + b - 5}.`, explain: `Zoe, picture ${a} on your mind Soroban! Add ${b} with Big Friend (+10 − ${10 - b}) to jump to ${a + b}. Now lift the Heaven bead (5) off the ones rod: ${ones(a + b)} minus 5 leaves ${ones(a + b) - 5}—so ${a + b - 5}!`, abacus: digits(a + b - 5) })],
  'bonus_ab_36': [[25, 14], [[35, 12], [15, 24]], (a, b) => ({ p: `Rapid mental math: ${a} + ${a} + ${b} = ?`, r: 2 * a + b, w: 2 * a + b - 10, why: `Two ${a}s make ${2 * a}, then add ${b} for ${2 * a + b}.`, explain: `Mia and Zoe, spot friendly pairs first! Two ${a}s snap together into ${2 * a}—${a === 25 ? 'just a Heaven bead' : `${rod((2 * a) / 10)}`} on tens. Now push ${tens(b)} ten${tens(b) > 1 ? 's' : ''} and ${ones(b)} ones onto your mind Soroban: ${2 * a} + ${b} = ${2 * a + b}!`, abacus: digits(2 * a + b) })],
  'bonus_ab_37': [[16], [[27], [34]], (a) => ({ p: `Fast mental trick: 99 + ${a} = ?`, r: 99 + a, w: 100 + a, why: `Add 100 to ${a} for ${100 + a}, then subtract 1.`, explain: `Mia, 99 is only 1 away from 100! Add 100 to ${a} first to leap straight to ${100 + a}. Then take back that 1 extra bead on the ones rod—landing neatly on ${99 + a}!`, abacus: digits(99 + a) })],
  'bonus_ab_38': [[6], [[8], [9]], (a) => ({ p: `Mental Soroban trick: ${a} × 7 = ?`, r: a * 7, w: a * 8, why: `Split 7 into 5 + 2: ${a * 5} plus ${a * 2} equals ${a * 7}.`, explain: `Zoe, break 7 into 5 and 2! First multiply ${a} × 5 = ${a * 5}. Next multiply ${a} × 2 = ${a * 2}. Picture ${a * 5} on your Soroban, then add 1 ten and ${ones(a * 2)} ones to reach ${a * 7}!`, abacus: digits(a * 7) })],
  'bonus_ab_39': [[6, 9], [[7, 9], [6, 8]], (d, q) => ({ p: `Quick Anzan division: ${d * q} ÷ ${d} = ?`, r: q, w: q - 1, why: `Since ${d} × ${q} = ${d * q}, ${d * q} divided by ${d} is ${q}.`, explain: `Mia and Zoe, flip division into a multiplication clue! Ask: ${d} times what equals ${d * q}? You know ${d} × 10 = ${d * 10}, and ${d * q} is just ${q === 9 ? `one ${d}` : `two ${d}s`} less—so the answer is ${q}!`, abacus: [q] })],
  'bonus_ab_40': [[36], [[47], [28]], (n) => ({ p: `Speedy mental math: What is Double ${n}?`, r: 2 * n, w: 2 * n - 10, why: `Double ${tens(n) * 10} is ${tens(n) * 20}; double ${ones(n)} is ${ones(n) * 2}; total ${2 * n}.`, explain: `Zoe, split ${n} into tens and ones! Double ${tens(n) * 10} makes ${tens(n) * 20}, and double ${ones(n)} makes ${ones(n) * 2}. Put ${tens(n) * 20} on your mind Soroban, then add 1 ten and ${ones(ones(n) * 2)} ones to jump to ${2 * n}!`, abacus: digits(2 * n) })],

  // ---------- Island 9 ----------
  'mt_qwFJvRRucu': [[1, 2, 2, 2, 9], [[1, 3, 4, 6, 11], [2, 3, 3, 4, 13]], (...n) => ({ p: `What is the median of ${n.join(', ')}?`, r: n[2], w: n.reduce((a, b) => a + b) / 5, why: `Order them: ${n.join(', ')}. The middle value is ${n[2]}.` })],
  'mt_Yw1_4Nfsql': [[34567, 28945], [[46378, 27856], [52649, 18573]], (a, b) => ({ p: `Use columns: ${num(a)} + ${num(b)} = ?`, r: num(a + b), w: num(a + b - 1000), why: 'Carry 1 every time a column adds to 10 or more.' })],
  'mt_RX7PZgjX9q': [[12, 30, 10], [[14, 35, 12], [16, 40, 15]], (a, n, b) => ({ p: 'Soccer fans per class. Where is soccer more popular?', r: `${b} out of ${2 * b}`, w: `${a} out of ${n}`, why: `${b} of ${2 * b} is half; ${a} of ${n} is less than half.` })],
  'mt_talf-sLn9a': [[4, 7, 5, 2], [[3, 9, 6, 1], [2, 8, 7, 4]], (a, b, s, l) => ({ p: `Key ${a}|${b} = ${a}${b}. What does ${s}|${l} show?`, r: `${s}${l}`, w: `${s}.${l}`, why: 'The stem is the tens digit and the leaf is the ones.', fact: `Repeated values, like ${a}${b} twice, each get their own leaf.` })],
  'mt_ebPelt-qAl': [[3, 5], [[3, 4], [4, 7]], (n, d) => ({ p: `Which fraction is equal to ${n}/${d}?`, r: `${2 * n}/${2 * d}`, w: `${n + 2}/${d + 2}`, why: `Multiply top and bottom by 2: ${n}/${d} = ${2 * n}/${2 * d}.`, fact: `${3 * n}/${3 * d} and ${4 * n}/${4 * d} are also equal to ${n}/${d}.` })],
  'mt_Ii1hV4V5ql': [[347], [[628], [573]], (h) => {
    const up = ones(h) >= 5;
    const [r, w] = [round(h, 10), round(h, 10) + (up ? -10 : 10)].map((x) => (x / 100).toFixed(1));
    return { p: `Round ${(h / 100).toFixed(2)} to one decimal place.`, r, w, why: `${ones(h)} hundredths is ${up ? '5 or more, so round up' : 'less than 5, so round down'} to ${r}.` };
  }],
  'mt_kdWoAel3Zl': [[25], [[37], [64]], (n) => ({ p: `Write 0.0${n} as a fraction.`, r: `${n}/1000`, w: `${n}/100`, why: `The ${ones(n)} is in the thousandths place, so 0.0${n} = ${n}/1000.` })],
  'mt_933BohS9BH': [[4, 5], [[6, 2], [7, 3]], (t, h) => ({ p: 'Which decimal is greater?', r: `0.${t}${h}`, w: `0.${t}0${h}`, why: `0.${t}${h} is 0.${t}${h}0, which beats 0.${t}0${h} in the hundredths place.` })],
  'mt_NaqEP8xDhZ': [[3, 4], [[5, 2], [6, 3]], (t, h) => ({ p: `What is ${t}/10 + ${h}/100?`, r: `${t * 10 + h}/100`, w: `${t + h}/100`, why: `${t}/10 equals ${t * 10}/100, and ${t * 10}/100 + ${h}/100 = ${t * 10 + h}/100.`, fact: `As a decimal, ${t * 10 + h}/100 is written 0.${t * 10 + h}.` })],
  'mt_sA2OvTiech': [[1500, 375], [[2500, 125], [1800, 245]], (a, b) => ({ p: `${dec(a, 1)} litres, pour out ${dec(b, 3)} litres. How much left?`, r: `${dec(a - b, 3)} litres`, w: `${dec(noSwap(a, b), 3)} litres`, why: `Write ${dec(a, 1)} as ${dec(a, 3)}, then subtract: ${dec(a, 3)} − ${dec(b, 3)} = ${dec(a - b, 3)}.`, fact: `A thousandth of a litre is one millilitre, so ${dec(b, 3)} L is ${b} mL.` })],
  'mt_SXbZ3bC9z7': [[5, 12, 3, 8, 24], [[5, 6, 3, 4, 12], [5, 8, 7, 12, 24]], (a, b, c, d, m) => ({ p: 'Which fraction is greater?', r: `${a}/${b}`, w: `${c}/${d}`, why: `In ${m}ths, ${c}/${d} is ${(c * m) / d}/${m} and ${a}/${b} is ${(a * m) / b}/${m}.` })],
  'mt_TgHxujL81r': [[4, 3, 8], [[5, 2, 3], [3, 5, 6]], (k, n, d) => ({ p: `What is ${k} × ${n}/${d}?`, r: `${k * n}/${d}`, w: `${k * n}/${k * d}`, why: `${k} lots of ${n} ${parts(d)} is ${k * n} ${parts(d)}; the denominator stays.`, fact: d === 8 ? '12/8 simplifies to 1 1/2, or one and a half.' : `${k * n}/${d} is the same as ${Math.floor((k * n) / d)} ${simple((k * n) % d, d)}.` })],
  'mt_HJA2Oz-Zh1': [[5, 3, 8], [[5, 3, 4], [7, 2, 5]], (k, n, d) => {
    const whole = Math.ceil((k * n) / d);
    const s = (x) => `${x} pizza${x > 1 ? 's' : ''}`;
    return { p: `${k} people each eat ${n}/${d} of a pizza. Pizzas needed?`, r: s(whole), w: s(whole - 1), why: `${k} × ${n}/${d} = ${k * n}/${d}, nearly ${s(whole)}, so buy ${whole}.`, fact: `${k * n}/${d} is the same as ${mixed(k * n, d)}, just 1/${d} short of ${whole}.` };
  }],
  'mt_VgOePicFYK': [[2, 3, 6], [[2, 3, 8], [3, 4, 10]], (a, b, d) => ({ p: `Which sum makes ${a + b}/${d}?`, r: `${a}/${d} + ${b}/${d}`, w: `${a}/${d / 2} + ${b}/${d / 2}`, why: `Same denominators: ${a} ${parts(d)} plus ${b} ${parts(d)} makes ${a + b} ${parts(d)}.`, fact: `${a + b}/${d} can also be split as 1/${d} + 1/${d} + ${a + b - 2}/${d}.` })],
  'mt_-V7EnqU7gG': [[3, 6], [[4, 12], [6, 12]], (a, b) => ({ p: `What is 1/${a} + 1/${b}?`, r: simple(b / a + 1, b), w: `2/${a + b}`, why: `1/${a} is ${b / a}/${b}, and ${b / a}/${b} + 1/${b} = ${b / a + 1}/${b}, which is ${simple(b / a + 1, b)}.` })],
  'mt_o_p-3tCxiM': [[3, 2, 5], [[2, 3, 4], [4, 2, 3]], (w, n, d) => ({ p: `Write ${w} ${n}/${d} as an improper fraction.`, r: `${w * d + n}/${d}`, w: `${w * n + d}/${d}`, why: `${w} wholes are ${w * d} ${parts(d)}, plus ${n} ${parts(d)} makes ${w * d + n}/${d}.` })],
  'mt_70qDTI14td': [[2, 3, 1, 4, 5], [[3, 4, 1, 5, 7], [1, 5, 2, 6, 8]], (a, n, b, m, d) => ({ p: `What is ${a} ${n}/${d} + ${b} ${m}/${d}?`, r: `${a + b + 1} ${n + m - d}/${d}`, w: `${a + b} ${n + m - d}/${d}`, why: `${n + m}/${d} is ${mixed(n + m, d)}, so ${a + b} + ${mixed(n + m, d)} = ${a + b + 1} ${n + m - d}/${d}.`, fact: `You can also use improper fractions: ${a * d + n}/${d} + ${b * d + m}/${d} = ${(a + b) * d + n + m}/${d}.` })],
  'mt_ZLqYE7la4Z': [[2, 3, 1, 8], [[3, 2, 1, 5], [1, 1, 2, 6]], (a, n, b, d) => ({ p: `Ribbons of ${a} ${n}/${d} m and ${b} ${d - n}/${d} m. Total?`, r: `${a + b + 1} metres`, w: `${a + b} ${d}/${2 * d} metres`, why: `${n}/${d} + ${d - n}/${d} makes one whole, so the total is ${a + b + 1}.` })],
  'mt_ZM9mhHsyYZ': [[35], [[48], [62]], (n) => ({ p: `What is ${n}% as a decimal?`, r: `0.${n}`, w: `${n / 10}`, why: `Per cent means out of 100, so ${n}% = ${n}/100 = 0.${n}.` })],
  'mt_4ubP_RMg9o': [[40], [[60], [80]], (c) => ({ p: `A $${c} toy has 25% off. What's the sale price?`, r: `$${c * 0.75}`, w: `$${c - 25}`, why: `25% is a quarter. A quarter of $${c} is $${c / 4} off.` })],
  'mt_KFKUR_gBg_': [[8, 28], [[9, 32], [10, 36]], (a, p) => ({ p: `Rectangle: one side ${a} cm, perimeter ${p} cm. Other side?`, r: `${p / 2 - a} cm`, w: `${p - 2 * a} cm`, why: `Half of ${p} is ${p / 2}, and ${p / 2} − ${a} = ${p / 2 - a}.` })],
  'mt_LBT-9jz7kR': [[270], [[140], [210]], (a) => ({ p: `An angle of ${a}° is called what?`, ...(a > 180 ? { r: 'Reflex', w: 'Obtuse' } : { r: 'Obtuse', w: 'Reflex' }), why: 'Reflex angles are between 180° and 360°; obtuse are 90° to 180°.' })],
  'mt_4MFUAsbx_6': [[47, true], [[52, false], [38, true]], (a, obtuse) => ({ p: `${obtuse ? 'Obtuse' : 'Acute'} angle; protractor shows ${a} and ${180 - a}. Which is it?`, r: `${obtuse ? 180 - a : a}°`, w: `${obtuse ? a : 180 - a}°`, why: obtuse ? `Obtuse angles are bigger than 90°, so read ${180 - a}°.` : `Acute angles are smaller than 90°, so read ${a}°.` })],
  'mt_oqziWKry-L': [[65], [[48], [73]], (a) => ({ p: `Angles on a straight line: ${a}° and x. Find x.`, r: `${180 - a}°`, w: `${190 - a}°`, why: `Straight line angles add to 180°, and 180 − ${a} = ${180 - a}.` })],
  'mt_2ESZh70NyS': [[3, 4, 2, 3, 12], [[4, 5, 2, 3, 15], [5, 6, 3, 4, 12]], (a, b, c, d, m) => ({ p: `Which reason shows ${a}/${b} is bigger than ${c}/${d}?`, r: `${(a * m) / b}/${m} is more than ${(c * m) / d}/${m}`, w: `${a} is more than ${c}`, why: `Use a common denominator: ${a}/${b} = ${(a * m) / b}/${m} and ${c}/${d} = ${(c * m) / d}/${m}.` })],
  'mt_jCy07DyBNU': [[80], [[60], [120]], (n) => ({ p: `10% of ${n} is ${n / 10}. So 5% of ${n} is?`, r: n / 20, w: n / 5, why: `5% is half of 10%, and half of ${n / 10} is ${n / 20}.` })],
  'mt_42QD6nYjiZ': [[7, 3, 8], [[9, 3, 10], [5, 1, 6]], (a, b, d) => ({ p: `Line plot: tallest ${a}/${d} cm, shortest ${b}/${d} cm. Difference?`, r: `${a - b}/${d} cm`, w: `${a + b}/${d} cm`, why: `Difference means subtract: ${a}/${d} − ${b}/${d} = ${a - b}/${d}, or ${simple(a - b, d)}.` })],
  'mt_5HV4mbgSGH': [[2500, '0.65'], [[1500, '0.35'], [3500, '0.85']], (g, w) => ({ p: `Split ${g / 1000} kg of flour into 4 equal portions. Each?`, r: `${g / 4000} kg`, w: `${w} kg`, why: `${g / 1000} ÷ 4 = ${g / 4000}, which is ${g / 4} grams each.` })],
  'mt_d7XktBQPxm': [[3, 2, 2], [[4, 3, 2], [5, 2, 2]], (a, b, c) => ({ p: `Cuboid of ${a} × ${b} × ${c} centimetre cubes. Volume?`, r: `${a * b * c} cm³`, w: `${a * b * c} cm²`, why: `Volume counts cubes, so it uses cubic centimetres: ${a * b * c} cm³.` })],
  'mt_n0AlyLQwC9': [[6, 2, 2, 4], [[7, 2, 3, 5], [9, 2, 4, 4]], (w, a, c, h) => ({ p: `L-shape sides: ${[w, a, w - c, h - a, c, h].join(', ')} cm. Perimeter?`, r: `${2 * (w + h)} cm`, w: `${2 * (w + h) - (h - a)} cm`, why: `Add all six outside sides together to get ${2 * (w + h)} cm.`, fact: `An L-shape's perimeter equals the rectangle around it: ${w} by ${h} gives ${2 * (w + h)}.` })],
  'mt_p6MhZJYYPN': [[40], [[80], [120]], (m) => ({ p: `${m} miles is about how many kilometres?`, r: `${(m * 8) / 5} km`, w: `${(m * 5) / 8} km`, why: `5 miles ≈ 8 km, so ${m} miles ≈ ${(m * 8) / 5} km.` })],
  'mt_SOM6Imm2sO': [[400, 600], [[200, 600], [500, 900]], (a, b) => ({ p: `Pointer halfway between ${a} g and ${b} g reads?`, r: `${(a + b) / 2} g`, w: `${a + (b - a) / 4} g`, why: `Halfway between ${a} and ${b} is ${(a + b) / 2}, since the gap is ${b - a}.` })],
  'mt_FHIAv6dfhU': [[24, 36], [[18, 30], [20, 28]], (a, b) => ({ p: `Which is a common factor of ${a} and ${b}?`, r: gcd(a, b), w: (a * b) / gcd(a, b), why: `${gcd(a, b)} divides both ${a} and ${b}; ${(a * b) / gcd(a, b)} is a common multiple.` })],
  'mt_hlGKg5M7qJ': [[75], [[45], [38]], (n) => ({ p: `0.${n} is the same as which percentage?`, r: `${n}%`, w: `${n / 10}%`, why: `0.${n} is ${n} hundredths, and per cent means hundredths: ${n}%.`, fact: `0.${n}, ${n === 75 ? '3/4' : `${n}/100`} and ${n}% are three ways to write the same amount.` })],
  'mt_gxCIASSezX': [[4], [[3], [5]], (n) => ({ p: `What is ${n}³?`, r: n ** 3, w: n * 3, why: `${n}³ means ${n} × ${n} × ${n}, which is ${n ** 3}.` })],
  'mt_xfwv0M83mJ': [[12, 4], [[20, 5], [18, 6]], (n, f) => ({ p: `Which number is a factor of ${n}?`, r: f, w: 2 * n, why: `A factor divides ${n} exactly; ${2 * n} is a multiple of ${n}.` })],
  'mt_0Wg5F97osg': [[6, 8, 50, 50], [[3, 4, 10, 15], [5, 12, 80, 89]], (a, b, c, d) => ({ p: `Which two square numbers add to ${a * a + b * b}?`, r: `${a * a} + ${b * b}`, w: `${c} + ${d}`, why: `${a * a} and ${b * b} are squares; ${c} is not a square number.` })],
  'mt_MCu_SNg_OW': [[125, 8], [[130, 9], [110, 6]], (n, d) => ({ p: `${n} cookies, ${d} per bag. How many full bags?`, r: `${Math.floor(n / d)} bags`, w: `${Math.ceil(n / d)} bags`, why: `${d} × ${Math.floor(n / d)} = ${n - (n % d)}; the ${n % d} left can't fill a bag.`, fact: `Check division with multiplication: ${Math.floor(n / d)} × ${d} + ${n % d} = ${n}.` })],
  'mt_oxfxzbat3k': [[347, 129], [[246, 135], [258, 364]], (a, b) => {
    const kind = (n) => (n % 2 ? 'odd' : 'even');
    const article = (k) => `An ${k} number`;
    return { p: `Without adding, what kind of number is ${a} + ${b}?`, r: article(kind(a + b)), w: article(kind(a + b + 1)), why: `${cap(kind(a))} plus ${kind(b)} always makes ${kind(a + b)}, so ${a} + ${b} is ${kind(a + b)}.` };
  }],
  'mt_q9EaJc2FP8': [[34, 27], [[46, 23], [52, 36]], (a, b) => ({ p: `Use long multiplication: ${a} × ${b} = ?`, r: num(a * b), w: a * tens(b) + a * ones(b), why: `Don't forget the zero: ${a} × ${tens(b) * 10} is ${num(a * tens(b) * 10)}, not ${a * tens(b)}.`, fact: `An area model splits ${a} × ${b} into four smaller rectangles to add.` })],
  'mt_CUmjcE7W6c': [[35], [[48], [27]], (n) => ({ p: `${n} of 100 grid squares shaded. Which decimal?`, r: `0.${n}`, w: `0.0${n}`, why: `${n} out of 100 is ${n} hundredths, written 0.${n}.`, fact: `${n}/100, 0.${n} and ${n}% all name the same shaded part.` })],
  'mt_Qe2PsFmSAH': [[580, 160], [[660, 150], [720, 190]], (big, small) => {
    const bigWins = big < small * 4;
    const [b, s] = ['The 2 kg bag', 'The 500 g bag'];
    return { p: `Better value rice: 2 kg ${money(big)} or 500 g ${money(small)}?`, r: bigWins ? b : s, w: bigWins ? s : b, why: bigWins ? `Four 500 g bags cost ${money(small * 4)}, but 2 kg costs only ${money(big)}.` : `Four 500 g bags cost only ${money(small * 4)}, but 2 kg costs ${money(big)}.` };
  }],
  'mt_p-nbe0w_lf': [[52, 9], [[38, 8], [50, 8]], (n, d) => {
    const full = Math.floor(n / d);
    return { p: `${n} kids, minibuses hold ${d} each. Buses needed?`, r: `${full + 1} minibuses`, w: `${full} minibuses`, why: `${full} buses carry ${full * d}; ${n % d} kids still need a ${PART[full + 1]} bus.`, fact: `Sometimes you round down: ${n} cents buys only ${full} stickers at ${d} cents each.` };
  }],
  'mt_GpltXPoaoc': [[4832, 7], [[6214, 4], [2953, 6]], (a, b) => ({ p: `Check by estimating: ${num(a)} × ${b} = ?`, r: num(a * b), w: num(Math.floor((a * b) / 10)), why: `${num(a)} is about ${num(round(a, 1000))}, and ${num(round(a, 1000))} × ${b} = ${num(round(a, 1000) * b)}.`, fact: `Inverse operations check answers too: ${num(a * b)} ÷ ${b} = ${num(a)}.` })],
  'mt_ZOJ6EbdPOb': [[3, 4, 5], [[4, 5, 7], [2, 3, 6]], (a, unit, b) => ({ p: `${a} kg of apples costs $${a * unit}. Cost of ${b} kg?`, r: `$${b * unit}`, w: `$${a * unit + b - a}`, why: `1 kg costs $${unit}, so ${b} kg costs $${b * unit}.` })],
  'mt_8xVHooT4aI': [[4, 3], [[5, 4], [6, 4]], (a, b) => ({ p: `Carpet for a ${a} m by ${b} m room?`, r: `${a * b} m²`, w: `${2 * (a + b)} m`, why: `Carpet covers area: ${a} × ${b} = ${a * b} square metres.` })],
  'mt_QqG6IdmTSE': [[5, 10], [[7, 100], [3, 10]], (d, times) => ({ p: `How much bigger is ${num(d * 10000)} than ${num((d * 10000) / times)}?`, r: `${times} times`, w: `${times === 10 ? 100 : 10} times`, why: times === 10 ? 'Each place to the left is worth ten times more.' : 'Two places to the left is ten times ten, so 100 times more.' })],
  'mt_MWXPiaTnEu': [[3200], [[4600], [2700]], (b) => ({ p: `Work it out in your head: 10,000 − ${num(b)}`, r: num(10000 - b), w: num(11000 - b), why: `Count up: ${num(b)} + ${num(10000 - b)} makes 10,000.` })],
  'mt_-F_Lv_apzH': [[25000, 12450, 8372], [[30000, 14250, 9483], [20000, 8640, 7385]], (t, a, b) => ({ p: `Target ${num(t)} bottles. Have ${num(a)} and ${num(b)}. How many more?`, r: num(t - a - b), w: num(t - a - b + 100), why: `${num(a)} + ${num(b)} = ${num(a + b)}, and ${num(t)} − ${num(a + b)} = ${num(t - a - b)}.` })],
  'mt_5NwqN6pf_A': [[456782], [[327451], [573918]], (n) => {
    const d = Math.floor(n / 1000) % 10;
    const up = d >= 5;
    return { p: `Round ${num(n)} to the nearest 10,000.`, r: num(round(n, 10000)), w: num(round(n, 10000) + (up ? -10000 : 10000)), why: `The thousands digit is ${d}, so round ${up ? 'up' : 'down'} to ${num(round(n, 10000))}.` };
  }],
  'mt_G3sVFQNCme': [[47832, 23156], [[38914, 41237], [56128, 27903]], (a, b) => {
    const [x, y] = [round(a, 1000), round(b, 1000)];
    return { p: `Estimate ${num(a)} + ${num(b)}. Which answer is reasonable?`, r: num(a + b), w: num(a + b - 10000), why: `${num(x)} + ${num(y)} is about ${num(x + y)}, so ${num(a + b)} fits.` };
  }],
  'mt_JwP9QFv6gQ': [[548301, 543801], [[627450, 624750], [719250, 712950]], (a, b) => ({ p: 'Which number is greater?', r: num(a), w: num(b), why: `Both start with ${Math.floor(a / 10000)}; then ${Math.floor(a / 1000) % 10} thousands beats ${Math.floor(b / 1000) % 10} thousands.` })],
  'mt_tAtMET4EIU': [[462000], [[357000], [628000]], (n) => ({ p: `Count on 10,000 from ${num(n)}. What comes next?`, r: num(n + 10000), w: num(n + 1000), why: `Adding 10,000 changes the ten thousands digit: ${Math.floor(n / 10000) % 10} becomes ${(Math.floor(n / 10000) % 10) + 1}.` })],
  'mt_xMt1TLTs--': [[67450, 'rounding 67,450 twice can give the wrong answer.'], [[43380], [85620]], (n, tip = 'go straight to the nearest thousand.') => {
    const up = n % 1000 >= 500;
    return { p: `A stadium holds ${num(n)}. Round to nearest thousand.`, r: num(round(n, 1000)), w: num(round(n, 1000) + (up ? -1000 : 1000)), why: `${n % 1000} is ${up ? 'more' : 'less'} than 500, so ${num(n)} rounds ${up ? 'up' : 'down'} to ${num(round(n, 1000))}.`, fact: `Never round in steps: ${tip}` };
  }],
  'mt_ePXg_XyCKU': [[20, 3, 2], [[28, 4, 3], [40, 4, 1]], (t, a, b) => ({ p: `Share $${t} in the ratio ${a}:${b}. Bigger share?`, r: `$${(t / (a + b)) * a}`, w: `$${t / 2}`, why: `${a + b} blocks of $${t / (a + b)}: ${word(a)} blocks make $${(t / (a + b)) * a}.` })],
  'mt_ESgc4YBw-a': [[2, 3], [[3, 4], [2, 5]], (a, b) => ({ p: `${a} cups blue, ${b} cups yellow. What proportion is blue?`, r: `${a} out of ${a + b}`, w: `${a} out of ${b}`, why: `Proportion compares a part to the whole: ${a} of ${a + b} cups.`, fact: `The ratio of blue to yellow is ${a}:${b}, comparing part to part.` })],

  // ---------- Island 10 (Year 4 review, Year 5, a little Year 6) ----------
  y5_times_tens: [[6, 7], [[8, 4], [9, 3]], (a, b) => ({ p: `What is ${a * 10} × ${b * 100}?`, r: num(a * b * 1000), w: num(a * b * 100), why: `${a} × ${b} = ${a * b}, then multiply by 10 and by 100.`, fact: 'Multiplying by 10 moves every digit one place to the left.' })],
  y5_fraction_to_decimal: [[3], [[2], [4]], (n) => ({ p: `Which decimal is the same as ${n}/5?`, r: dec(n * 200, 1), w: dec(n * 100 + 50, 2), why: `${n}/5 = ${2 * n}/10, and ${ONES[2 * n]} tenths is ${dec(n * 200, 1)}.`, fact: 'Fractions with 10 or 100 underneath are easy to write as decimals.' })],
  y5_film_finish: [[10, 45, 2, 30], [[11, 40, 1, 50], [10, 50, 2, 25]], (h, m, dh, dm) => ({ p: `A film starts at ${h}:${m} am and runs ${dh} h ${dm} min. Finish time?`, r: `${time(h * 60 + m + dh * 60 + dm - 720)} pm`, w: `${time(h * 60 + m + dh * 60 + dm - 780).replace(/^0/, '12')} pm`, why: `${m} + ${dm} = ${m + dm} minutes, which is 1 hour ${m + dm - 60} minutes.`, fact: 'The letters am stand for ante meridiem, Latin for before midday.' })],
  y5_fence: [[9, 6], [[8, 5], [12, 7]], (a, b) => ({ p: `A garden is ${a} m by ${b} m. How much fence goes around it?`, r: `${2 * (a + b)} m`, w: `${a * b} m`, why: `${a} + ${b} = ${a + b}, and two lots of ${a + b} make ${2 * (a + b)}.`, fact: 'Perimeter comes from Greek words meaning around and measure.' })],
  y5_best_estimate: [[398, 204, 97], [[297, 403, 98], [502, 199, 96]], (a, b, c) => ({ p: `Which is the best estimate for ${a} + ${b} + ${c}?`, r: round(a, 100) + round(b, 100) + 100, w: round(a, 100) + round(b, 100), why: `Round each number: ${round(a, 100)} + ${round(b, 100)} + 100 = ${round(a, 100) + round(b, 100) + 100}.`, fact: 'An estimate helps you notice when you pressed a wrong calculator key.' })],
  y5_balance: [[48, 100, 17], [[36, 100, 25], [27, 90, 14]], (a, t, s) => ({ p: `Find the missing number: ${a} + ? = ${t} − ${s}`, r: t - s - a, w: t - a, why: `${t} − ${s} = ${t - s}, and ${t - s} − ${a} = ${t - s - a}.`, fact: 'An equals sign means both sides have the same value.' })],
  y5_count_fractions: [[2, 5], [[1, 4], [3, 6]], (n, d) => ({ p: `Count on: ${n} ${d - 2}/${d}, ${n} ${d - 1}/${d}, ${n + 1}. What comes next?`, r: `${n + 1} 1/${d}`, w: n + 2, why: `Each jump is 1/${d}, so after ${n + 1} comes ${n + 1} 1/${d}.`, fact: `${n + 1} 1/${d} is a mixed numeral: a whole number and a fraction.` })],
  y5_odd_product: [[37, 48], [[39, 31], [54, 27]], (a, b) => {
    const even = (a * b) % 2 === 0;
    return { p: `Without multiplying, what kind of number is ${a} × ${b}?`, r: `An ${even ? 'even' : 'odd'} number`, w: `An ${even ? 'odd' : 'even'} number`, why: even ? 'If either number is even, the product is even.' : 'Both numbers are odd, and odd times odd is always odd.', fact: 'Even numbers can always be shared into two equal whole groups.' };
  }],
  y5_ticket_change: [[3, 14, 50], [[4, 12, 50], [6, 15, 100]], (n, c, pay) => ({ p: `Buy ${n} tickets at $${c} each. How much change from $${pay}?`, r: `$${pay - n * c}`, w: `$${pay - c}`, why: `${n} × ${c} = ${n * c}, and ${pay} − ${n * c} = ${pay - n * c}.`, fact: 'Australian banknotes come in $5, $10, $20, $50 and $100.' })],
  y5_picture_graph: [[4, 7], [[6, 5], [8, 4]], (k, n) => ({ p: `One picture means ${k} books. How many books are ${n}½ pictures?`, r: `${k * n + k / 2} books`, w: `${k * n + 1} books`, why: `${n} × ${k} = ${n * k}, and half of ${k} is ${k / 2} more.`, fact: 'A key tells you how many things each picture stands for.' })],
  y5_zero_ones: [[4, 3, 7], [[6, 2, 5], [8, 2, 9]], (t, a, b) => ({ p: `Which number is ${t} tens, ${a} tenths and ${b} hundredths?`, r: `${t}0.${a}${b}`, w: `${t}${a}.${b}`, why: 'There are no ones, so a zero holds the ones place.', fact: `Leave out the zero and ${t}0.${a}${b} shrinks to ${t}.${a}${b}.` })],
  y5_known_fact: [[6, 8], [[7, 9], [4, 7]], (a, b) => ({ p: `${a} × ${b} = ${a * b}. So what is ${num(a * b * 100)} ÷ ${b * 10}?`, r: a * 10, w: a * 100, why: `${a * 10} lots of ${b * 10} make ${num(a * b * 100)}.`, fact: 'You can check any division by multiplying back.' })],
  y5_carry_product: [[46, 7], [[38, 6], [64, 8]], (a, b) => ({ p: `What is ${a} × ${b}?`, r: a * b, w: a * b - Math.floor((ones(a) * b) / 10) * 10, why: `Add both parts: ${tens(a) * 10 * b} + ${ones(a) * b} = ${a * b}.`, fact: `Split ${a} into ${tens(a) * 10} and ${ones(a)}, then multiply each part by ${b}.` })],

  y5_longer_decimal: [[3470, 3407], [[5630, 5618], [2500, 2389]], (a, b) => ({ p: 'Which distance is longer?', r: `${Number(dec(a, 3))} m`, w: `${dec(b, 3)} m`, why: `${Number(dec(a, 3))} m is ${dec(a, 3)} m, which is more than ${dec(b, 3)} m.`, fact: 'A zero at the end of a decimal does not change its value.' })],
  y5_product_factors: [[2, 5, 6, 3, 4], [[2, 6, 7, 3, 4, 8], [2, 5, 9, 3, 4, 8]], (a, b, c, x, y, z = 6) => ({ p: `Which product makes ${a * b * c}?`, r: `${a} × ${b} × ${c}`, w: `${x} × ${y} × ${z}`, why: `${a} × ${b} = ${a * b}, and ${a * b} × ${c} = ${a * b * c}.`, fact: 'You can multiply factors in any order and get the same product.' })],
  y5_angle_names: [[90, 105], [[45, 50], [65, 75]], (a, b) => {
    const reflex = a + b > 180;
    return { p: `Put a ${a}° angle next to a ${b}° angle. What kind of angle is made?`, r: reflex ? 'Reflex' : 'Obtuse', w: reflex ? 'Obtuse' : a + b < 100 ? 'Acute' : 'Reflex', why: reflex ? `${a} + ${b} = ${a + b}, and reflex angles are over 180°.` : `${a} + ${b} = ${a + b}, which is between 90° and 180°.`, fact: 'Acute angles are under 90°. A straight angle is exactly 180°.' };
  }],
  y5_undo_division: [[7, 14], [[6, 18], [5, 15]], (d, q) => ({ p: `Find the missing number: ? ÷ ${d} = ${q}`, r: d * q, w: q / d, why: `Multiply back: ${q} × ${d} = ${d * q}.`, fact: 'Multiplication and division undo each other: they are inverse operations.' })],
  y5_small_percent: [[7], [[3], [9]], (n) => ({ p: `Which decimal is the same as ${n}%?`, r: `0.0${n}`, w: `0.${n}`, why: `${n}% means ${n} hundredths, so the ${n} sits two places along.`, fact: `0.${n} is ${n * 10}%, ten times as much.` })],
  y5_track: [[3, 4, 5, 8], [[2, 3, 5, 9], [3, 5, 5, 10]], (n, d, wn, wd) => ({ p: 'Who ran further along the same track?', r: `Priya, ${n}/${d}`, w: `Theo, ${wn}/${wd}`, why: `${n}/${d} = ${(n * wd) / d}/${wd}, which is more than ${wn}/${wd}.`, fact: `${wd} is a multiple of ${d}, so ${parts(d)} can be changed into ${parts(wd)}.` })],
  y5_mode: [[3, 4, 5, 6], [[4, 6, 7, 8], [2, 5, 6, 9]], (a, b, c, d) => ({ p: `Shoe sizes: ${[a, b, b, c, c, c, d].join(', ')}. What is the mode?`, r: c, w: d, why: `Mode means most often, and ${c} appears three times.`, fact: 'A set of data can have more than one mode.' })],
  y5_mixed_units: [[3, 5, 4], [[2, 4, 3], [5, 8, 6]], (m, cm, t) => ({ p: 'Which length is longer?', r: `${m}.${t} m`, w: `${m} m ${cm} cm`, why: `${m} m ${cm} cm is ${m}.0${cm} m, not ${m}.${cm} m.`, fact: `${m}.${t} m is the same as ${m} m ${t * 10} cm.` })],
  y5_long_multiply: [[36, 24], [[43, 24], [52, 36]], (a, b) => ({ p: `What is ${a} × ${b}?`, r: num(a * b), w: num(a * ones(b) + a * tens(b)), why: `The ${tens(b)} means ${tens(b) * 10}: ${num(a * tens(b) * 10)} + ${num(a * ones(b))} = ${num(a * b)}.`, fact: `A quick estimate is ${round(a, 10)} × ${round(b, 10)} = ${num(round(a, 10) * round(b, 10))}.` })],
  y5_grid_move: [[2, 5, 3, 2], [[4, 7, 2, 6], [1, 8, 6, 3]], (x, y, dx, dy) => ({ p: `Start at (${x}, ${y}). Move ${dx} right and ${dy} down. Where are you?`, r: `(${x + dx}, ${y - dy})`, w: `(${y - dy}, ${x + dx})`, why: `Across: ${x} + ${dx} = ${x + dx}. Down: ${y} − ${dy} = ${y - dy}.`, fact: 'In coordinates, the across number is always written before the up number.' })],
  y5_ten_times_total: [[36, 15], [[24, 25], [45, 12]], (a, b) => ({ p: `${a} × ${b} = ${a * b}. So what is ${num(a * b * 10)} ÷ ${a}?`, r: b * 10, w: b, why: 'The total is 10 times bigger, so the answer is too.', fact: `From ${a} × ${b} = ${a * b} you also know ${a * b} ÷ ${b} = ${a}.` })],
  y5_shirt_estimate: [[4, 1995], [[3, 2995], [6, 1495]], (n, c) => ({ p: `About how much do ${n} shirts cost at ${money(c)} each?`, r: `About $${n * Math.ceil(c / 100)}`, w: `About $${n * Math.floor(c / 100)}`, why: `${money(c)} is almost $${Math.ceil(c / 100)}, and ${n} × ${Math.ceil(c / 100)} = ${n * Math.ceil(c / 100)}.`, fact: `Your estimate is only ${n * 5} cents away from the exact cost.` })],
  y5_add_related: [[3, 4, 1, 8], [[2, 3, 1, 9], [1, 2, 3, 10]], (a, b, c, d) => ({ p: `What is ${a}/${b} + ${c}/${d}?`, r: `${(a * d) / b + c}/${d}`, w: `${a + c}/${b + d}`, why: `${a}/${b} = ${(a * d) / b}/${d}, and ${(a * d) / b}/${d} + ${c}/${d} = ${(a * d) / b + c}/${d}.`, fact: 'Fractions need the same denominator before you can add their pieces.' })],
  y5_lawn_pond: [[10, 8, 3, 2], [[9, 7, 4, 2], [12, 6, 5, 3]], (a, b, c, d) => ({ p: `A ${a} by ${b} metre lawn has a ${c} by ${d} metre pond. Grass area?`, r: `${a * b - c * d} m²`, w: `${a * b + c * d} m²`, why: `${a} × ${b} = ${a * b}, and ${a * b} − ${c * d} = ${a * b - c * d}.`, fact: 'Area is counted in squares, so its units have a small 2.' })],
  y5_multiple_both: [[4, 6, 36, 32], [[6, 8, 48, 42], [6, 9, 54, 48]], (a, b, r, w) => ({ p: `Which number can be divided exactly by both ${a} and ${b}?`, r, w, why: `${r} ÷ ${a} = ${r / a} and ${r} ÷ ${b} = ${r / b}.`, fact: `The smallest number that works for both ${a} and ${b} is ${(a * b) / gcd(a, b)}.` })],
  y5_books_budget: [[8, 60], [[9, 80], [9, 70]], (c, t) => ({ p: `Books cost $${c} each. How many can you buy with $${t}?`, r: `${Math.floor(t / c)} books`, w: `${Math.ceil(t / c)} books`, why: `${Math.floor(t / c)} books cost $${Math.floor(t / c) * c}, and $${t % c} is not enough for another.`, fact: 'What a remainder means depends on the story in the problem.' })],
  y5_later_bus: [[20, 45, 15], [[21, 40, 10], [19, 50, 30]], (h, late, early) => ({ p: 'Which bus leaves later?', r: `${h - 12}:${late} pm`, w: `${h}:${early}`, why: `${h}:${early} is ${h - 12}:${early} pm, which is before ${h - 12}:${late} pm.`, fact: 'For times after 12:59 pm, add 12 to get the 24-hour time.' })],
  y5_between_tenths: [[2300], [[4700], [6100]], (n) => ({ p: `Which number is halfway between ${dec(n, 1)} and ${dec(n + 100, 1)}?`, r: dec(n + 50, 2), w: dec(n + 5, 3), why: `They are ten hundredths apart; five hundredths along is ${dec(n + 50, 2)}.`, fact: `There is always another decimal between two decimals, such as ${dec(n + 10, 2)}.` })],
  y5_test_scores: [[9, 10, 85], [[4, 5, 75], [17, 20, 80]], (n, d, p) => ({ p: 'Which test score is higher?', r: `${n} out of ${d}`, w: `${p}%`, why: `${n} out of ${d} is ${(100 * n) / d}%, which is more than ${p}%.`, fact: 'Per cent means out of every hundred.' })],
  y5_easy_product: [[25, 16], [[25, 24], [25, 32]], (a, b) => ({ p: `Which gives the same answer as ${a} × ${b}?`, r: `100 × ${b / 4}`, w: `50 × ${b}`, why: `Four 25s make 100, and ${b} ÷ 4 = ${b / 4}.`, fact: 'If you double one number, halve the other to keep the product.' })],
  y5_protractor: [[35, 110], [[25, 90], [40, 165]], (a, b) => ({ p: `An angle's arms point to ${a}° and ${b}° on a protractor. Its size?`, r: `${b - a}°`, w: `${b}°`, why: `It starts at ${a}°, not zero: ${b} − ${a} = ${b - a}.`, fact: 'If you line one arm up with zero, no subtracting is needed.' })],
  y5_first_shared: [[6, 8], [[4, 6], [6, 9]], (a, b) => {
    const m = (a * b) / gcd(a, b);
    return { p: `List the multiples of ${a} and of ${b}. What is the first match?`, r: m, w: a * b, why: `${m} is ${ONES[m / a]} ${plural(a)} and ${ONES[m / b]} ${plural(b)}, their first shared multiple.`, fact: `After that, every ${m} you count is a match: ${m}, ${2 * m}, ${3 * m}.` };
  }],
  y5_nearest_whole: [[3, 7, 8, 1, 4], [[5, 9, 10, 1, 5], [2, 5, 6, 1, 3]], (n, a, b, c, d) => ({ p: `Which is closest to ${n} on a number line?`, r: `${n - 1} ${a}/${b}`, w: `${n} ${c}/${d}`, why: `${n - 1} ${a}/${b} is 1/${b} away; ${n} ${c}/${d} is 1/${d} away.`, fact: `1/${b} is smaller than 1/${d}: more equal pieces means smaller pieces.` })],
  y5_shop_change: [[3, 24, 15], [[2, 35, 25], [4, 16, 25]], (n, c, h) => ({ p: `Buy ${n} shirts at $${c} each and a $${h} hat. Change from $100?`, r: `$${100 - n * c - h}`, w: `$${100 - c - h}`, why: `${n * c} + ${h} = ${n * c + h}, and 100 − ${n * c + h} = ${100 - n * c - h}.`, fact: `One number sentence shows it all: 100 − ${n} × ${c} − ${h} = ${100 - n * c - h}.` })],
  y5_side_from_area: [[96, 8], [[84, 7], [90, 6]], (area, s) => ({ p: `A rectangle's area is ${area} cm² and one side is ${s} cm. Its perimeter?`, r: `${2 * (s + area / s)} cm`, w: `${s + area / s} cm`, why: `The other side is ${area / s} cm, and 2 × ${s + area / s} = ${2 * (s + area / s)}.`, fact: 'Dividing the area by one side gives the other side.' })],
  y5_marble_chance: [[3, 5], [[2, 7], [1, 6]], (a, b) => ({ p: `A bag has ${a} red and ${b} blue marbles. Chance of picking red?`, r: `${a}/${a + b}`, w: `${a}/${b}`, why: `There are ${a + b} marbles in all, and ${a} of them ${a === 1 ? 'is' : 'are'} red.`, fact: `Blue is more likely: its chance is ${b}/${a + b}.` })],
  y5_split_bill: [[4, 37], [[4, 50], [5, 64]], (n, t) => ({ p: `${n} friends share a $${t} bill equally. How much does each pay?`, r: money((t * 100) / n), w: `$${Math.floor(t / n)}.${t % n}0`, why: `Each pays $${Math.floor(t / n)}, and $${t % n} ÷ ${n} is ${((t % n) * 100) / n} cents more.`, fact: 'A remainder in dollars can be changed into cents and shared too.' })],
  y5_equal_products: [[6, 4, 12], [[9, 6, 12], [8, 4, 14]], (a, b, c) => ({ p: `Find the missing number: ${a} × ? = ${b} × ${c}`, r: (b * c) / a, w: b * c, why: `${b} × ${c} = ${b * c}, and ${b * c} ÷ ${a} = ${(b * c) / a}.`, fact: 'The missing number must make both sides equal.' })],
  y5_full_cups: [[350, 2], [[400, 3], [300, 2]], (ml, l) => {
    const n = Math.floor((l * 1000) / ml);
    return { p: `How many full ${ml} mL cups can you pour from ${l} L?`, r: `${n} cups`, w: `${n + 1} cups`, why: `${n} cups use ${num(n * ml)} mL; one more would go past ${num(l * 1000)} mL.`, fact: 'Milli means one thousandth, so 1,000 mL make a litre.' };
  }],
  y5_ribbon_left: [[2, 5, 8], [[3, 3, 5], [2, 4, 7]], (w, n, d) => ({ p: `Cut ${n}/${d} m from a ${w} m ribbon. How much is left?`, r: `${w - 1} ${d - n}/${d} m`, w: `${w - 1} ${n}/${d} m`, why: `${w} = ${w - 1} ${d}/${d}, and ${d}/${d} − ${n}/${d} = ${d - n}/${d}.`, fact: `One whole can be written as ${d}/${d}, so it is easy to subtract from.` })],
  y5_better_juice: [[2, 500, 3, 690], [[2, 440, 3, 630], [2, 360, 3, 570]], (a, ca, b, cb) => ({ p: `Which juice is better value: ${a} L for ${money(ca)} or ${b} L for ${money(cb)}?`, r: ca / a < cb / b ? `The ${a} L bottle` : `The ${b} L bottle`, w: ca / a < cb / b ? `The ${b} L bottle` : `The ${a} L bottle`, why: `Per litre, ${a} L costs ${money(ca / a)} and ${b} L costs ${money(cb / b)}.`, fact: 'Large Australian supermarkets must show unit prices so shoppers can compare.' })],
  y5_ferry_time: [[14, 35, 17, 10], [[13, 50, 17, 20], [11, 25, 16, 5]], (h, m, h2, m2) => {
    const long = h2 * 60 + m2 - h * 60 - m;
    return { p: `A ferry leaves at ${h}:${m} and arrives at ${time(h2 * 60 + m2)}. How long?`, r: `${Math.floor(long / 60)} h ${long % 60} min`, w: `${h2 - h} h ${m - m2} min`, why: `${h}:${m} to ${h2}:00 is ${Math.floor((h2 * 60 - h * 60 - m) / 60)} h ${60 - m} min, plus ${m2} min.`, fact: 'Hours have 60 minutes, so you cannot subtract times like ordinary numbers.' };
  }],
  y5_order_decimals: [[89, 600, 720], [[95, 400, 510], [75, 300, 420]], (a, b, c) => ({ p: 'Which decimals go from smallest to largest?', r: [dec(a, 3), dec(b, 1), dec(c, 2)].join(', '), w: [dec(b, 1), dec(c, 2), dec(a, 3)].join(', '), why: `${dec(a, 3)} has no tenths, so it is the smallest.`, fact: 'More digits after the point does not mean a bigger number.' })],
  y5_which_sentence: [[5, 12, 4], [[6, 10, 4], [3, 20, 5]], (n, c, f) => ({ p: `Which calculation fits? ${n} packs of ${c} cards, shared equally by ${f} friends.`, r: `${n} × ${c} ÷ ${f}`, w: `${c} ÷ ${f} + ${n}`, why: 'Find all the cards first, then share them between the friends.', fact: `Each friend gets ${(n * c) / f} cards.` })],
  y5_empty_tank: [[3, 5], [[1, 4], [7, 10]], (n, d) => ({ p: `A tank is ${n}/${d} full. What percentage is empty?`, r: `${100 - (100 * n) / d}%`, w: `${(100 * n) / d}%`, why: `${n}/${d} = ${(100 * n) / d}%, and 100% − ${(100 * n) / d}% = ${100 - (100 * n) / d}%.`, fact: 'The full part and the empty part always add to 100%.' })],
  y5_reasonable: [[48, 52], [[39, 61], [29, 31]], (a, b) => ({ p: `Arlo says ${a} × ${b} = ${num(a * b * 10)}. Is that reasonable?`, r: `No, it should be about ${num(round(a, 10) * round(b, 10))}`, w: `Yes, it should be about ${num(round(a, 10) * round(b, 10) * 10)}`, why: `${round(a, 10)} × ${round(b, 10)} = ${num(round(a, 10) * round(b, 10))}, so ${num(a * b * 10)} is ten times too big.`, fact: `The exact answer is ${num(a * b)}.` })],
  y5_rope_pieces: [[17, 4], [[16, 3], [26, 5]], (t, n) => ({ p: `Cut ${t} m of rope into ${n} equal pieces. How long is each?`, r: `${Math.floor(t / n)} 1/${n} m`, w: `${Math.floor(t / n)}.1 m`, why: `${n} × ${Math.floor(t / n)} = ${n * Math.floor(t / n)}, and the last metre splits into ${parts(n)}.`, fact: `Remainder 1 means one more metre to share, not .1 of a metre.` })],
  y5_area_and_perimeter: [[6, 4, 8, 3], [[9, 4, 12, 3], [10, 3, 6, 5]], (a, b, c, d) => ({ p: `Which rectangle has area ${a * b} cm² and perimeter ${2 * (a + b)} cm?`, r: `${a} cm by ${b} cm`, w: `${c} cm by ${d} cm`, why: `Both have that area, but only ${a} + ${b} doubled makes ${2 * (a + b)}.`, fact: 'Rectangles with the same area can have different perimeters.' })],
  y5_multiple_of_nine: [[738, 749], [[585, 569], [423, 419]], (r, w) => {
    const s = digits(r).reduce((x, y) => x + y, 0);
    return { p: 'Which number can be shared exactly into 9 equal groups?', r, w, why: `Its digits add to ${s}, and ${s} ÷ 9 = ${s / 9}.`, fact: `${r} ÷ 9 = ${r / 9}. Ending in 9 does not make a multiple of 9.` };
  }],
  y5_pin_drops: [[18, 30], [[15, 25], [14, 20]], (n, d) => ({ p: `A pin lands point up in ${n} of ${d} drops. Expect how many in 100?`, r: `About ${(100 * n) / d}`, w: `About ${n + 100 - d}`, why: `${n} out of ${d} is ${(10 * n) / d} out of 10, so about ${(100 * n) / d}.`, fact: 'The more times you repeat an experiment, the better your estimate gets.' })],
  y5_order_fractions: [[1, 2, 5, 8, 3, 4], [[1, 3, 4, 9, 2, 3], [1, 2, 7, 10, 4, 5]], (a, b, c, d, e, f) => ({ p: 'Which fractions go from smallest to largest?', r: `${a}/${b}, ${c}/${d}, ${e}/${f}`, w: `${a}/${b}, ${e}/${f}, ${c}/${d}`, why: `In ${parts(d)} they are ${(a * d) / b}/${d}, ${c}/${d} and ${(e * d) / f}/${d}.`, fact: 'Bigger digits do not always make a bigger fraction.' })],
  y5_tap_rate: [[12, 3, 60], [[10, 2, 50], [15, 5, 60]], (l, m, t) => ({ p: `A tap fills ${l} L in ${m} minutes. How long for ${t} L?`, r: `${(t * m) / l} minutes`, w: `${t / m} minutes`, why: `It fills ${l / m} L each minute, and ${t} ÷ ${l / m} = ${(t * m) / l}.`, fact: `You can also scale up: ${t} L is ${t / l} lots of ${l} L.` })],
  y5_split_product: [[8, 47], [[6, 38], [7, 57]], (a, b) => ({ p: `Find the missing number: ${a} × ${b} = ${a} × ${round(b, 10)} − ${a} × ?`, r: round(b, 10) - b, w: ones(b), why: `${b} is ${round(b, 10) - b} less than ${round(b, 10)}, so take away ${ONES[round(b, 10) - b]} ${plural(a)}.`, fact: `So ${a} × ${b} = ${a * round(b, 10)} − ${a * (round(b, 10) - b)} = ${a * b}.` })],
  y5_fourth_corner: [[1, 2, 6, 5], [[2, 1, 7, 4], [3, 2, 8, 6]], (x, y, x2, y2) => ({ p: `A rectangle has corners (${x}, ${y}), (${x2}, ${y}) and (${x2}, ${y2}). Fourth corner?`, r: `(${x}, ${y2})`, w: `(${y2}, ${x})`, why: `It is above (${x}, ${y}) and level with (${x2}, ${y2}).`, fact: 'Points straight above each other share the same first number.' })],
  y5_hike: [[1, 3, 4, 2, 1, 2], [[2, 5, 6, 1, 1, 3], [1, 7, 8, 1, 1, 4]], (a, n, d, b, m, e) => {
    const top = n + (m * d) / e;
    return { p: `You hike ${a} ${n}/${d} km, then ${b} ${m}/${e} km. How far altogether?`, r: `${a + b + 1} ${top - d}/${d} km`, w: `${a + b} ${n + m}/${d + e} km`, why: `${n}/${d} + ${(m * d) / e}/${d} = ${top}/${d}, which is 1 ${top - d}/${d}.`, fact: `Add the whole kilometres too: ${a} + ${b} = ${a + b}.` };
  }],
  y5_clock_angle: [[4], [[5], [2]], (h) => ({ p: `What is the angle between the clock hands at ${h} o'clock?`, r: `${h * 30}°`, w: `${h * 5}°`, why: `Each hour is 30°, and ${h} × 30 = ${h * 30}.`, fact: 'A full turn of 360° shared between 12 hours gives 30° each.' })],
  y5_crossing_lines: [[70], [[55], [40]], (a) => ({ p: `Two straight lines cross. One angle is ${a}°. What is the opposite angle?`, r: `${a}°`, w: `${180 - a}°`, why: 'Opposite angles are always equal where two straight lines cross.', fact: `The angle beside it is ${180 - a}°, because a straight line makes 180°.` })],
  y5_brackets: [[20, 3, 2, 4], [[30, 4, 1, 5], [25, 2, 3, 6]], (a, b, c, d) => ({ p: `What is ${a} − ${b} × (${c} + ${d})?`, r: a - b * (c + d), w: (a - b) * (c + d), why: `Brackets first, then multiply, then subtract: ${a} − ${b * (c + d)} = ${a - b * (c + d)}.`, fact: 'Everyone follows the same order so everyone gets the same answer.' })],
  y5_double_and_add: [[9, 35], [[7, 31], [13, 45]], (a, t) => ({ p: `Double a number, then add ${a}. The answer is ${t}. What was the number?`, r: (t - a) / 2, w: (t + a) / 2, why: `${t} − ${a} = ${t - a}, and half of ${t - a} is ${(t - a) / 2}.`, fact: 'Working backwards means undoing the last step first.' })],
  y5_past_midnight: [[22, 40, 3, 30], [[23, 50, 2, 20], [21, 45, 4, 40]], (h, m, dh, dm) => {
    const end = h * 60 + m + dh * 60 + dm - 1440;
    return { p: `A night shift starts at ${h}:${m} and lasts ${dh} h ${dm} min. It ends at?`, r: time(end).padStart(5, '0'), w: time(end - 60).padStart(5, '0'), why: `${m} + ${dm} = ${m + dm} minutes, and the clock restarts at 00:00.`, fact: 'In 24-hour time, midnight is 00:00 and midday is 12:00.' };
  }],
  y5_spreadsheet: [[84, 7, 8], [[90, 6, 7], [72, 9, 7]], (n, r, w) => ({ p: `A spreadsheet divides ${n} by each number. Which gives a whole answer?`, r: `${n} ÷ ${r}`, w: `${n} ÷ ${w}`, why: `${n} ÷ ${r} = ${n / r}, so ${r} is a factor of ${n}.`, fact: `Factors come in pairs: ${r} and ${n / r} multiply to make ${n}.` })],
  y5_plant_growth: [[2, 4, 5, 10], [[1, 3, 5, 15], [3, 5, 7, 17]], (d, a, e, b) => ({ p: `Plant height: day ${d}, ${a} cm; day ${e}, ${b} cm. Steady growth per day?`, r: `${(b - a) / (e - d)} cm`, w: `${b - a} cm`, why: `It grew ${b - a} cm in ${e - d} days: ${b - a} ÷ ${e - d} = ${(b - a) / (e - d)}.`, fact: 'On a line graph, steady growth makes a straight line.' })],
  y5_discount: [[60, 25], [[50, 30], [70, 20]], (c, p) => ({ p: `A $${c} game is ${p}% off. What is the sale price?`, r: `$${c - (c * p) / 100}`, w: `$${c - p}`, why: `${p}% of $${c} is $${(c * p) / 100}, and ${c} − ${(c * p) / 100} = ${c - (c * p) / 100}.`, fact: `${p}% off means you still pay ${100 - p}% of the price.` })],
  y5_joined_squares: [[3, 5], [[4, 3], [5, 2]], (n, s) => ({ p: `Join ${n} squares with ${s} cm sides in a row. What is the perimeter?`, r: `${2 * (n + 1) * s} cm`, w: `${4 * n * s} cm`, why: `Joined sides are inside, so count only the ${2 * (n + 1)} outside sides.`, fact: 'Joining shapes keeps their total area but makes the perimeter shorter.' })],
  y5_below_zero: [[4, 9], [[6, 11], [3, 10]], (a, b) => ({ p: `It is −${a}°C at dawn, then warms by ${b}°C. What is it now?`, r: `${b - a}°C`, w: `${a + b}°C`, why: `It takes ${a} degrees to reach zero, then ${b - a} more.`, fact: 'Water freezes at 0°C, so temperatures below zero mean ice and frost.' })],
};

/** Checks the rule against the original question and returns the other versions, with only the fields that change. */
export function variantsOf(q) {
  const rule = RULES[q.topicId];
  if (!rule) return undefined;
  const [original, others, write] = rule;
  const build = (numbers) => {
    const { p, r, w, why, fact, explain, abacus, er, ew } = write(...numbers);
    const right = q.correct === 'right';
    const all = {
      prompt: p,
      left: String(right ? w : r),
      right: String(right ? r : w),
      why,
      fact,
      explain,
      abacus,
      emojiLeft: right ? ew : er,
      emojiRight: right ? er : ew,
    };
    return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined));
  };
  for (const [field, value] of Object.entries(build(original))) {
    if (JSON.stringify(value) !== JSON.stringify(q[field])) {
      throw new Error(`Variant rule ${q.topicId} does not give back the original ${field}:\n  rule: ${JSON.stringify(value)}\n  bank: ${JSON.stringify(q[field])}`);
    }
  }
  // Only what changes; the rest comes from the original
  return others.map((numbers) =>
    Object.fromEntries(Object.entries(build(numbers)).filter(([field, v]) => JSON.stringify(v) !== JSON.stringify(q[field])))
  );
}
