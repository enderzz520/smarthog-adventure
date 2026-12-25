import type { BiomeId } from './types';

export type PropKind =
  | 'palm'
  | 'crystal'
  | 'volcano'
  | 'circuit'
  | 'coral'
  | 'ruin'
  | 'stall'
  | 'pine'
  | 'lighthouse';

export interface BiomeTheme {
  id: BiomeId;
  name: string;
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  sunColor: number;
  sunHalo: number;
  waterColor: number;
  waterShimmer: number;
  groundLight: number;
  groundDark: number;
  roadLight: number;
  roadDark: number;
  roadEdge: number;
  roadLine: number;
  hillBack: number;
  hillFront: number;
  accent: number;
  accentCss: string;
  propKind: PropKind;
  propPrimary: number;
  propSecondary: number;
}

export const BIOMES: Record<BiomeId, BiomeTheme> = {
  meadow: {
    id: 'meadow',
    name: 'Sunny Meadow',
    skyTop: 0x38bdf8,
    skyMid: 0x7dd3fc,
    skyHorizon: 0xfef3c7,
    sunColor: 0xfde047,
    sunHalo: 0xfef08a,
    waterColor: 0x06b6d4,
    waterShimmer: 0x67e8f9,
    groundLight: 0x65d654,
    groundDark: 0x45b63d,
    roadLight: 0xfde68a,
    roadDark: 0xf5d071,
    roadEdge: 0xd97706,
    roadLine: 0xffffff,
    hillBack: 0x34d399,
    hillFront: 0x22c55e,
    accent: 0x22c55e,
    accentCss: '#22c55e',
    propKind: 'palm',
    propPrimary: 0x16a34a,
    propSecondary: 0xfb923c,
  },
  crystal: {
    id: 'crystal',
    name: 'Crystal Peaks',
    skyTop: 0x3b82f6,
    skyMid: 0x93c5fd,
    skyHorizon: 0xe0e7ff,
    sunColor: 0xfef08a,
    sunHalo: 0xe0f2fe,
    waterColor: 0x0ea5e9,
    waterShimmer: 0xbae6fd,
    groundLight: 0xa5b4fc,
    groundDark: 0x818cf8,
    roadLight: 0xe0f2fe,
    roadDark: 0xbae6fd,
    roadEdge: 0x4f46e5,
    roadLine: 0xffffff,
    hillBack: 0x6366f1,
    hillFront: 0x8b5cf6,
    accent: 0x6366f1,
    accentCss: '#6366f1',
    propKind: 'crystal',
    propPrimary: 0x38bdf8,
    propSecondary: 0xc084fc,
  },
  volcano: {
    id: 'volcano',
    name: 'Volcano Valley',
    skyTop: 0xf97316,
    skyMid: 0xfdba74,
    skyHorizon: 0xfef08a,
    sunColor: 0xfef08a,
    sunHalo: 0xfed7aa,
    waterColor: 0x0284c7,
    waterShimmer: 0x7dd3fc,
    groundLight: 0xfbbf24,
    groundDark: 0xd97706,
    roadLight: 0xfde68a,
    roadDark: 0xfcd34d,
    roadEdge: 0xb45309,
    roadLine: 0xfffbeb,
    hillBack: 0x9a3412,
    hillFront: 0xc2410c,
    accent: 0xf97316,
    accentCss: '#f97316',
    propKind: 'volcano',
    propPrimary: 0x7c2d12,
    propSecondary: 0xfb923c,
  },
  circuit: {
    id: 'circuit',
    name: 'Spark Circuit',
    skyTop: 0x0ea5e9,
    skyMid: 0x67e8f9,
    skyHorizon: 0xd1fae5,
    sunColor: 0xfde047,
    sunHalo: 0xa7f3d0,
    waterColor: 0x0891b2,
    waterShimmer: 0x5eead4,
    groundLight: 0x34d399,
    groundDark: 0x10b981,
    roadLight: 0xe2e8f0,
    roadDark: 0xcbd5e1,
    roadEdge: 0x0284c7,
    roadLine: 0x38bdf8,
    hillBack: 0x0d9488,
    hillFront: 0x14b8a6,
    accent: 0x0ea5e9,
    accentCss: '#0ea5e9',
    propKind: 'circuit',
    propPrimary: 0x0284c7,
    propSecondary: 0xfacc15,
  },
  reef: {
    id: 'reef',
    name: 'Coral Reef',
    skyTop: 0x0284c7,
    skyMid: 0x38bdf8,
    skyHorizon: 0xa5f3fc,
    sunColor: 0xfde047,
    sunHalo: 0xfef9c3,
    waterColor: 0x06b6d4,
    waterShimmer: 0x99f6e4,
    groundLight: 0xfef08a,
    groundDark: 0xfde047,
    roadLight: 0xfffbeb,
    roadDark: 0xfef3c7,
    roadEdge: 0x0891b2,
    roadLine: 0x38bdf8,
    hillBack: 0x0d9488,
    hillFront: 0x2dd4bf,
    accent: 0x06b6d4,
    accentCss: '#06b6d4',
    propKind: 'coral',
    propPrimary: 0xf472b6,
    propSecondary: 0xfb7185,
  },
  ruins: {
    id: 'ruins',
    name: 'Golden Ruins',
    skyTop: 0x2563eb,
    skyMid: 0x60a5fa,
    skyHorizon: 0xfde68a,
    sunColor: 0xfacc15,
    sunHalo: 0xfef08a,
    waterColor: 0x0284c7,
    waterShimmer: 0x7dd3fc,
    groundLight: 0xfcd34d,
    groundDark: 0xf59e0b,
    roadLight: 0xfef3c7,
    roadDark: 0xfde68a,
    roadEdge: 0xb45309,
    roadLine: 0xffffff,
    hillBack: 0xd97706,
    hillFront: 0xf59e0b,
    accent: 0xd97706,
    accentCss: '#d97706',
    propKind: 'ruin',
    propPrimary: 0xfef3c7,
    propSecondary: 0x10b981,
  },
  market: {
    id: 'market',
    name: 'Harbour Market',
    skyTop: 0x0ea5e9,
    skyMid: 0x7dd3fc,
    skyHorizon: 0xffedd5,
    sunColor: 0xfde047,
    sunHalo: 0xfef08a,
    waterColor: 0x0284c7,
    waterShimmer: 0x7dd3fc,
    groundLight: 0x86efac,
    groundDark: 0x4ade80,
    roadLight: 0xffedd5,
    roadDark: 0xfed7aa,
    roadEdge: 0xea580c,
    roadLine: 0xffffff,
    hillBack: 0x14b8a6,
    hillFront: 0x22c55e,
    accent: 0xec4899,
    accentCss: '#ec4899',
    propKind: 'stall',
    propPrimary: 0xf43f5e,
    propSecondary: 0xfacc15,
  },
  grove: {
    id: 'grove',
    name: 'Whispering Grove',
    skyTop: 0x0284c7,
    skyMid: 0x7dd3fc,
    skyHorizon: 0xd9f99d,
    sunColor: 0xfde047,
    sunHalo: 0xecfccb,
    waterColor: 0x0891b2,
    waterShimmer: 0x67e8f9,
    groundLight: 0x4ade80,
    groundDark: 0x22c55e,
    roadLight: 0xfef08a,
    roadDark: 0xe9d874,
    roadEdge: 0x15803d,
    roadLine: 0xffffff,
    hillBack: 0x15803d,
    hillFront: 0x16a34a,
    accent: 0x16a34a,
    accentCss: '#16a34a',
    propKind: 'pine',
    propPrimary: 0x15803d,
    propSecondary: 0x4ade80,
  },
  lighthouse: {
    id: 'lighthouse',
    name: 'Lighthouse Cove',
    skyTop: 0x1d4ed8,
    skyMid: 0x60a5fa,
    skyHorizon: 0xe0f2fe,
    sunColor: 0xfef08a,
    sunHalo: 0xffffff,
    waterColor: 0x0369a1,
    waterShimmer: 0x7dd3fc,
    groundLight: 0x6ee7b7,
    groundDark: 0x34d399,
    roadLight: 0xf1f5f9,
    roadDark: 0xe2e8f0,
    roadEdge: 0xe11d48,
    roadLine: 0x38bdf8,
    hillBack: 0x0f766e,
    hillFront: 0x14b8a6,
    accent: 0xe11d48,
    accentCss: '#e11d48',
    propKind: 'lighthouse',
    propPrimary: 0xffffff,
    propSecondary: 0xef4444,
  },
};

/** One painted backdrop: public/assets/art/<file>.webp; horizon = its level line, as a share of the height from the top */
export interface Backdrop {
  file: string;
  horizon: number;
  /** A roof instead of open sky: no drifting clouds */
  indoor?: true;
}

const ISLANDS: Backdrop = { file: 'bg-archipelago', horizon: 0.42 };
const VOLCANO: Backdrop = { file: 'bg-volcano', horizon: 0.415 };

const BACKDROPS: Record<BiomeId, Backdrop> = {
  meadow: { file: 'bg-meadow', horizon: 0.475 },
  crystal: { file: 'bg-crystal', horizon: 0.487, indoor: true },
  volcano: VOLCANO,
  circuit: { file: 'bg-circuit', horizon: 0.542 },
  reef: { file: 'bg-reef', horizon: 0.42 },
  ruins: { file: 'bg-ruins', horizon: 0.455 },
  market: { file: 'bg-market', horizon: 0.452 },
  grove: { file: 'bg-grove', horizon: 0.489 },
  lighthouse: ISLANDS,
};

export function backdropFor(biomeId: BiomeId): Backdrop {
  return BACKDROPS[biomeId];
}
