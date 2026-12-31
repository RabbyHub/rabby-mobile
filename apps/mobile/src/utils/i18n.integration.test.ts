import i18n, {
  addResourceBundle,
  DEFAULT_LANG,
  I18N_NS,
  SupportedLang,
  waitForI18nInitialized,
} from './i18n';

function messageModule(lang: SupportedLang) {
  const directory = lang === DEFAULT_LANG ? 'en' : lang;
  // Inspect the module cache without evaluating the JSON from the test.
  return require.cache[
    require.resolve(`../assets/locales/${directory}/messages.json`)
  ];
}

it('evaluates only the fallback at startup and registers the selected locale synchronously', async () => {
  const languages = Object.values(SupportedLang);
  expect(languages.filter(messageModule)).toEqual([DEFAULT_LANG]);
  expect(i18n.getResourceBundle(DEFAULT_LANG, I18N_NS)).toEqual(
    messageModule(DEFAULT_LANG)?.exports,
  );

  const selected = SupportedLang['zh-CN'];
  addResourceBundle(selected);
  expect(languages.filter(messageModule)).toEqual([DEFAULT_LANG, selected]);
  const bundle = i18n.getResourceBundle(selected, I18N_NS);
  expect(bundle).toEqual(messageModule(selected)?.exports);

  await waitForI18nInitialized();
  addResourceBundle(selected);
  expect(i18n.getResourceBundle(selected, I18N_NS)).toBe(bundle);

  await i18n.changeLanguage('xx-YY');
  expect(i18n.resolvedLanguage).toBe(DEFAULT_LANG);
  expect(languages.filter(messageModule)).toEqual([DEFAULT_LANG, selected]);

  for (const lang of languages) {
    await i18n.changeLanguage(lang);
    expect(messageModule(lang)).toBeDefined();
    expect(i18n.getResourceBundle(lang, I18N_NS)).toEqual(
      messageModule(lang)?.exports,
    );
  }
});
