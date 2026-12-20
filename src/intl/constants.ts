import deMessages from './de.json';
import enMessages from './en.json';
import frMessages from './fr.json';

export const MESSAGES: Record<string, Record<string, string>> = {
  de: deMessages,
  en: enMessages,
  // fr.json covers only part of the texts; the rest falls back to English
  fr: { ...enMessages, ...frMessages },
} as const;

export const COOKIE_NAME = 'language';

/** First browser language we have texts for, otherwise German. */
export const defaultLanguage = (): string =>
  (navigator.languages || [navigator.language])
    .map((l) => (l || '').slice(0, 2).toLowerCase())
    .find((l) => l in MESSAGES) || 'de';
