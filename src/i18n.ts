import en from './i18n/en.json';

export type I18nKey = keyof typeof en;

// ponytail: single locale dictionary now; swap map when zh.json is added
export function t(key: I18nKey, vars?: Record<string, string | number>): string {
  let str: string = en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}
