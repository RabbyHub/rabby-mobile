import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import codeConfig from '@/assets/locales/index.json';
import { APP_RUNTIME_ENV } from '@/constant/env';

declare global {
  var __RABBY_I18N__: typeof i18n | undefined;
}

export enum SupportedLang {
  'en-US' = 'en-US',
  'zh-CN' = 'zh-CN',
  'zh-Hant' = 'zh-Hant',
  'ko-KR' = 'ko-KR',
  'ja-JP' = 'ja-JP',
  'th-TH' = 'th-TH',
  'ru-RU' = 'ru-RU',
  'vi-VN' = 'vi-VN',
  'fr-FR' = 'fr-FR',
  'es-ES' = 'es-ES',
  'de-DE' = 'de-DE',
  'pt-PT' = 'pt-PT',
  'id-ID' = 'id-ID',
  'tr-TR' = 'tr-TR',
}

export const DEFAULT_LANG = SupportedLang['en-US'];

// Keep registration synchronous (including before i18next.init resolves).
// Static paths let Metro bundle every language without evaluating the unused
// message trees on the startup path.
const loadLocale: Record<SupportedLang, () => object> = {
  'en-US': () => require('@/assets/locales/en/messages.json'),
  'zh-CN': () => require('@/assets/locales/zh-CN/messages.json'),
  'zh-Hant': () => require('@/assets/locales/zh-Hant/messages.json'),
  'ko-KR': () => require('@/assets/locales/ko-KR/messages.json'),
  'ja-JP': () => require('@/assets/locales/ja-JP/messages.json'),
  'th-TH': () => require('@/assets/locales/th-TH/messages.json'),
  'ru-RU': () => require('@/assets/locales/ru-RU/messages.json'),
  'vi-VN': () => require('@/assets/locales/vi-VN/messages.json'),
  'fr-FR': () => require('@/assets/locales/fr-FR/messages.json'),
  'es-ES': () => require('@/assets/locales/es-ES/messages.json'),
  'de-DE': () => require('@/assets/locales/de-DE/messages.json'),
  'pt-PT': () => require('@/assets/locales/pt-PT/messages.json'),
  'id-ID': () => require('@/assets/locales/id-ID/messages.json'),
  'tr-TR': () => require('@/assets/locales/tr-TR/messages.json'),
};

export const SupportedLangs = (
  codeConfig as { code: SupportedLang; name: string }[]
).reduce(
  (accu, item) => {
    if (SupportedLang.hasOwnProperty(item.code)) {
      accu.push({ lang: item.code, label: item.name, isRTL: false });
    }

    return accu;
  },
  [] as {
    isRTL: boolean;
    lang: SupportedLang;
    label: string;
  }[],
);

export function filterSupportedLang(lang: string): SupportedLang {
  if (SupportedLang.hasOwnProperty(lang)) {
    return lang as SupportedLang;
  }

  return DEFAULT_LANG;
}

export const i18nInitPromise = i18n
  .use(initReactI18next) // passes i18n down to react-i18next
  .init({
    fallbackLng: 'en-US',
    defaultNS: 'translations',
    interpolation: {
      escapeValue: false, // react already safes from xss
      skipOnVariables: true,
    },
    returnNull: false,
    returnEmptyString: false,
  });

export async function waitForI18nInitialized() {
  await i18nInitPromise;
}

export const I18N_NS = 'translations';

export function addResourceBundle(locale: SupportedLang) {
  if (i18n.hasResourceBundle(locale, I18N_NS)) {
    return;
  }
  const bundle = SupportedLang.hasOwnProperty(locale)
    ? loadLocale[locale]()
    : undefined;

  i18n.addResourceBundle(locale, I18N_NS, bundle);
}

addResourceBundle('en-US' as SupportedLang);

const shouldExposeI18nGlobal =
  APP_RUNTIME_ENV === 'development' || APP_RUNTIME_ENV === 'regression';

if (shouldExposeI18nGlobal) {
  // Exposed for the Metro-injected live preview runtime.
  globalThis.__RABBY_I18N__ = i18n;
}

i18n.on('languageChanged', function (lng: string) {
  addResourceBundle(filterSupportedLang(lng));
});

export default i18n;
