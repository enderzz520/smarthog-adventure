// Variant check: every maths and Soroban question with other numbers has exactly one right answer, a different wrong one,
// numbers that suit the island, and the wording and size of the original. Then: numbers change every time, and mastery.
// The answers are worked out here a second time, from the printed text only, not with the rules that wrote them.
// Run: npm run check:variants
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { RULES, variantsOf } from '../questions/variants.mjs';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/[\w/]+$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
const A = await import('../src/game/adaptive.ts');
const { doorQuestion } = await import('../src/game/bosses.ts');
const L = await import('../src/learning.ts');
const S = await import('../src/storage.ts');
const T = await import('../src/today.ts');
const { pickPracticeSheet } = await import('../src/practice.ts');
const { localDateKey, shiftDateKey } = await import('../src/rewards.ts');

const load = async (age) => JSON.parse(fs.readFileSync(new URL(`../src/data/islands/${age}.json`, import.meta.url)));
const islands = await Promise.all([6, 7, 8, 9, 10].map(load));
const all = islands.flatMap((i) => i.stages.flatMap((s) => s.questions.map((q) => ({ ...q, age: i.age }))));

/* ---------- 1. Answers, worked out from the printed text ---------- */

const NUM = '(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?';
const plain = (s) => s.replace(/(\d),(?=\d{3})/g, '$1').replaceAll('−', '-').replaceAll('×', '*').replaceAll('÷', '/');
const nums = (s) => (s.match(new RegExp(NUM, 'g')) ?? []).map((x) => Number(x.replaceAll(',', '')));
/** Value of "3 + 4 × 2", "1 1/2", "35%" */
const ev = (s) => Function(`return ${plain(s).replace(/(\d) (\d+)\/(\d+)/g, '($1+$2/$3)').replace(/([\d.]+)%/g, '($1/100)').replace(/(?<![\d.])0+(?=\d)/g, '')}`)();
/** First number in an option, as a fraction, mixed number or with a sign */
const val = (s) => {
  const m = plain(s).match(/^\D*?(-?)(\d+) (\d+)\/(\d+)|^\D*?(-?)(\d+)\/(\d+)|^\D*?(-?)(\d+(?:\.\d+)?)([¼½¾]?)/);
  if (!m) return NaN;
  const v = m[2] ? +m[2] + m[3] / m[4] : m[6] ? m[6] / m[7] : +m[9] + ({ '¼': 0.25, '½': 0.5, '¾': 0.75 }[m[10]] ?? 0);
  return m[1] || m[5] || m[8] ? -v : v;
};
const near = (a, b) => Math.abs(a - b) < 1e-9;
const sum = (list) => list.reduce((a, b) => a + b, 0);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const WORDS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SHARE = { half: 2, third: 3, quarter: 4, fourth: 4, fifth: 5, sixth: 6 };
const word = (s) => WORDS.findIndex((w) => new RegExp(`\\b${w}\\b`, 'i').test(s));
const roman = (s) => [...s].reduce((t, c, i, l) => ((v) => t + (v < (R[l[i + 1]] ?? 0) ? -v : v))(R[c]), 0);
const R = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
const min = (h, m) => h * 60 + m;
const clockOf = (s) => ((n) => min(n[0], n[1]))(s.match(/(\d+):(\d+)/).slice(1).map(Number));
const true_ = (s) => { const m = s.match(/^(.+?)\s*([<>=])\s*(.+)$/); const [a, b] = [ev(m[1]), ev(m[3])]; return m[2] === '=' ? near(a, b) : m[2] === '<' ? a < b : a > b; };
const same = (n, q) => (s) => near(ev(s), ev(q.prompt.match(/(?:equals|as|=|is) .*?(\d[^?]*)\?/)[1]));
const calc = (n, q) => ev(q.prompt.match(/(\d[\d,.]*(?: \d+\/\d+|\/\d+)?(?: [-+−×÷] \d[\d,.]*(?: \d+\/\d+|\/\d+)?)+)/)[1]);
const next = (n) => n.at(-1) + n.at(-1) - n.at(-2);
const both = (q) => [val(q.left), val(q.right)];
const biggest = (n, q) => Math.max(...both(q));
const round = (to) => (n) => Math.floor(n[0] / to + 0.5) * to;
/** The value of the digit asked for in "In 362, what is the 3 worth?" */
const place = (n) => n[1] * 10 ** (String(n[0]).length - 1 - String(n[0]).indexOf(n[1]));
const beadSum = (n) => n[0] + n[1];

/** Numbers of the prompt, and the question -> the answer: a value, the exact text, or a test an option must pass */
const SOLVE = {
  mt_H4BfdHIdhD: (n) => n[1] - n[0],
  y2_coins_total: (n) => n[0] + n[0] + n[1],
  y2_equal_groups: (n) => n[0] * n[1],
  y2_half_past: (n) => (s) => clockOf(s) === min(n[0], 30),
  y2_picture_graph: (n) => n[0] * n[1],
  y2_metre: (n) => n[0] * 100,
  y2_share: (n) => n[0] / n[1],
  y2_make_100: (n) => n[1] - n[0],
  y2_notes: (n) => n[0] + n[0] + n[1],
  y2_quarter_to: (n) => (s) => clockOf(s) === n[0] * 60 - 15,
  y2_graph_total: sum,
  y2_quarter_group: (n) => n[0] / 4,
  y2_coins_dollar: (n) => (n[1] * 100) / n[0],
  y2_longer_cm: (n) => n[0] - n[1],
  y2_weeks: (n) => n[0] * 7,
  y2_graph_fewer: (n) => n[0] - n[1],
  y2_minutes_later: (n) => (s) => clockOf(s) === min(n[0], n[1]) + n[2],
  y2_two_digit_sum: sum,
  y2_need_more: (n) => n[1] - n[0],
  y2_change_20: (n) => n[1] - n[0],
  y2_pizza_left: (n) => 1 - n[0] / n[1],
  y2_most_votes: (n) => ['Apples', 'Grapes', 'Pears'][n.indexOf(Math.max(...n))],
  y2_round_dollar: (n) => Math.round(n[0]),
  y2_count_tens: (n) => n[0] / 10,
  y2_wheels: (n) => n[0] * n[1],
  'mt_ezc2m_0dzN': (n) => n[1] - n[0],
  'mt_ehGS_uVSJv': (n) => (s) => near(ev(s), n[0]),
  'mt_oIzycTBeE4': () => true_,
  'mt_PpWSHA-0kv': beadSum,
  'mt_QCgbiVrwnp': same,
  'mt_Zx1xZM-RbX': () => (s) => ev(s) === 10,
  'mt_Eqk6oSbySH': sum,
  'mt_aHAM29nidj': next,
  'mt_W3VOAuFwVw': next,
  'mt_1VSfm9yiLn': sum,
  'mt_VhBH8wrFC6': (n) => n[0] - n[1],
  'mt_hyvHv2BCwb': (n, q) => (s) => Object.keys(SHARE).filter((k) => `${q.left} ${q.right}`.includes(k)).every((k) => SHARE[k] >= SHARE[s.split(' ')[1]]),
  'mt_cFltwUQi-d': (n) => n[2] / n[1],
  'mt_Xp-rj46S2w': (n) => (s) => SHARE[s.split(' ')[1]] === n[0],
  'mt_EBYGhd8X3x': (n) => (s) => ev(s) === n[0] + n[1],
  'mt_f67qGDhyfi': (n) => n[0] + n[1],
  'mt_HNOPGJYiRK': (n) => `${n[0]}:15`,
  'mt_pbuhUQJjtt': (n) => n[0] * 100,
  'mt_AF2BeFQwfX': (n) => (s) => word(s) * 10 === n[0],
  'mt_6J1wmCWf41': (n) => n[0] - n[1],
  'mt_0u4KLbvBa1': () => (s) => s % 2 === 0,
  'mt_C9ZfT-4cgn': same,
  'mt_HhuSDxwDNM': calc,
  'mt_76SPWvdI7r': (n, q) => ((m) => TENS.indexOf(m[1]) * 10 + WORDS.indexOf(m[2]))(q.prompt.match(/is (\w+)-(\w+)/)),
  'mt_THl9GLxwoL': (n) => `${n[1]} ${String(n[0]).indexOf(n[1]) ? 'ones' : 'tens'}`,
  'mt__t4afSyZRm': calc,
  'mt_OkSJfrmFb_': next,
  'mt_DW2D1c0fKx': (n) => (s) => nums(s)[0] === Math.max(...n),
  'mt_9L3NQqgqRd': (n, q) => (s) => Math.abs(s - n[0]) === Math.min(...both(q).map((v) => Math.abs(v - n[0]))),
  'mt_Bt-iORUzdO': (n) => (s) => ev(s) === n[0],
  'mt_kJGCjnuelW': calc,
  'mt_kw7xmp68rU': beadSum,
  'mt_glPPG-kTQY': calc,
  'mt_fZTn0W_iZR': (n) => n[2] + n[3],
  'mt_U0waNfD8PB': () => true_,
  'mt_BFJ-ch_8QU': (n) => (s) => true_(`${n[0]} ${s} ${n[1]}`),

  'mt_cChv2j_-Da': calc,
  'mt_19j_5AuuQI': (n) => `Back to ${n[0] - n[1]}`,
  'mt_TiQbi027PE': calc,
  'mt_3JgrHY221M': beadSum,
  'mt_yTWxkzzoOZ': (n) => n[0] - n[1] + n[2],
  'mt_IzQvs7k_sE': next,
  'mt_ndGqFPWyen': (n) => `${n[0]} of ${n[1]} equal pieces`,
  'mt_Kr3IyA6m-O': (n) => `${n[2] / n[3] < 0.5 ? 'Before' : 'After'} the half`,
  'mt_Ep7TDFuYUa': (n) => n[0] / n[1],
  'mt_IfEgu0X449': biggest,
  'mt_dXq9VWm31W': (n) => (s) => ev(s) === n[0] - n[1],
  'mt_5J2quSTspi': (n, q) => roman(q.prompt.match(/is ([IVXLCDM]+)\?/)[1]),
  'mt_6_O6THdEDK': (n) => `${Math.round(n[1] * 100 - n[0] * 100)}c`,
  'mt_e4x3l2JeLI': (n) => n[1] - n[0],
  'mt_mayItsxMUu': (n) => `${n[0]} things were ${n[1]} cm`,
  'mt_tVvZVWO5d6': (n) => n[1] - n[0],
  'mt_UNzojLkNdm': (n) => (s) => { const [a, b] = s.toLowerCase().split(' minutes to '); return WORDS.indexOf(b) * 60 - WORDS.indexOf(a) === min(n[0], n[1]); },
  'mt_4emC463IyW': (n) => min(n[2], n[3]) - min(n[0], n[1]),
  'mt_xWg0lI_gG4': (n) => n[0] - n[1],
  'mt_DLcEzmmj2r': (n) => n[0] - n[1],
  'mt_iQYPw8bMfN': (n) => n[2] - n[0] - n[1],
  'mt_y1n0Zwhoca': (n) => n[0] * n[1],
  'mt_gtTl3R5buH': (n) => `${n[0]} bags with ${n[1]} each`,
  'mt_iNdrM2-oJf': (n) => `Share ${n[0]} into ${n[1]} groups`,
  'mt_wQ89AEXhz3': calc,
  'mt_2jbUekyTu4': (n) => n.at(-1) + n[0],
  'mt_Zdv-b-iW5K': (n) => n[1] / n[0],
  'mt_aPBzD28_mT': place,
  'mt_ewmuMMPAzP': calc,
  'mt_SrrsLiJkr3': calc,
  'mt_XuHmIn2xje': (n) => n[1] - n[0],
  'mt_zxST3MarI9': (n) => `Take away ${n[2] - n[1]}`,
  'mt_M2v1A9OEuM': next,
  'mt_FAXjFkgG6X': (n) => `Only ${['ones', 'tens', 'hundreds'].filter((_, i) => String(n[0]).at(-1 - i) !== String(n[0] + n[1]).at(-1 - i)).join()} change`,
  'mt_RKeheOL9uo': (n) => n[0] + n[1] - n[2],
  'mt_AQcVRBddko': (n) => (s) => true_(`${n[0]} ${s} ${n[1]}`),
  'mt_6oxQPNLHNv': beadSum,
  'mt_wE7-Gs9ENL': (n) => 4 * n[0],
  'mt_F_zEAJ8VIo': (n) => n[0] * 100 + n[1] * 10 + n[2],
  'mt_izien3ZX51': beadSum,
  'mt_oDU_8zMZjp': calc,
  'mt_98c2qwEF7Q': (n, q) => sum([...q.prompt.matchAll(/(\w+) \$(\d+)/g)].map((m) => WORDS.indexOf(m[1]) * m[2])),
  'mt_VFsuftfvYM': calc,

  'bonus_ab_02': (n) => 5 + n[0],
  'bonus_ab_03': (n, q) => word(q.prompt),
  'bonus_ab_06': (n) => (s) => (s.includes('Heaven') ? 5 : 0) + val(s) === n[0],
  'bonus_ab_07': (n) => n[0] * 10 + n[1],
  'bonus_ab_08': (n) => n[0] * 10 + 5,
  'bonus_ab_18': beadSum,
  'bonus_ab_19': beadSum,
  'bonus_ab_22': beadSum,
  'bonus_ab_20': (n) => n[0] - n[1],
  'bonus_ab_21': (n) => n[0] - n[1],
  'bonus_ab_33': calc,

  'mt_HFRYjTb-Z5': calc,
  'mt_7rJM8eWUfw': (n) => n[2] + n[0],
  'mt_r8XnXwRA6g': (n) => n[0] * (n[1] - n[2]),
  'mt_09sySPqM9Z': (n) => (s) => near(ev(s), n[0] / n[1]),
  'mt_AYzE1EAvI0': (n) => n[0],
  'mt_CBHwluE6Lp': calc,
  'mt_3y7xKP9MjU': (n) => (n[0] * n[1]) / n[2],
  'mt_doX1BhmFgk': (n) => n[1] + 0.01,
  'mt_HnKbuCliNS': biggest,
  'mt_W17Kbwm0-u': (n) => `${n[1]} ${String(n[0]).split('.')[1].indexOf(n[1]) === 1 ? 'hundredths' : 'tenths'}`,
  'mt_TqDq6jyOmL': (n) => n[0] / n[1],
  'mt_DRlbMok2lT': (n) => n[0] / n[1],
  'mt_Fl7b8q9pI1': round(1),
  'mt_IegHBHERVa': biggest,
  'mt_kDMKJ5Ztt6': calc,
  'mt_wB-GBDkoNr': (n) => n[0] * 25,
  'mt_hR2Y7NhMSY': (n) => n[0],
  'mt_jBQS-CicNn': (n) => n[0],
  'mt_i5_HnoFOYw': (n) => (s) => { const [x, y] = nums(s); return x === n[0] && y < n[1]; },
  'mt__Itf4aQZUj': calc,
  'mt_a3dov8CZkq': (n) => n[5] - n[3] * n[4],
  'mt_mywsN77hGZ': (n) => `${n[0] * n[1]} cm²`,
  'mt_d8al9JcajP': (n) => (s) => ((m) => m[0] * 60 + m[1])(nums(s)) === n[0],
  'mt_Cqm8iy48UI': (n) => min(n[2], n[3]) - min(n[0], n[1]),
  'mt_ghK1mnEstc': (n) => n[0] + 0.25,
  'mt_GzcJEVkNRn': (n) => n[0] * n[1],
  'mt_aivrWs6jrS': () => 0.5,
  'mt_K3R0yaHVcx': (n) => (s) => true_(s) && s.includes('×') && ev(s.split('=')[0]) === n[0] * n[1],
  'mt_AQo4u7O4sM': (n) => (s) => ev(s) === n[0] * (n[1] + n[2]),
  'mt_3VmBdlAeOZ': (n) => n[0],
  'mt_eMtV6tBSJm': (n) => n[0] * n[1] + n[2] * n[3],
  'mt_IL86kadLSS': (n) => (s) => clockOf(s) + n[0] === min(n[1], n[2]),
  'mt_mFJ-2ZF6Tk': (n, q) => (s) => { const g = (x) => val(x) * (x.includes('kg') ? 1000 : 1); return g(s) === Math.max(g(q.left), g(q.right)); },
  'mt_NSC3LT_-ch': (n) => (s) => val(s) * (s.includes('mL') ? 1 : 1000) === n[0] * 500,
  'mt_WfrE_4r-kY': (n, q) => (s) => clockOf(s) === clockOf(q.prompt) - 720,
  'mt_WtcFrxGOgw': (n) => n[0] - n[1],
  'mt_SmghasIvbT': (n) => n[2] - n[0] * n[1],
  'mt_eiB3-6pu6a': (n) => n[0] / n[1],
  'mt_GDG9_SZmsO': (n) => (s) => true_(s) && s.includes('×') && s.startsWith(`${n[1]} `),
  'mt_K5jM7vlVhA': calc,
  'mt_18fK9sQdIz': calc,
  'mt_Lb2ZnMdkYR': (n) => (s) => ev(s) === n[0] * n[1] - n[2] * n[3],
  'mt_AR-K72OIIO': (n) => n[0] * n[1],
  'mt_nZkL5-XjRX': (n) => (s) => nums(s)[0] * nums(s)[1] === n[0],
  'mt_U4cIBXVug4': (n) => n[0] * n[1],
  'mt_zQfWqImxva': (n) => (n.at(-1) % 2 ? n.at(-1) + 1 : n.at(-1) / 2),
  'mt_A-FyLLLLzy': (n) => (s) => {
    const kinds = [0, 1, 2, 3].map((i) => ((n[0] + i * n[1]) % 2 ? 'odd' : 'even'));
    return s.toLowerCase() === kinds.join(', ') || (new Set(kinds).size === 1 && s === `Always ${kinds[0]}`);
  },
  'mt_jY7uf0Cb7o': place,
  'mt_mpS-JK_p_m': calc,
  'mt_CDa5AVakLE': (n) => n[0] - n[1] + n[2],
  'mt_ish_uH8vZe': (n) => (s) => (n[0] * n[1] === n[2] ? s.startsWith('Yes') : s.startsWith('No') && Math.abs(val(s) / (n[0] * n[1]) - 1) < 0.1),
  'mt_pjfmCMMPjO': calc,
  'mt_9XVFje6Tyr': (n) => n[1] - n[0],
  'mt_lC_Q5mSL_I': calc,
  'mt_MewIRdzpzz': (n, q) => roman(q.prompt.match(/numeral ([IVXLCDM]+)\?/)[1]),
  'mt_MHaiUd2FLA': biggest,
  'mt_NLSfvB9vUl': round(10),
  'mt_anAe11HAEH': (n) => (n[2] - n[1]) / n[0],
  'mt__sMrmOv3bx': round(1000),
  'mt_vXRzMbiPff': (n) => n[0] - n[1],
  'mt_J4j7d3iAfg': (n, q) => { const faces = (s) => [1, 2, 3, 4, 5, 6].filter((f) => (/even/.test(s) ? f % 2 === 0 : f === word(s))).length; return faces(q.left) > faces(q.right) ? q.left : q.right; },
  'mt_UcGn2hjhYU': (n, q) => (s) => { const p = (x) => nums(x)[0] / sum(nums(x)); return p(s) === Math.max(p(q.left), p(q.right)); },

  'bonus_ab_09': (n) => 50 + n[0],
  'bonus_ab_10': (n) => n[0] * 10,
  'bonus_ab_11': (n) => 90 + n[0],
  'bonus_ab_12': (n) => n[0] * 100 + n[1] * 10 + n[2],
  'bonus_ab_27': beadSum,
  'bonus_ab_28': (n) => n[0] - n[1],
  'bonus_ab_29': beadSum,
  'bonus_ab_30': beadSum,
  'bonus_ab_31': (n) => n[0] - n[1],
  'bonus_ab_32': beadSum,
  'bonus_ab_34': calc,
  'bonus_ab_35': calc,
  'bonus_ab_36': calc,
  'bonus_ab_37': calc,
  'bonus_ab_38': calc,
  'bonus_ab_39': calc,
  'bonus_ab_40': (n) => 2 * n[0],

  'mt_qwFJvRRucu': (n) => [...n].sort((a, b) => a - b)[2],
  'mt_Yw1_4Nfsql': calc,
  'mt_RX7PZgjX9q': (n, q) => (s) => { const p = (x) => nums(x)[0] / nums(x)[1]; return p(s) === Math.max(p(q.left), p(q.right)); },
  'mt_talf-sLn9a': (n) => n[3] * 10 + n[4],
  'mt_ebPelt-qAl': (n) => n[0] / n[1],
  'mt_Ii1hV4V5ql': (n) => Math.floor(n[0] * 10 + 0.5) / 10,
  'mt_kdWoAel3Zl': (n) => n[0],
  'mt_933BohS9BH': biggest,
  'mt_NaqEP8xDhZ': calc,
  'mt_sA2OvTiech': (n) => n[0] - n[1],
  'mt_SXbZ3bC9z7': biggest,
  'mt_TgHxujL81r': calc,
  'mt_HJA2Oz-Zh1': (n) => Math.ceil((n[0] * n[1]) / n[2]),
  'mt_VgOePicFYK': (n) => (s) => near(ev(s), n[0] / n[1]),
  'mt_-V7EnqU7gG': calc,
  'mt_o_p-3tCxiM': (n) => n[0] + n[1] / n[2],
  'mt_70qDTI14td': calc,
  'mt_ZLqYE7la4Z': (n) => n[0] + n[1] / n[2] + n[3] + n[4] / n[5],
  'mt_ZM9mhHsyYZ': (n) => n[0] / 100,
  'mt_4ubP_RMg9o': (n) => n[0] * 0.75,
  'mt_KFKUR_gBg_': (n) => n[0] / 2 - n[1],
  'mt_LBT-9jz7kR': (n) => (n[0] > 180 && n[0] < 360 ? 'Reflex' : n[0] > 90 && n[0] < 180 ? 'Obtuse' : '?'),
  'mt_4MFUAsbx_6': (n, q) => (s) => (q.prompt.includes('obtuse') ? val(s) > 90 : val(s) < 90),
  'mt_oqziWKry-L': (n) => n[0] - n[1],
  'mt_2ESZh70NyS': (n) => (s) => s === `Only 1/${n[1]} is missing`,
  'mt_jCy07DyBNU': (n) => n[1] / 20,
  'mt_42QD6nYjiZ': (n) => n[0] / n[1] - n[2] / n[3],
  'mt_5HV4mbgSGH': (n) => n[0] / n[1],
  'mt_d7XktBQPxm': (n) => `${n[0] * n[1] * n[2]} cm³`,
  'mt_n0AlyLQwC9': sum,
  'mt_p6MhZJYYPN': (n) => n[0] * 1.6,
  'mt_SOM6Imm2sO': (n) => (n[0] + n[1]) / 2,
  'mt_FHIAv6dfhU': (n) => (s) => n.every((x) => x % s === 0),
  'mt_hlGKg5M7qJ': (n) => n[0] * 100,
  'mt_gxCIASSezX': (n) => n[0] ** 3,
  'mt_xfwv0M83mJ': (n) => (s) => n[0] % s === 0,
  'mt_0Wg5F97osg': (n) => (s) => sum(nums(s)) === n[0] && nums(s).every((x) => Number.isInteger(Math.sqrt(x))),
  'mt_MCu_SNg_OW': (n) => Math.floor(n[1] / n[0]),
  'mt_oxfxzbat3k': (n) => ((n[0] + n[1]) % 2 ? 'An odd number' : 'An even number'),
  'mt_q9EaJc2FP8': calc,
  'mt_CUmjcE7W6c': (n) => n[0] / n[1],
  'mt_Qe2PsFmSAH': (n, q) => (s) => { const each = (x) => { const [size, price] = nums(x); return price / (x.includes('kg') ? size * 1000 : size); }; return each(s) === Math.min(each(q.left), each(q.right)); },
  'mt_p-nbe0w_lf': (n) => Math.ceil(n[1] / n[0]),
  'mt_GpltXPoaoc': calc,
  'mt_ZOJ6EbdPOb': (n) => (n[1] / n[0]) * n[2],
  'mt_8xVHooT4aI': (n) => `${n[0] * n[1]} m²`,
  'mt_QqG6IdmTSE': (n) => n[0] / n[1],
  'mt_MWXPiaTnEu': calc,
  'mt_-F_Lv_apzH': (n) => n[2] - n[0] - n[1],
  'mt_5NwqN6pf_A': round(10000),
  'mt_G3sVFQNCme': (n) => n[0] + n[1],
  'mt_JwP9QFv6gQ': biggest,
  'mt_tAtMET4EIU': beadSum,
  'mt_xMt1TLTs--': round(1000),
  'mt_ePXg_XyCKU': (n) => (n[2] / n[1]) * n[0],
  'mt_ESgc4YBw-a': (n) => `${n[0]} out of ${n[0] + n[1]}`,

  y5_times_tens: calc,
  y5_fraction_to_decimal: (n) => n[0] / n[1],
  y5_film_finish: (n) => (s) => s.endsWith(' pm') && clockOf(s) + 720 === min(n[0], n[1]) + min(n[2], n[3]),
  y5_fence: (n) => `${n[0] + n[1] + n[0] + n[1]} m`,
  y5_best_estimate: (n) => Math.round(sum(n) / 100) * 100,
  y5_balance: (n) => (s) => near(n[0] + ev(s), n[1] - n[2]),
  y5_count_fractions: (n) => n[6] + 1 / n[2],
  y5_odd_product: (n) => (s) => s === ((n[0] * n[1]) % 2 ? 'An odd number' : 'An even number'),
  y5_ticket_change: (n) => n[2] - n[0] * n[1],
  y5_picture_graph: (n) => n[0] * (n[1] + 0.5),
  y5_zero_ones: (n) => n[0] * 10 + n[1] / 10 + n[2] / 100,
  y5_known_fact: (n) => n[3] / n[4],
  y5_carry_product: calc,
  y5_longer_decimal: biggest,
  y5_product_factors: (n) => (s) => s.includes('×') && ev(s) === n[0],
  y5_angle_names: (n) => (s) => { const a = n[0] + n[1]; return s === (a < 90 ? 'Acute' : a === 90 ? 'Right' : a < 180 ? 'Obtuse' : 'Reflex'); },
  y5_undo_division: (n) => (s) => ev(s) / n[0] === n[1],
  y5_small_percent: (n) => n[0] / 100,
  y5_track: biggest,
  y5_mode: (n) => (s) => { const count = (x) => n.filter((v) => v === x).length; return count(Number(s)) === Math.max(...n.map(count)); },
  y5_mixed_units: (n, q) => (s) => { const cm = (x) => ((m) => (m.length > 1 ? m[0] * 100 + m[1] : m[0] * 100))(nums(x)); return cm(s) === Math.max(cm(q.left), cm(q.right)); },
  y5_long_multiply: calc,
  y5_grid_move: (n) => `(${n[0] + n[2]}, ${n[1] - n[3]})`,
  y5_ten_times_total: (n) => n[3] / n[4],
  y5_shirt_estimate: (n) => n[0] * Math.round(n[1]),
  y5_add_related: calc,
  y5_lawn_pond: (n) => `${n[0] * n[1] - n[2] * n[3]} m²`,
  y5_multiple_both: (n) => (s) => /^\d+$/.test(s) && n.every((x) => s % x === 0),
  y5_books_budget: (n) => (s) => val(s) * n[0] <= n[1] && (val(s) + 1) * n[0] > n[1],
  y5_later_bus: (n, q) => (s) => { const at = (x) => clockOf(x) + (x.endsWith('pm') ? 720 : 0); return at(s) === Math.max(at(q.left), at(q.right)); },
  y5_between_tenths: (n) => (n[0] + n[1]) / 2,
  y5_test_scores: (n, q) => (s) => { const p = (x) => (x.includes('%') ? val(x) / 100 : nums(x)[0] / nums(x)[1]); return p(s) === Math.max(p(q.left), p(q.right)); },
  y5_easy_product: (n) => (s) => s.includes('×') && ev(s) === n[0] * n[1],
  y5_protractor: (n) => n[1] - n[0],
  y5_first_shared: (n) => { let m = n[0]; while (m % n[1]) m += n[0]; return m; },
  y5_nearest_whole: (n, q) => (s) => { const off = (x) => Math.abs(val(x) - n[0]); return off(s) === Math.min(off(q.left), off(q.right)); },
  y5_shop_change: (n) => n[3] - n[2] - n[0] * n[1],
  y5_side_from_area: (n) => `${2 * n[1] + (2 * n[0]) / n[1]} cm`,
  y5_marble_chance: (n) => n[0] / sum(n),
  y5_split_bill: (n) => (s) => near(val(s) * n[0], n[1]),
  y5_equal_products: (n) => (s) => n[0] * ev(s) === n[1] * n[2],
  y5_full_cups: (n) => (s) => val(s) * n[0] <= n[1] * 1000 && (val(s) + 1) * n[0] > n[1] * 1000,
  y5_ribbon_left: (n) => n[2] - n[0] / n[1],
  y5_better_juice: (n) => (s) => s === `The ${n[1] / n[0] < n[3] / n[2] ? n[0] : n[2]} L bottle`,
  y5_ferry_time: (n) => (s) => { const [h, m] = nums(s); return h * 60 + m === min(n[2], n[3]) - min(n[0], n[1]); },
  y5_order_decimals: () => (s) => nums(s).length === 3 && nums(s).every((x, i, l) => i === 0 || x > l[i - 1]),
  y5_which_sentence: (n) => (s) => /[×÷]/.test(s) && near(ev(s), (n[0] * n[1]) / n[2]),
  y5_empty_tank: (n) => ((n[1] - n[0]) * 100) / n[1],
  y5_reasonable: (n) => (s) => s.startsWith('No') && n[2] / val(s) > 5 && Math.abs(val(s) / (n[0] * n[1]) - 1) < 0.1,
  y5_rope_pieces: (n) => n[0] / n[1],
  y5_area_and_perimeter: (n) => (s) => { const [a, b] = nums(s); return a * b === n[0] && 2 * (a + b) === n[1]; },
  y5_multiple_of_nine: () => (s) => /^\d+$/.test(s) && s % 9 === 0,
  y5_pin_drops: (n) => (n[0] / n[1]) * 100,
  y5_order_fractions: () => (s) => { const f = s.split(', ').map(ev); return f.length === 3 && f.every((x, i) => i === 0 || x > f[i - 1]); },
  y5_tap_rate: (n) => (n[1] * n[2]) / n[0],
  y5_split_product: (n) => (s) => n[0] * n[1] === n[2] * n[3] - n[4] * ev(s),
  y5_fourth_corner: (n) => `(${n[0]}, ${n[5]})`,
  y5_hike: (n) => n[0] + n[1] / n[2] + n[3] + n[4] / n[5],
  y5_clock_angle: (n) => (n[0] / 12) * 360,
  y5_crossing_lines: (n) => n[0],
  y5_brackets: (n, q) => ev(q.prompt.match(/is (.+)\?/)[1]),
  y5_double_and_add: (n) => (s) => 2 * ev(s) + n[0] === n[1],
  y5_past_midnight: (n) => (s) => /^\d\d:\d\d$/.test(s) && clockOf(s) === (min(n[0], n[1]) + min(n[2], n[3])) % 1440,
  y5_spreadsheet: (n) => (s) => s.startsWith(`${n[0]} ÷ `) && Number.isInteger(ev(s)),
  y5_plant_growth: (n) => (n[1] - n[0]) / n[2],
  y5_discount: (n) => (n[0] * (100 - n[1])) / 100,
  y5_joined_squares: (n) => `${2 * n[0] * n[1] + 2 * n[1]} cm`,
  y5_below_zero: (n) => (s) => s.endsWith('°C') && val(s) - n[1] === -n[0],
};

/** Every "a + b = c" in the explanations has to be true too */
const TERM = `(?:${NUM})(?: \\d+/\\d+|/\\d+)?%?`;
const EQUATION = new RegExp(`(?<![\\d.,/:$])(${TERM}(?:\\s*[-+−×÷]\\s*${TERM})*)\\s*=\\s*(?=(${TERM}(?:\\s*[-+−×÷]\\s*${TERM})*)(?![\\d/½¼]))`, 'g');
let equations = 0;
function checkEquations(q, where) {
  for (const text of [q.why, q.fact, q.explain]) {
    for (const [, a, b] of (text ?? '').matchAll(EQUATION)) {
      assert.ok(near(ev(a), ev(b)), `${where}: ${a} = ${b}`);
      equations++;
    }
  }
}

const LIMIT = { 6: 120, 7: 1000, 8: 10_000, 9: 1_000_000, 10: 1_000_000 };
/** Below zero is the skill itself here */
const NEGATIVE_OK = new Set(['mt_vXRzMbiPff']);
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/gi;
/** Adding hundreds, tens or ones is the point here */
const OTHER_SIZE_OK = new Set(['mt_FAXjFkgG6X']);
/** The wording with every number taken out */
const wording = (s) => s.replace(NUMBER_WORDS, '#').replace(/#-#/g, '#').replace(/\b[IVXLCD]{2}\b/, '#').replace(/\b(acute|obtuse) angle/, 'angle').replace(/\d[\d,.]*\d|\d/g, '#');
const lengths = (s) => (s.match(/\d[\d,.]*\d|\d/g) ?? []).map((x) => x.replace(/\D/g, '').length);

const right = (q) => q[q.correct];
const wrong = (q) => q[q.correct === 'left' ? 'right' : 'left'];
const math = all.filter((q) => /Math|Abacus/.test(q.subject));
const varied = math.filter((q) => q.variants);
const total = { topics: math.length, withVariants: varied.length, unchanged: math.length - varied.length, variants: 0 };
assert.deepEqual(varied.map((q) => q.topicId).sort(), Object.keys(RULES).sort(), 'every rule belongs to a maths or Soroban topic');
assert.ok(all.every((q) => !q.variants || RULES[q.topicId]));

const passes = (expected, text) => {
  if (typeof expected !== 'function') return typeof expected === 'number' ? near(val(text), expected) : text === expected;
  try {
    return Boolean(expected(text));
  } catch {
    return false; // a door from another subject may hold no numbers at all
  }
};
for (const base of varied) {
  const { variants, ...bank } = base;
  assert.deepEqual(variants, variantsOf(bank), `${base.topicId}: run node scripts/build-islands.mjs`);
  assert.ok(variants.length >= 2, `${base.topicId} needs three versions`);
  const versions = [0, ...variants.map((_, i) => i + 1)].map((n) => A.withVariant(base, n));
  assert.equal(new Set(versions.map((q) => [q.prompt, q.left, q.right].join('|'))).size, versions.length, `${base.topicId} repeats itself`);
  for (const q of versions) {
    const where = `${q.age}/${q.topicId} v${q.variant}: ${q.prompt} [${right(q)} | ${wrong(q)}]`;
    const expected = SOLVE[q.topicId](nums(q.prompt), q);
    assert.ok(passes(expected, right(q)), `${where} right answer`);
    assert.ok(!passes(expected, wrong(q)), `${where} wrong answer is right too`);
    assert.notEqual(q.left.trim().toLowerCase(), q.right.trim().toLowerCase(), where);
    checkEquations(q, where);
    if (q.variant === 0) continue;
    total.variants++;
    assert.doesNotMatch([q.prompt, q.left, q.right, q.why, q.fact, q.explain].join(' '), /\ba (eigh|eleven|(8\d?|11|18)\b(?!,))/i, `${where} needs "an"`);
    const text = [q.prompt, q.left, q.right].join(' ');
    const bankText = [base.prompt, base.left, base.right].join(' ');
    assert.ok(Math.max(0, ...nums(text)) <= Math.max(LIMIT[q.age], ...nums(bankText)), `${where} too big`);
    assert.ok(NEGATIVE_OK.has(q.topicId) || ![q.left, q.right].some((s) => /^[−-]\d/.test(s)), `${where} below zero`);
    assert.doesNotMatch([text, q.why, q.fact, q.explain].join(' '), /undefined|NaN|null|Infinity|\d\.\d{4}/, where);
    assert.equal(wording(q.prompt), wording(base.prompt), where);
    const [mine, theirs] = [lengths(q.prompt), lengths(base.prompt)];
    assert.ok(mine.length === theirs.length && mine.every((n, i) => Math.abs(n - theirs[i]) <= (OTHER_SIZE_OK.has(q.topicId) ? 2 : 1)), `${where} other size of numbers`);
    for (const side of ['left', 'right']) assert.ok(q[side].length <= Math.max(base.left.length, base.right.length) + 6, `${where} option too long`);
    for (const field of ['why', 'fact', 'explain']) assert.equal(Boolean(q[field]), Boolean(base[field]), `${where} ${field}`);
    if (q.abacus && typeof expected === 'number') assert.equal(Number(q.abacus.join('')), expected, `${where} beads`);
  }
}

/* ---------- 2. Boss doors: the fake door is the question's own wrong answer, on either side ---------- */

let doors = 0;
for (const island of islands) {
  for (const stage of island.stages) {
    for (let start = 0; start < 3; start++) {
      const questions = stage.questions.map((q) => (q.variants ? A.withVariant(q, start) : { ...q }));
      for (const q of questions) {
        const seen = new Set();
        for (let i = 0; i < 6; i++) {
          const before = q.lastAsked ?? q.variant;
          const door = doorQuestion(questions, new Set(questions.filter((o) => o !== q).map((o) => o.topicId)), [], () => (i + 0.5) / 6);
          assert.equal(door.topicId, q.topicId);
          const own = A.withVariant(q, door.variant ?? 0);
          assert.deepEqual([door.prompt, right(door), wrong(door)], [own.prompt, right(own), wrong(own)]);
          if (own.base) assert.notEqual(door.variant, before, 'a Boss door has other numbers than the gate before it');
          seen.add(door.correct);
          doors++;
        }
        assert.equal(seen.size, 2, `${q.topicId}: the right door is always on the same side`);
      }
    }
  }
}

/* ---------- 3. Other numbers every time, whatever screen she meets the topic on ---------- */

const today = localDateKey();
const day = (n) => shiftDateKey(today, n);
let save = S.loadSave();
const stage = islands[1].stages[5];
const last = new Map();
for (let round = 0; round < 7; round++) {
  const fresh = stage.questions.map((q) => A.randomSides(A.freshNumbers(save, q)));
  for (const q of fresh.filter((x) => x.variant !== undefined)) {
    assert.notEqual(q.variant, last.get(q.topicId));
    last.set(q.topicId, q.variant);
  }
  save = A.noteShown(save, fresh);
  S.saveState(save); // quitting a run keeps what she saw
  save = S.loadSave();
}
assert.ok(last.size >= 2);
const topic = varied.find((q) => q.age === 7);
const rec = (ok, okDays, badDays = [], okVariants) => ({ age: 7, at: 1, ok, okDays, badDays, ...(okVariants ? { okVariants } : {}) });
const met = { learning: { daily: {}, topics: { [topic.topicId]: rec(false, [], [day(-1)]) } }, missedByIsland: {}, stageStars: { '7-0': 3 }, variantsShown: {} };
const numbersOf = (qs) => qs.find((q) => q.topicId === topic.topicId).variant;
assert.equal(numbersOf(await T.pickAdventureQuestions(met, load)), 1, 'answers from before variants were the original, so the next is another one');
assert.equal(numbersOf((await pickPracticeSheet({ ...met, variantsShown: { [topic.topicId]: [1, 5] } }, load)).questions), 2);
assert.equal((await T.pickLookBack({ ...met, variantsShown: { [topic.topicId]: [2, 5] } }, load)).missed.prompt, A.withVariant(topic, 2).prompt, 'the look back shows what she saw');
const sides = Array.from({ length: 400 }, () => A.randomSides(topic).correct).filter((s) => s === 'left').length;
assert.ok(sides > 120 && sides < 280, 'both sides come up');
for (const n of [0, 1, 2]) {
  const q = A.withVariant(topic, n);
  assert.equal(right(A.swapSides(q)), right(q));
}

/* ---------- 4. Mastered: two versions, two days, a week apart. Nothing learned before is lost ---------- */

const v = (map) => Object.fromEntries(Object.entries(map).map(([d, list]) => [day(Number(d)), list]));
const mastered = (days, versions, bad = []) => L.isMastered(rec(true, days.map(day), bad.map(day), versions && v(versions)));
assert.equal(mastered([-8, -1], { '-8': [0], '-1': [1] }), true);
assert.equal(mastered([-6, 0], { '-6': [0], 0: [1] }), false, 'six days is too soon');
assert.equal(mastered([-7, 0], { '-7': [0], 0: [1] }), true, 'seven days is enough');
assert.equal(mastered([-8, 0], { '-8': [1], 0: [1] }), false, 'the same numbers twice may be memory');
assert.equal(mastered([-8, -7, 0], { '-8': [0], '-7': [1], 0: [0] }), true);
assert.equal(mastered([-9], { '-9': [0, 1] }), false, 'two versions on one day are one day');
assert.equal(mastered([-9, -1], { '-9': [0], '-1': [1] }, [-3]), false, 'a miss starts again');
assert.equal(mastered([-9, -8]), true, 'mastered before variants stays mastered');
assert.equal(mastered([-9, -8, 0], { 0: [1] }), true);
assert.equal(mastered([-3, 0], { 0: [1] }), false, 'one old day follows the new rule');
assert.equal(L.rightOnTwoDays(rec(true, [day(-1), day(0)], [], v({ '-1': [0], 0: [1] }))), true, 'the Review Cove still clears after two days');

// Daily play: only five days are kept, but the first one is among them
store.clear();
save = S.loadSave();
const bank = topic.age;
let r = rec(true, [day(-12)], [], v({ '-12': [0] }));
let reached;
for (let n = -11; n <= 0; n++) {
  r = L.trimOkDays({ ...r, okDays: [...r.okDays, day(n)], okVariants: { ...r.okVariants, [day(n)]: [Math.abs(n) % 3] } }, 5);
  assert.ok(r.okDays.length <= 5);
  if (L.isMastered(r)) reached ??= n;
  else assert.equal(reached, undefined, 'once mastered, more right days never undo it');
}
assert.equal(reached, -5, 'mastered on the seventh day after the first');

// The report: variants -> mastered, no variants -> right on two days
const learning = { daily: {}, topics: { a: rec(true, [day(-8), day(0)], [], v({ '-8': [0], 0: [1] })), b: rec(true, [day(-8), day(0)]), c: rec(true, [day(-2), day(0)], [], v({ '-2': [0], 0: [1] })) } };
const report = L.weeklyReport({ learning, library: { readDays: [] } }, today, (id) => id !== 'b');
assert.deepEqual([report.mastered, report.twoDays, report.practising].map((l) => l.map((x) => x.id)), [['a'], ['b'], ['c']]);
assert.ok(L.isRecallDue(rec(true, [day(-7)], [], v({ '-7': [0] })), today) && !L.isRecallDue(rec(true, [day(-6)], [], v({ '-6': [0] })), today));

// A real run writes the version; an old save opens with the same stars, coins and number of mastered topics
const old = Object.fromEntries(varied.slice(0, 40).map((q, i) => [q.topicId, { age: q.age, at: i, ok: true, okDays: [day(-3), day(-2)], badDays: [] }]));
const KEY = 'marble_island_run_save_v1';
store.set(KEY, JSON.stringify({ heroId: 'marble', profiles: { marble: { coins: 321, xp: 900, stageStars: { '7-0': 3, '7-1': 2 }, learning: { daily: {}, topics: old } } } }));
save = S.loadSave();
const learned = (s) => Object.values(s.learning.topics).filter(L.isMastered).length;
assert.deepEqual([save.coins, save.xp, save.stageStars, learned(save), save.variantsShown], [321, 900, { '7-0': 3, '7-1': 2 }, 40, {}]);
const known = varied[0];
const asked = A.freshNumbers(save, known);
const fresh = A.withVariant(varied[60], 0);
const result = { age: bank, stageIndex: 0, isReview: true, won: false, stars: 0, clearedTopicIds: [asked.topicId], missedTopicIds: [], bonusAnswers: [{ topicId: fresh.topicId, age: fresh.age, ok: true, variant: 0 }] };
S.saveState(A.noteShown(save, [asked]));
save = S.recordStageResult(result, [asked]);
assert.deepEqual(save.learning.topics[asked.topicId].okVariants, { [today]: [1] });
assert.deepEqual(save.learning.topics[fresh.topicId].okVariants, { [today]: [0] });
assert.deepEqual([learned(save), save.coins], [40, 321]);

// Export, import and Merge keep it all; merging both ways ends the same, and again changes nothing
const raw = () => JSON.parse(store.get(KEY));
const iPadA = raw();
const codeOf = async (data) => (store.set(KEY, JSON.stringify(data)), S.exportSaveCode());
const mergeInto = async (data, code) => (store.set(KEY, JSON.stringify(data)), S.mergeImportedSave(await S.parseSaveCode(code)), raw());
const id = asked.topicId;
const iPadB = { deviceId: 'bbbbbbbb', profiles: { marble: { coins: 5, variantsShown: { [id]: [2, 9_999_999_999] }, learning: { topics: { [id]: { age: 6, at: 5, ok: true, okDays: [day(-1), today], badDays: [], okVariants: { [day(-1)]: [0], [today]: [2] } } } } } } };
S.applyImportedSave(await S.parseSaveCode(await codeOf(iPadA)));
for (const k of ['learning', 'variantsShown', 'stageStars', 'coins']) assert.deepEqual(raw().profiles.marble[k], iPadA.profiles.marble[k], `export and import ${k}`);
const mergedA = await mergeInto(iPadA, await codeOf(iPadB));
const mergedB = await mergeInto(iPadB, await codeOf(mergedA));
assert.deepEqual(mergedA.profiles.marble.learning.topics, mergedB.profiles.marble.learning.topics);
assert.deepEqual(mergedA.profiles.marble.variantsShown, mergedB.profiles.marble.variantsShown);
assert.deepEqual(mergedA.profiles.marble.learning.topics[id].okVariants[today], [1, 2]);
assert.equal(mergedA.profiles.marble.variantsShown[id][0], 2, 'the later device knows what she saw last');
assert.ok(Object.values(mergedA.profiles.marble.learning.topics).filter(L.isMastered).length >= 40);
assert.equal(mergedA.profiles.marble.coins, 321);
assert.deepEqual(await mergeInto(mergedA, await codeOf(iPadB)), mergedA);

/* ---------- 5. Voice: a clip for every version on both sides ---------- */

let clips = 0;
const missing = [];
for (const q of all) {
  for (const version of q.variants ? [0, 1, 2].map((n) => A.withVariant(q, n)) : [q]) {
    for (const x of [version, A.swapSides(version)]) {
      const file = `audio/tts/${q.age}/${A.voiceClip(x)}.mp3`;
      if (fs.existsSync(new URL(`../public/${file}`, import.meta.url))) clips++;
      else missing.push(file);
    }
  }
}
/* ---------- 6. The words on the doors are the words on the answer card and in the voice ---------- */

const words = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}.%$/+×÷=−-]+/gu, ' ').trim().replace(/\.$/, '');
const quoted = (s) => [...s.matchAll(/[“"]([^”"]+)[”"]|(?<![\p{L}\p{N}])[‘']([^’']+?)[’'](?!\p{L})/gu)].map((m) => m[1] ?? m[2]);
// Examples an explanation adds on purpose; every other quoted word must be in the question or on one of its doors
const EXAMPLES = new Set(['-ing', '-less', 'cat', 'hopeless', 'Buy now!', 'I have done it', 'As a', 'I want', 'the ball is theirs', 'magma', 'terra nullius', 'as', 'pay now', 'because of this', 'no', 'De-', 'like', 'a rat', 'isle'].map((x) => words(x)));
let doorTexts = 0;
const strange = [];
for (const q of [...(await load(4)).stages.flatMap((s) => s.questions.map((x) => ({ ...x, age: 4 }))), ...all]) {
  for (const version of [q, ...(q.variants ?? []).map((_, i) => A.withVariant(q, i + 1))]) {
    const seen = words([version.prompt, version.left, version.right].join(' | '));
    for (const field of ['why', 'explain']) {
      for (const x of quoted(version[field] ?? '')) {
        if (!seen.includes(words(x)) && !EXAMPLES.has(words(x))) strange.push(`${q.age}/${version.topicId} ${field}: "${x}" | ${version.left} | ${version.right}`);
      }
    }
    const turned = A.swapSides(version);
    assert.deepEqual([right(turned), wrong(turned)], [right(version), wrong(version)], `${version.topicId}: the right door stays right when the sides swap`);
    doorTexts += 2;
  }
}
assert.deepEqual(strange, [], 'an explanation quotes words that are on no door');
// "You picked" takes the two texts from the question on the doors, nowhere else
const runner = fs.readFileSync(new URL('../src/game/RunnerScene.ts', import.meta.url), 'utf8');
assert.match(runner, /pickedText: !chosenSide \? '' : chosenSide === 'left' \? q\.left : q\.right,/);
assert.match(runner, /correctText: q\.correct === 'left' \? q\.left : q\.right,/);

if (process.argv.includes('--sample')) {
  for (const age of [6, 7, 8, 9, 10]) {
    const list = varied.filter((q) => q.age === age);
    console.log(`\n### ${age} 岁岛\n\n| 题目 | 对 | 错 | 讲解 |\n|---|---|---|---|`);
    for (let i = 0; i < 15; i++) {
      const q = A.withVariant(list[Math.floor(((i + 0.5) * list.length) / 15)], 1 + (i % 2));
      console.log(`| ${[q.prompt, right(q), wrong(q), q.why].map((s) => s.replaceAll('|', '\\|')).join(' | ')} |`);
    }
  }
}
if (process.argv.includes('--unchanged')) for (const q of math.filter((x) => !x.variants)) console.log(`${q.age} | ${q.topicName} | ${q.prompt}`);
console.log('variant check passed', { ...total, equations, doors, clips, doorTexts, withoutClip: missing.length });
