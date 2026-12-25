import type { SupportedLocale } from '../brand';
import idDict from './id.json';
import enDict from './en.json';

export type Messages = typeof idDict;

const DICTS: Record<SupportedLocale, Messages> = {
  id: idDict,
  en: enDict,
};

export function getMessages(locale: SupportedLocale): Messages {
  return DICTS[locale] ?? DICTS.id;
}

export function formatMessage(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? `{${key}}`));
}

export function t(
  locale: SupportedLocale,
  path: string,
  vars?: Record<string, string | number>,
): string {
  const dict = getMessages(locale) as unknown as Record<string, unknown>;
  const parts = path.split('.');
  let cur: unknown = dict;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return path;
    }
  }
  return typeof cur === 'string' ? formatMessage(cur, vars) : path;
}
