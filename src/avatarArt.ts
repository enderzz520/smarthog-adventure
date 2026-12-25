import type { Scene } from 'phaser';
import { GUEST_IDS, GUESTS, type GuestId } from './guests';
import { PET_FRAMES } from './pets/frames.ts';
import { ITEM_BY_ID } from './rewards';
import type { FusedPetDef, HeroId, ItemSlot } from './types';

export type CosmeticSlot = Extract<ItemSlot, 'hat' | 'hair' | 'glasses' | 'makeup' | 'cape' | 'wand' | 'shield' | 'pet'>;

/** Percentage box on the square avatar frame. x/y are the centre of the piece. */
export interface SlotAnchor {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const HERO_ANCHORS: Record<HeroId, Record<CosmeticSlot, SlotAnchor>> = {
  smarthog: {
    hat: { x: 54, y: 7, w: 38, h: 24 },
    hair: { x: 54, y: 15, w: 48, h: 36 },
    glasses: { x: 55.5, y: 18.5, w: 35, h: 16 },
    makeup: { x: 55.5, y: 25.5, w: 38, h: 17 },
    cape: { x: 52, y: 58, w: 72, h: 60 },
    wand: { x: 20, y: 63, w: 26, h: 42 },
    shield: { x: 79, y: 60, w: 26, h: 26 },
    pet: { x: 89, y: 86, w: 34, h: 34 },
  },
  marble: {
    hat: { x: 49, y: 20, w: 44, h: 26 },
    hair: { x: 49, y: 29, w: 62, h: 42 },
    glasses: { x: 51.5, y: 47.5, w: 50, h: 22 },
    makeup: { x: 51.5, y: 55, w: 50, h: 22 },
    cape: { x: 50, y: 60, w: 84, h: 66 },
    wand: { x: 89, y: 52, w: 28, h: 44 },
    shield: { x: 18, y: 66, w: 26, h: 26 },
    pet: { x: 89, y: 86, w: 34, h: 34 },
  },
  ...(Object.fromEntries(GUEST_IDS.map((id) => [id, GUESTS[id].anchors])) as Record<GuestId, Record<CosmeticSlot, SlotAnchor>>),
};

const INK = '#2b2d42';

function svg(body: string, h = 128, y0 = 0): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="${h}" viewBox="0 ${y0} 128 ${h}">${body}</svg>`;
}

function spark(x: number, y: number, s = 5): string {
  return `<path d="M${x} ${y - s} L${x + s * 0.28} ${y - s * 0.28} L${x + s} ${y} L${x + s * 0.28} ${y + s * 0.28} L${x} ${y + s} L${x - s * 0.28} ${y + s * 0.28} L${x - s} ${y} L${x - s * 0.28} ${y - s * 0.28} Z" fill="#fde047" stroke="${INK}" stroke-width="1.6"/>`;
}

const COSMETIC_SVG: Record<string, string> = {
  hair_pigtails: svg(`
    <ellipse cx="28" cy="78" rx="16" ry="28" fill="#f9a8d4" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="100" cy="78" rx="16" ry="28" fill="#f9a8d4" stroke="${INK}" stroke-width="4"/>
    <path d="M34 42 C40 18 88 18 94 42 C86 34 42 34 34 42 Z" fill="#fb7185" stroke="${INK}" stroke-width="4"/>
    <circle cx="28" cy="52" r="7" fill="#fde047" stroke="${INK}" stroke-width="3"/>
    <circle cx="100" cy="52" r="7" fill="#fde047" stroke="${INK}" stroke-width="3"/>
    ${spark(64, 22, 6)}
  `, 100, 12),
  hair_braids: svg(`
    <path d="M30 40 C34 18 94 18 98 40" fill="none" stroke="${INK}" stroke-width="4"/>
    <path d="M32 38 C40 22 88 22 96 38 C90 34 38 34 32 38 Z" fill="#d97706" stroke="${INK}" stroke-width="4"/>
    <path d="M28 44 C22 62 26 86 34 104" fill="none" stroke="#b45309" stroke-width="10" stroke-linecap="round"/>
    <path d="M100 44 C106 62 102 86 94 104" fill="none" stroke="#b45309" stroke-width="10" stroke-linecap="round"/>
    <path d="M28 44 C22 62 26 86 34 104" fill="none" stroke="${INK}" stroke-width="3"/>
    <path d="M100 44 C106 62 102 86 94 104" fill="none" stroke="${INK}" stroke-width="3"/>
    <circle cx="34" cy="108" r="6" fill="#f472b6" stroke="${INK}" stroke-width="3"/>
    <circle cx="94" cy="108" r="6" fill="#f472b6" stroke="${INK}" stroke-width="3"/>
  `, 104, 12),
  hair_spacebuns: svg(`
    <circle cx="30" cy="36" r="18" fill="#c084fc" stroke="${INK}" stroke-width="4"/>
    <circle cx="98" cy="36" r="18" fill="#c084fc" stroke="${INK}" stroke-width="4"/>
    <path d="M36 48 C42 28 86 28 92 48 C84 40 44 40 36 48 Z" fill="#a78bfa" stroke="${INK}" stroke-width="4"/>
    ${spark(30, 36, 5)}${spark(98, 36, 5)}
  `, 100, 12),
  hair_rainbow_bob: svg(`
    <path d="M24 70 C24 28 104 28 104 70 C96 52 32 52 24 70 Z" fill="#38bdf8" stroke="${INK}" stroke-width="4"/>
    <path d="M30 62 C34 40 94 40 98 62" fill="none" stroke="#f472b6" stroke-width="6"/>
    <path d="M34 54 C40 40 88 40 94 54" fill="none" stroke="#facc15" stroke-width="5"/>
    <path d="M40 48 C46 38 82 38 88 48" fill="none" stroke="#4ade80" stroke-width="4"/>
    ${spark(64, 30, 6)}
  `, 100, 12),
  hair_curly_puff: svg(`
    <circle cx="40" cy="40" r="16" fill="#fb923c" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="64" cy="30" r="18" fill="#fdba74" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="88" cy="40" r="16" fill="#fb923c" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="50" cy="52" r="14" fill="#f97316" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="78" cy="52" r="14" fill="#f97316" stroke="${INK}" stroke-width="3.5"/>
    ${spark(64, 18, 5)}
  `, 100, 10),
  hair_mermaid_wave: svg(`
    <path d="M22 48 C28 18 100 18 106 50 C110 78 96 108 84 112 C90 86 86 62 78 50 C70 70 58 78 50 70 C44 86 36 104 28 108 C34 78 20 62 22 48 Z" fill="#2dd4bf" stroke="${INK}" stroke-width="4"/>
    <path d="M40 44 C52 36 76 38 88 50" fill="none" stroke="#99f6e4" stroke-width="4"/>
    ${spark(96, 28, 6)}
  `, 104, 12),
  glasses_round: svg(`
    <circle cx="38" cy="64" r="21" fill="#e0f2fe" fill-opacity="0.52" stroke="${INK}" stroke-width="5"/>
    <circle cx="90" cy="64" r="21" fill="#e0f2fe" fill-opacity="0.52" stroke="${INK}" stroke-width="5"/>
    <path d="M59 64 H69" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    <path d="M17 60 H10" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <path d="M111 60 H118" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
  `, 56, 36),
  glasses_star: svg(`
    <path d="M38 40 L45 55 L61 55 L48 66 L53 84 L38 73 L23 84 L28 66 L15 55 L31 55 Z" fill="#fde047" fill-opacity="0.72" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M90 40 L97 55 L113 55 L100 66 L105 84 L90 73 L75 84 L80 66 L67 55 L83 55 Z" fill="#fde047" fill-opacity="0.72" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M58 62 H70" stroke="${INK}" stroke-width="5"/>
  `, 56, 36),
  glasses_heart: svg(`
    <path d="M38 82 C12 62 20 39 38 50 C56 39 64 62 38 82 Z" fill="#fb7185" fill-opacity="0.7" stroke="${INK}" stroke-width="4"/>
    <path d="M90 82 C64 62 72 39 90 50 C108 39 116 62 90 82 Z" fill="#fb7185" fill-opacity="0.7" stroke="${INK}" stroke-width="4"/>
    <path d="M58 58 H70" stroke="${INK}" stroke-width="5"/>
  `, 56, 36),
  glasses_cat: svg(`
    <path d="M14 70 L24 44 L58 51 L61 70 C48 84 26 84 14 70 Z" fill="#c4b5fd" fill-opacity="0.65" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M114 70 L104 44 L70 51 L67 70 C80 84 102 84 114 70 Z" fill="#c4b5fd" fill-opacity="0.65" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M60 62 H68" stroke="${INK}" stroke-width="5"/>
  `, 56, 36),
  glasses_aviator: svg(`
    <path d="M14 48 H59 C61 81 24 88 14 63 Z" fill="#7dd3fc" fill-opacity="0.52" stroke="${INK}" stroke-width="4.5"/>
    <path d="M114 48 H69 C67 81 104 88 114 63 Z" fill="#7dd3fc" fill-opacity="0.52" stroke="${INK}" stroke-width="4.5"/>
    <path d="M14 48 H114" stroke="${INK}" stroke-width="5"/>
    <path d="M59 58 H69" stroke="${INK}" stroke-width="5"/>
  `, 56, 36),
  glasses_pixel: svg(`
    <rect x="14" y="48" width="42" height="30" fill="#86efac" fill-opacity="0.7" stroke="${INK}" stroke-width="4"/>
    <rect x="72" y="48" width="42" height="30" fill="#86efac" fill-opacity="0.7" stroke="${INK}" stroke-width="4"/>
    <rect x="56" y="59" width="16" height="8" fill="${INK}"/>
    <rect x="22" y="54" width="9" height="9" fill="#fff"/>
    <rect x="80" y="54" width="9" height="9" fill="#fff"/>
  `, 56, 36),
  makeup_blush: svg(`
    <ellipse cx="32" cy="68" rx="18" ry="11" fill="#fb7185" opacity="0.75"/>
    <ellipse cx="96" cy="68" rx="18" ry="11" fill="#fb7185" opacity="0.75"/>
    ${spark(64, 48, 5)}
  `, 56, 38),
  makeup_stars: svg(`
    ${spark(30, 62, 9)}${spark(98, 62, 9)}${spark(64, 48, 6)}
    <circle cx="46" cy="78" r="3.5" fill="#fde047" stroke="${INK}" stroke-width="1.5"/>
    <circle cx="82" cy="78" r="3.5" fill="#fde047" stroke="${INK}" stroke-width="1.5"/>
  `, 56, 38),
  makeup_rainbow: svg(`
    <path d="M22 80 Q64 34 106 80" fill="none" stroke="#f43f5e" stroke-width="5"/>
    <path d="M29 80 Q64 42 99 80" fill="none" stroke="#facc15" stroke-width="5"/>
    <path d="M36 80 Q64 50 92 80" fill="none" stroke="#4ade80" stroke-width="5"/>
    <path d="M43 80 Q64 58 85 80" fill="none" stroke="#38bdf8" stroke-width="5"/>
  `, 56, 38),
  makeup_butterfly: svg(`
    <ellipse cx="36" cy="60" rx="16" ry="11" fill="#c084fc" stroke="${INK}" stroke-width="3" transform="rotate(-20 36 60)"/>
    <ellipse cx="54" cy="64" rx="13" ry="9" fill="#f0abfc" stroke="${INK}" stroke-width="3" transform="rotate(18 54 64)"/>
    <ellipse cx="92" cy="60" rx="16" ry="11" fill="#c084fc" stroke="${INK}" stroke-width="3" transform="rotate(20 92 60)"/>
    <ellipse cx="74" cy="64" rx="13" ry="9" fill="#f0abfc" stroke="${INK}" stroke-width="3" transform="rotate(-18 74 64)"/>
    <circle cx="64" cy="62" r="4" fill="#fde047" stroke="${INK}" stroke-width="2"/>
  `, 56, 38),
  makeup_whiskers: svg(`
    <path d="M12 60 H44 M10 71 H44 M14 82 H42" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <path d="M116 60 H84 M118 71 H84 M114 82 H86" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="64" cy="74" rx="8" ry="6" fill="#fb7185" stroke="${INK}" stroke-width="2.5"/>
  `, 56, 38),
  makeup_glitter: svg(`
    ${spark(28, 54, 6)}${spark(48, 72, 5)}${spark(80, 50, 7)}${spark(100, 70, 6)}${spark(64, 62, 5)}
    <circle cx="40" cy="80" r="2.8" fill="#f9a8d4"/>
    <circle cx="88" cy="78" r="2.8" fill="#7dd3fc"/>
    <circle cx="70" cy="84" r="2.5" fill="#fde047"/>
  `, 56, 38),
  cape_hero: svg(`
    <path d="M40 22 H88 L112 112 H16 Z" fill="#ef4444" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M48 30 H80 L96 100 H32 Z" fill="#fca5a5"/>
    <path d="M64 40 L70 54 L86 54 L74 64 L78 80 L64 70 L50 80 L54 64 L42 54 L58 54 Z" fill="#fde047" stroke="${INK}" stroke-width="3"/>
  `),
  cape_fairy: svg(`
    <path d="M64 28 C28 36 18 78 30 112 C48 92 56 70 64 58 C72 70 80 92 98 112 C110 78 100 36 64 28 Z" fill="#a5f3fc" fill-opacity="0.9" stroke="${INK}" stroke-width="4"/>
    <path d="M64 40 C42 50 38 78 46 100" fill="none" stroke="#67e8f9" stroke-width="3"/>
    <path d="M64 40 C86 50 90 78 82 100" fill="none" stroke="#67e8f9" stroke-width="3"/>
    ${spark(64, 48, 6)}
  `),
  cape_butterfly: svg(`
    <path d="M64 36 C30 20 10 58 28 96 C46 78 56 58 64 52 Z" fill="#f9a8d4" stroke="${INK}" stroke-width="4"/>
    <path d="M64 36 C98 20 118 58 100 96 C82 78 72 58 64 52 Z" fill="#c084fc" stroke="${INK}" stroke-width="4"/>
    <circle cx="40" cy="58" r="7" fill="#fde047" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="88" cy="58" r="7" fill="#fde047" stroke="${INK}" stroke-width="2.5"/>
  `),
  cape_jetpack: svg(`
    <rect x="40" y="28" width="48" height="62" rx="12" fill="#94a3b8" stroke="${INK}" stroke-width="4"/>
    <rect x="48" y="38" width="32" height="18" rx="6" fill="#38bdf8" stroke="${INK}" stroke-width="3"/>
    <path d="M50 90 L42 118 L58 104 Z" fill="#fb923c" stroke="${INK}" stroke-width="3"/>
    <path d="M78 90 L86 118 L70 104 Z" fill="#f97316" stroke="${INK}" stroke-width="3"/>
    ${spark(64, 24, 5)}
  `),
  // Expanded Boutique shop items (8)
  hat_sunhat: svg(`
    <ellipse cx="64" cy="74" rx="54" ry="18" fill="#fde68a" stroke="${INK}" stroke-width="4"/>
    <path d="M30 70 C32 34 96 34 98 70 Z" fill="#fcd34d" stroke="${INK}" stroke-width="4"/>
    <path d="M31 64 Q64 74 97 64" fill="none" stroke="#fb7185" stroke-width="8" stroke-linecap="round"/>
    <circle cx="92" cy="60" r="8" fill="#f472b6" stroke="${INK}" stroke-width="3"/>
    <circle cx="92" cy="60" r="3" fill="#fef08a"/>
  `, 84, 22),
  hair_ribbon_pony: svg(`
    <path d="M30 44 C36 20 92 20 98 44 C88 36 40 36 30 44 Z" fill="#f59e0b" stroke="${INK}" stroke-width="4"/>
    <path d="M88 34 C112 36 116 74 102 104 C94 86 92 64 84 48 Z" fill="#fbbf24" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M74 30 L94 22 L92 42 Z" fill="#ec4899" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M106 32 L88 26 L90 42 Z" fill="#f472b6" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="90" cy="33" r="6" fill="#fde047" stroke="${INK}" stroke-width="3"/>
    ${spark(42, 26, 5)}
  `, 104, 12),
  glasses_sun_shades: svg(`
    <rect x="14" y="44" width="44" height="32" rx="12" fill="#0ea5e9" fill-opacity="0.82" stroke="${INK}" stroke-width="4.5"/>
    <rect x="70" y="44" width="44" height="32" rx="12" fill="#0ea5e9" fill-opacity="0.82" stroke="${INK}" stroke-width="4.5"/>
    <path d="M58 56 H70" stroke="${INK}" stroke-width="5"/>
    <path d="M22 52 L34 68" stroke="#e0f2fe" stroke-width="4" stroke-linecap="round"/>
    <path d="M78 52 L90 68" stroke="#e0f2fe" stroke-width="4" stroke-linecap="round"/>
  `, 56, 36),
  makeup_cloud_stamps: svg(`
    <g fill="#e0f2fe" stroke="${INK}" stroke-width="2.5">
      <circle cx="24" cy="68" r="8"/><circle cx="34" cy="64" r="10"/><circle cx="44" cy="68" r="7"/>
      <circle cx="84" cy="68" r="7"/><circle cx="94" cy="64" r="10"/><circle cx="104" cy="68" r="8"/>
    </g>
    ${spark(64, 52, 5)}
  `, 56, 38),
  cape_leaf_cloak: svg(`
    <path d="M36 22 H92 L114 106 Q90 118 64 108 Q38 118 14 106 Z" fill="#4ade80" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M46 28 H82 L94 94 Q64 104 34 94 Z" fill="#86efac"/>
    <path d="M64 34 V96 M64 52 L44 68 M64 52 L84 68 M64 72 L42 86 M64 72 L86 86" stroke="#15803d" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="64" cy="28" r="7" fill="#fde047" stroke="${INK}" stroke-width="3"/>
  `),
  wand_coral_wand: svg(`
    <path d="M64 54 L64 118" stroke="#f59e0b" stroke-width="10" stroke-linecap="round"/>
    <path d="M64 54 L64 118" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <path d="M64 56 C46 52 38 36 42 20 C48 28 54 34 58 26 C60 16 68 16 70 26 C74 34 80 28 86 20 C90 36 82 52 64 56 Z" fill="#fb7185" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="40" cy="24" r="7" fill="#7dd3fc" stroke="${INK}" stroke-width="3"/>
    <circle cx="88" cy="24" r="6" fill="#bae6fd" stroke="${INK}" stroke-width="3"/>
    ${spark(64, 34, 6)}
  `),
  shield_bamboo_buckler: svg(`
    <circle cx="64" cy="64" r="46" fill="#86efac" stroke="${INK}" stroke-width="4.5"/>
    <circle cx="64" cy="64" r="36" fill="#fef3c7" stroke="${INK}" stroke-width="3.5"/>
    <path d="M48 34 V94 M64 30 V98 M80 34 V94" stroke="#16a34a" stroke-width="6" stroke-linecap="round"/>
    <path d="M36 52 H92 M36 76 H92" stroke="#22c55e" stroke-width="4"/>
    <circle cx="64" cy="64" r="10" fill="#fde047" stroke="${INK}" stroke-width="3.5"/>
  `),
  pet_quokka: svg(`
    <ellipse cx="64" cy="84" rx="34" ry="30" fill="#d97706" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="64" cy="92" rx="22" ry="18" fill="#fef3c7"/>
    <circle cx="42" cy="40" r="12" fill="#b45309" stroke="${INK}" stroke-width="4"/>
    <circle cx="86" cy="40" r="12" fill="#b45309" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="56" r="24" fill="#d97706" stroke="${INK}" stroke-width="4"/>
    <circle cx="55" cy="52" r="4" fill="${INK}"/>
    <circle cx="73" cy="52" r="4" fill="${INK}"/>
    <ellipse cx="64" cy="60" rx="5" ry="3.5" fill="${INK}"/>
    <path d="M54 66 Q64 75 74 66" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <ellipse cx="47" cy="62" rx="5" ry="3.5" fill="#fb7185" opacity="0.7"/>
    <ellipse cx="81" cy="62" rx="5" ry="3.5" fill="#fb7185" opacity="0.7"/>
  `),
  // Craft-exclusive wearable items (8)
  hat_shell_tiara: svg(`
    <path d="M20 82 Q64 70 108 82 L100 54 L82 66 L64 34 L46 66 L28 54 Z" fill="#fbcfe8" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M64 36 C54 46 52 60 64 70 C76 60 74 46 64 36 Z" fill="#fef08a" stroke="${INK}" stroke-width="3"/>
    <circle cx="34" cy="66" r="5" fill="#fffdf6" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="64" cy="58" r="6" fill="#fffdf6" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="94" cy="66" r="5" fill="#fffdf6" stroke="${INK}" stroke-width="2.5"/>
    ${spark(64, 28, 6)}
  `, 84, 20),
  cape_silk_cloak: svg(`
    <path d="M36 20 H92 L116 112 Q64 122 12 112 Z" fill="#c084fc" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M40 36 H88 L98 58 H30 Z" fill="#f472b6"/>
    <path d="M30 58 H98 L106 82 H22 Z" fill="#fde047"/>
    <path d="M22 82 H106 L112 106 H16 Z" fill="#38bdf8"/>
    <path d="M36 20 H92 L116 112 Q64 122 12 112 Z" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="64" cy="26" r="8" fill="#fef08a" stroke="${INK}" stroke-width="3"/>
    ${spark(44, 46, 5)}${spark(84, 72, 6)}
  `),
  glasses_crystal_visor: svg(`
    <path d="M12 46 L26 38 H102 L116 46 L108 78 L78 82 L64 68 L50 82 L20 78 Z" fill="#a5f3fc" fill-opacity="0.78" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M28 46 L42 70 M50 44 L58 62 M86 44 L98 68" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
    ${spark(102, 46, 6)}
  `, 56, 34),
  wand_honey_scepter: svg(`
    <path d="M64 56 L64 118" stroke="#d97706" stroke-width="10" stroke-linecap="round"/>
    <path d="M64 56 L64 118" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <polygon points="64,12 86,24 86,48 64,60 42,48 42,24" fill="#fbbf24" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <polygon points="64,20 78,28 78,44 64,52 50,44 50,28" fill="#fef08a"/>
    ${spark(64, 36, 9)}
    <circle cx="88" cy="54" r="5" fill="#f59e0b" stroke="${INK}" stroke-width="2.5"/>
  `),
  shield_storm_buckler: svg(`
    <path d="M64 14 L106 32 V68 C106 94 86 110 64 118 C42 110 22 94 22 68 V32 Z" fill="#6366f1" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M64 24 L96 38 V66 C96 86 80 100 64 106 C48 100 32 86 32 66 V38 Z" fill="#a5b4fc" stroke="${INK}" stroke-width="3"/>
    <path d="M68 34 L48 66 H64 L58 96 L82 60 H66 Z" fill="#fde047" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
  `),
  pet_wood_owl: svg(`
    <ellipse cx="64" cy="74" rx="34" ry="40" fill="#b45309" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="64" cy="84" rx="22" ry="24" fill="#fde68a" stroke="${INK}" stroke-width="3"/>
    <path d="M36 44 L28 24 L50 36 Z" fill="#92400e" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M92 44 L100 24 L78 36 Z" fill="#92400e" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="50" cy="56" r="12" fill="#fffdf6" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="78" cy="56" r="12" fill="#fffdf6" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="51" cy="56" r="5" fill="${INK}"/>
    <circle cx="77" cy="56" r="5" fill="${INK}"/>
    <polygon points="64,60 58,70 70,70" fill="#f59e0b" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M52 84 Q64 90 76 84 M54 94 Q64 100 74 94" fill="none" stroke="#b45309" stroke-width="3" stroke-linecap="round"/>
  `),
  hair_star_clips: svg(`
    <path d="M28 52 C38 22 90 22 100 52" fill="none" stroke="#a78bfa" stroke-width="10" stroke-linecap="round"/>
    <path d="M28 52 C38 22 90 22 100 52" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M36 32 L41 44 L54 44 L44 52 L48 64 L36 56 L24 64 L28 52 L18 44 L31 44 Z" fill="#fde047" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M92 32 L97 44 L110 44 L100 52 L104 64 L92 56 L80 64 L84 52 L74 44 L87 44 Z" fill="#f472b6" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    ${spark(64, 24, 7)}
  `, 100, 12),
  makeup_pearl_freckles: svg(`
    <circle cx="24" cy="64" r="5.5" fill="#fffdf6" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="38" cy="72" r="4.5" fill="#fbcfe8" stroke="${INK}" stroke-width="2.2"/>
    <circle cx="48" cy="62" r="4" fill="#bae6fd" stroke="${INK}" stroke-width="2.2"/>
    <circle cx="104" cy="64" r="5.5" fill="#fffdf6" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="90" cy="72" r="4.5" fill="#fbcfe8" stroke="${INK}" stroke-width="2.2"/>
    <circle cx="80" cy="62" r="4" fill="#bae6fd" stroke="${INK}" stroke-width="2.2"/>
    ${spark(64, 52, 6)}
  `, 56, 38),
  // Unique Platinum Masterpiece items (3)
  hat_platinum_tiara: svg(`
    <path d="M16 74 L24 38 L46 58 L64 20 L82 58 L104 38 L112 74 Z" fill="#e0f2fe" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M22 72 L106 72 L102 84 L26 84 Z" fill="#bae6fd" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <polygon points="64,34 72,50 64,62 56,50" fill="#38bdf8" stroke="${INK}" stroke-width="3"/>
    <circle cx="38" cy="62" r="6" fill="#f472b6" stroke="${INK}" stroke-width="2.8"/>
    <circle cx="90" cy="62" r="6" fill="#fde047" stroke="${INK}" stroke-width="2.8"/>
    ${spark(64, 16, 7)}
    ${spark(26, 26, 5)}
    ${spark(102, 26, 5)}
  `, 88, 22),
  cape_nebula_wings: svg(`
    <path d="M64 38 C28 8 4 38 14 78 C24 102 48 92 64 68 Z" fill="#a78bfa" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M64 38 C100 8 124 38 114 78 C104 102 80 92 64 68 Z" fill="#38bdf8" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M64 46 C36 28 20 50 28 76 C36 86 52 80 64 64 Z" fill="#f472b6" fill-opacity="0.72"/>
    <path d="M64 46 C92 28 108 50 100 76 C92 86 76 80 64 64 Z" fill="#fde047" fill-opacity="0.72"/>
    ${spark(36, 46, 6)}
    ${spark(92, 46, 6)}
    ${spark(64, 52, 7)}
  `),
  wand_platinum_nova: svg(`
    <path d="M64 56 L64 118" stroke="#bae6fd" stroke-width="11" stroke-linecap="round"/>
    <path d="M64 56 L64 118" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="64" cy="36" r="24" fill="#e0f2fe" stroke="${INK}" stroke-width="4"/>
    <path d="M64 14 L70 30 L86 36 L70 42 L64 58 L58 42 L42 36 L58 30 Z" fill="#fde047" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
    <circle cx="64" cy="36" r="6" fill="#f472b6" stroke="${INK}" stroke-width="2.5"/>
    ${spark(34, 18, 5)}
    ${spark(94, 18, 5)}
  `),
  // Tameable monster & boss pets without bundled PNG art
  pet_mon_ember: svg(`
    <ellipse cx="64" cy="86" rx="30" ry="26" fill="#fb923c" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="58" r="26" fill="#f97316" stroke="${INK}" stroke-width="4"/>
    <path d="M48 36 L42 16 L58 30 Z" fill="#fde047" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M80 36 L86 16 L70 30 Z" fill="#fde047" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="54" cy="56" r="4.5" fill="${INK}"/>
    <circle cx="74" cy="56" r="4.5" fill="${INK}"/>
    <path d="M54 68 Q64 76 74 68" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M64 28 C58 18 70 10 64 4 C78 14 74 26 64 28 Z" fill="#facc15" stroke="${INK}" stroke-width="2.5"/>
    ${spark(92, 40, 5)}
  `),
  pet_mon_frost: svg(`
    <polygon points="64,18 98,40 90,92 38,92 30,40" fill="#7dd3fc" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <polygon points="64,30 88,46 82,84 46,84 40,46" fill="#e0f2fe" stroke="${INK}" stroke-width="3"/>
    <circle cx="54" cy="56" r="4.5" fill="${INK}"/>
    <circle cx="74" cy="56" r="4.5" fill="${INK}"/>
    <path d="M54 70 H74" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M40 40 L28 28 M88 40 L100 28" stroke="#38bdf8" stroke-width="5" stroke-linecap="round"/>
    ${spark(64, 22, 6)}
  `),
  pet_boss_reef_titan: svg(`
    <ellipse cx="64" cy="78" rx="42" ry="28" fill="#0ea5e9" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="64" cy="82" rx="28" ry="16" fill="#7dd3fc"/>
    <path d="M22 70 C8 58 10 40 28 46" fill="#38bdf8" stroke="${INK}" stroke-width="3.5"/>
    <path d="M106 70 C120 58 118 40 100 46" fill="#38bdf8" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="50" cy="70" r="5" fill="${INK}"/>
    <circle cx="78" cy="70" r="5" fill="${INK}"/>
    <path d="M52 86 Q64 94 76 86" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="40" cy="58" r="6" fill="#67e8f9" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="90" cy="56" r="5" fill="#a5f3fc" stroke="${INK}" stroke-width="2.5"/>
    ${spark(64, 42, 6)}
  `),
  pet_boss_star_emperor: svg(`
    <circle cx="64" cy="68" r="36" fill="#312e81" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="68" r="26" fill="#6366f1"/>
    <path d="M64 28 L70 48 L92 48 L74 60 L80 82 L64 70 L48 82 L54 60 L36 48 L58 48 Z" fill="#fde047" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
    <circle cx="54" cy="64" r="3.5" fill="#fff"/>
    <circle cx="74" cy="64" r="3.5" fill="#fff"/>
    ${spark(28, 36, 5)}${spark(100, 36, 5)}${spark(64, 18, 6)}
  `),
  // Named legendary fusion pets
  pet_fuse_wombala: svg(`
    <ellipse cx="64" cy="84" rx="34" ry="28" fill="#a8a29e" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="54" r="26" fill="#d6d3d1" stroke="${INK}" stroke-width="4"/>
    <circle cx="42" cy="38" r="12" fill="#e7e5e4" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="86" cy="38" r="12" fill="#e7e5e4" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="54" cy="52" r="4" fill="${INK}"/>
    <circle cx="74" cy="52" r="4" fill="${INK}"/>
    <ellipse cx="64" cy="62" rx="7" ry="5" fill="#78716c" stroke="${INK}" stroke-width="2.5"/>
    ${spark(64, 22, 6)}${spark(96, 70, 5)}
  `),
  pet_fuse_skyhopper: svg(`
    <ellipse cx="64" cy="86" rx="28" ry="24" fill="#d97706" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="56" r="22" fill="#f59e0b" stroke="${INK}" stroke-width="4"/>
    <path d="M40 50 C18 36 16 70 38 68 Z" fill="#fde68a" stroke="${INK}" stroke-width="3.5"/>
    <path d="M88 50 C110 36 112 70 90 68 Z" fill="#fde68a" stroke="${INK}" stroke-width="3.5"/>
    <path d="M50 28 L46 12 L60 24 Z" fill="#b45309" stroke="${INK}" stroke-width="3"/>
    <path d="M78 28 L82 12 L68 24 Z" fill="#b45309" stroke="${INK}" stroke-width="3"/>
    <circle cx="56" cy="54" r="4" fill="${INK}"/>
    <circle cx="72" cy="54" r="4" fill="${INK}"/>
    <path d="M56 66 Q64 72 72 66" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    ${spark(64, 20, 5)}
  `),
  pet_fuse_riverowl: svg(`
    <ellipse cx="64" cy="76" rx="32" ry="36" fill="#0f766e" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="64" cy="84" rx="20" ry="22" fill="#99f6e4" stroke="${INK}" stroke-width="3"/>
    <path d="M38 46 L30 26 L52 38 Z" fill="#115e59" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M90 46 L98 26 L76 38 Z" fill="#115e59" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="50" cy="58" r="11" fill="#fffdf6" stroke="${INK}" stroke-width="3"/>
    <circle cx="78" cy="58" r="11" fill="#fffdf6" stroke="${INK}" stroke-width="3"/>
    <circle cx="51" cy="58" r="4.5" fill="${INK}"/>
    <circle cx="77" cy="58" r="4.5" fill="${INK}"/>
    <polygon points="64,62 58,72 70,72" fill="#f59e0b" stroke="${INK}" stroke-width="2.5"/>
    <path d="M28 96 Q40 108 52 96" fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
    ${spark(64, 24, 5)}
  `),
  pet_fuse_pebbleguard: svg(`
    <ellipse cx="64" cy="86" rx="32" ry="26" fill="#a16207" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="54" r="24" fill="#ca8a04" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="64" cy="62" rx="12" ry="8" fill="#fde68a" stroke="${INK}" stroke-width="3"/>
    <circle cx="54" cy="50" r="4" fill="${INK}"/>
    <circle cx="74" cy="50" r="4" fill="${INK}"/>
    <path d="M40 78 L64 70 L88 78 L84 104 L44 104 Z" fill="#94a3b8" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="64" cy="88" r="6" fill="#fde047" stroke="${INK}" stroke-width="2.5"/>
    ${spark(96, 40, 5)}
  `),
  pet_fuse_sunbird: svg(`
    <ellipse cx="64" cy="84" rx="30" ry="26" fill="#f59e0b" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="54" r="24" fill="#fbbf24" stroke="${INK}" stroke-width="4"/>
    <circle cx="42" cy="38" r="11" fill="#fde68a" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="86" cy="38" r="11" fill="#fde68a" stroke="${INK}" stroke-width="3.5"/>
    <path d="M86 58 C112 50 118 78 92 74 Z" fill="#38bdf8" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="54" cy="52" r="4" fill="${INK}"/>
    <circle cx="72" cy="52" r="4" fill="${INK}"/>
    <path d="M70 60 L84 64 L70 68 Z" fill="#fb923c" stroke="${INK}" stroke-width="2.5"/>
    ${spark(64, 20, 6)}
  `),
  pet_fuse_starhop: svg(`
    <ellipse cx="64" cy="86" rx="30" ry="24" fill="#d97706" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="56" r="24" fill="#f59e0b" stroke="${INK}" stroke-width="4"/>
    <circle cx="42" cy="40" r="11" fill="#b45309" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="86" cy="40" r="11" fill="#b45309" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="54" cy="54" r="4" fill="${INK}"/>
    <circle cx="74" cy="54" r="4" fill="${INK}"/>
    <path d="M54 66 Q64 76 74 66" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M64 18 L68 30 L80 30 L70 38 L74 50 L64 42 L54 50 L58 38 L48 30 L60 30 Z" fill="#fde047" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    ${spark(96, 72, 5)}
  `),
  pet_fuse_sky_emperor: svg(`
    <ellipse cx="64" cy="80" rx="36" ry="28" fill="#4f46e5" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="54" r="26" fill="#6366f1" stroke="${INK}" stroke-width="4"/>
    <path d="M40 40 L28 18 L52 34 Z" fill="#fde047" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M88 40 L100 18 L76 34 Z" fill="#fde047" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M36 70 C14 62 16 92 40 86 Z" fill="#818cf8" stroke="${INK}" stroke-width="3.5"/>
    <path d="M92 70 C114 62 112 92 88 86 Z" fill="#818cf8" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="54" cy="52" r="4.5" fill="${INK}"/>
    <circle cx="74" cy="52" r="4.5" fill="${INK}"/>
    <path d="M68 34 L48 66 H64 L58 96 L82 60 H66 Z" fill="#fde047" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    ${spark(64, 16, 6)}
  `),
  pet_fuse_cloud_koala: svg(`
    <ellipse cx="64" cy="86" rx="32" ry="26" fill="#cbd5e1" stroke="${INK}" stroke-width="4"/>
    <circle cx="64" cy="56" r="26" fill="#e2e8f0" stroke="${INK}" stroke-width="4"/>
    <circle cx="40" cy="40" r="13" fill="#f8fafc" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="88" cy="40" r="13" fill="#f8fafc" stroke="${INK}" stroke-width="3.5"/>
    <path d="M86 70 C112 62 118 90 92 88 Z" fill="#7dd3fc" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="54" cy="54" r="4" fill="${INK}"/>
    <circle cx="74" cy="54" r="4" fill="${INK}"/>
    <ellipse cx="64" cy="64" rx="7" ry="5" fill="#94a3b8" stroke="${INK}" stroke-width="2.5"/>
    <path d="M28 78 Q40 66 52 78 Q40 86 28 78 Z" fill="#f8fafc" stroke="${INK}" stroke-width="3"/>
    ${spark(64, 20, 6)}
  `),
};

const LOCAL_COSMETIC_ART: Record<string, string> = {
  pet_mon_puff: './assets/art/monster-t1.png',
  pet_mon_sparkling: './assets/art/monster-t2.png',
  pet_boss_cloud_dragon: './assets/art/monster-t3.png',
  pet_boss_storm_king: './assets/art/boss-storm-king.png',
};

function safeCssColor(raw: string, fallback: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(raw) ? raw : fallback;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function mythicBadgeSvg(colorA: string, colorB: string, emoji: string): string {
  const a = safeCssColor(colorA, '#7dd3fc');
  const b = safeCssColor(colorB, '#fde047');
  // Half an emoji (cut off by a length limit) would make encodeURIComponent throw
  const mark = escapeXml(emoji.replace(/[\uD800-\uDBFF]$/, '') || '✨');
  return svg(`
    <circle cx="64" cy="64" r="52" fill="${a}" stroke="${INK}" stroke-width="5"/>
    <path d="M64 12 A52 52 0 0 1 64 116 Z" fill="${b}"/>
    <circle cx="64" cy="64" r="52" fill="none" stroke="${INK}" stroke-width="5"/>
    <circle cx="64" cy="64" r="34" fill="#fffdf6" stroke="${INK}" stroke-width="4"/>
    <text x="64" y="76" text-anchor="middle" font-size="36">${mark}</text>
    ${spark(28, 28, 6)}${spark(100, 28, 6)}
  `);
}

const HYBRID_COLORS = ['#7dd3fc', '#fde047', '#f9a8d4', '#86efac', '#c4b5fd', '#fdba74'] as const;

export function hybridColors(id: string): [string, string] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) >>> 0;
  return [HYBRID_COLORS[h % HYBRID_COLORS.length], HYBRID_COLORS[(h + 3) % HYBRID_COLORS.length]];
}

/** Places that only know the id (runs, dressed heroes) can still show a pet the child fused herself. */
function hybridArtUrl(id: string): string | null {
  if (!id.startsWith('pet_fuse_') || !id.includes('__')) return null;
  const parents = (id.match(/pet_(?!fuse_)(?:(?!__|_pet_).)+/g) ?? []).map((p) => ITEM_BY_ID.get(p)?.emoji ?? '');
  return badgeUrl(...hybridColors(id), parents.join('').slice(0, 12));
}

const badgeUrl = (colorA: string, colorB: string, emoji: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mythicBadgeSvg(colorA, colorB, emoji))}`;

export const COSMETIC_IDS = Object.keys(COSMETIC_SVG);

export function cosmeticArtUrl(id: string): string | null {
  const local = LOCAL_COSMETIC_ART[id] ?? PET_FRAMES[id]?.idle;
  if (local) return local;
  const raw = COSMETIC_SVG[id];
  return raw ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}` : hybridArtUrl(id);
}

/** Named fusion art when present; otherwise a local colored-pencil mythic badge. */
export function fusedPetArtUrl(fused: Pick<FusedPetDef, 'id' | 'colorA' | 'colorB' | 'emoji'>): string {
  const named = Object.hasOwn(COSMETIC_SVG, fused.id) ? cosmeticArtUrl(fused.id) : null;
  return named ?? badgeUrl(fused.colorA, fused.colorB, fused.emoji);
}

const pending = new Map<string, Promise<boolean>>();
const readyWaiters = new Map<string, Array<() => void>>();

function textureKey(id: string): string {
  return `item-${id}`;
}

function hasTexture(scene: Scene, key: string): boolean {
  return scene.textures.exists(key) && scene.textures.get(key).key !== '__MISSING';
}

function rasterizeSvg(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 128;
      canvas.height = img.naturalHeight || 128;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('canvas'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error('svg'));
    img.src = url;
  });
}

/**
 * Phaser.CANVAS cannot draw SVG images reliably. Rasterize to an offscreen canvas
 * and register a Canvas texture. Returns true when the texture is already usable.
 */
export function ensurePhaserCosmeticTexture(scene: Scene, id: string, onReady?: () => void): boolean {
  const url = cosmeticArtUrl(id);
  if (!url) return false;
  const key = textureKey(id);
  if (hasTexture(scene, key)) return true;
  if (onReady) {
    const list = readyWaiters.get(key) ?? [];
    list.push(onReady);
    readyWaiters.set(key, list);
  }
  if (!pending.has(key)) {
    const job = rasterizeSvg(url)
      .then((canvas) => {
        if (!scene.sys) return false;
        if (!hasTexture(scene, key)) scene.textures.addCanvas(key, canvas);
        const ok = hasTexture(scene, key);
        if (ok) {
          const waiters = readyWaiters.get(key) ?? [];
          readyWaiters.delete(key);
          for (const cb of waiters) cb();
        }
        return ok;
      })
      .catch(() => false)
      .finally(() => pending.delete(key));
    pending.set(key, job);
  }
  return false;
}
