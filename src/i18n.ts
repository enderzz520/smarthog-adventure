import { YEAR5_ISLAND } from './guests';
import en from './i18n/en.json';

export type I18nKey = keyof typeof en;

// ponytail: single locale dictionary now; swap map when zh.json is added
/** `{count|day|days}` picks the word that goes with the number in `count`. */
export function t(key: I18nKey, vars?: Record<string, string | number>): string {
  let str: string = en[key] ?? key;
  if (vars) {
    str = str.replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (_, k, one, many) => (Number(vars[k]) === 1 ? one : many));
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

/** "Island 7"; Year 5 Island (10) never shows its number. */
export const islandName = (age: number): string => (age === YEAR5_ISLAND ? t('islandYear5') : t('islandLabel', { age }));
