import { ThemeColorsOld, ThemeColorsTurbo } from '@/constant/theme';
import { getBottomButtonBottomOffset } from '@/constant/layout';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { StyleSheet } from 'react-native';

import { getPerpsProTransferSheetStyles } from './PerpsProTransferSheet.styles';

const getStyles = (isLight: boolean) =>
  getPerpsProTransferSheetStyles.getStyles({
    classicalColors: isLight ? ThemeColorsOld.light : ThemeColorsOld.dark,
    colors: isLight ? ThemeColorsOld.light : ThemeColorsOld.dark,
    colorsTurbo: isLight ? ThemeColorsTurbo.light : ThemeColorsTurbo.dark,
    isLight,
    safeAreaInsets: { bottom: 0, left: 0, right: 0, top: 0 },
  });

describe('PerpsProTransferSheet Figma styles', () => {
  it('matches the approved Light geometry, typography, surfaces, and button treatment', () => {
    const styles = getStyles(true);
    const handle = StyleSheet.flatten(styles.handle);
    const indicator = StyleSheet.flatten(styles.handleIndicator);

    expect(handle).toMatchObject({
      height: 40,
      paddingBottom: 24,
      paddingTop: 10,
    });
    expect(indicator).toMatchObject({
      backgroundColor: ThemeColorsTurbo.light['neutral-sheet-handle'],
      borderRadius: 3,
      height: 6,
      width: 50,
    });
    expect(handle.paddingTop + indicator.height + handle.paddingBottom).toBe(
      handle.height,
    );
    expect(StyleSheet.flatten(styles.title)).toMatchObject({
      ...RoundedFontStyles.heavy,
      fontSize: 20,
      lineHeight: 24,
    });
    // Figma 86313:146099: bg-1 sheet, bg-2 inputs, bg-5 shortcuts.
    expect(StyleSheet.flatten(styles.background)).toMatchObject({
      backgroundColor: ThemeColorsTurbo.light['neutral-bg-1'],
    });
    expect(StyleSheet.flatten(styles.sectionLabel)).toMatchObject({
      ...RoundedFontStyles.bold,
      fontSize: 17,
      lineHeight: 22,
    });
    expect(StyleSheet.flatten(styles.directionCard)).toMatchObject({
      backgroundColor: ThemeColorsTurbo.light['neutral-bg-2'],
      borderRadius: 12,
      height: 92,
    });
    expect(StyleSheet.flatten(styles.amountField)).toMatchObject({
      backgroundColor: ThemeColorsTurbo.light['neutral-bg-2'],
      borderRadius: 16,
      height: 76,
    });
    expect(StyleSheet.flatten(styles.tokenPill)).toMatchObject({
      backgroundColor: ThemeColorsTurbo.light['neutral-line'],
      borderRadius: 100,
      padding: 4,
    });
    expect(StyleSheet.flatten(styles.shortcuts)).toMatchObject({ gap: 8 });
    expect(StyleSheet.flatten(styles.shortcut)).toMatchObject({
      backgroundColor: ThemeColorsTurbo.light['neutral-bg-5'],
      borderRadius: 6,
      height: 40,
    });
    expect(StyleSheet.flatten(styles.shortcutText)).toMatchObject({
      ...RoundedFontStyles.medium,
      fontSize: 14,
      lineHeight: 18,
    });
    expect(StyleSheet.flatten(styles.amountInput)).toMatchObject({
      ...RoundedFontStyles.bold,
      fontSize: 28,
      lineHeight: 36,
    });
    expect(StyleSheet.flatten(styles.button)).toMatchObject({
      borderRadius: 12,
      elevation: 4,
      shadowColor: 'rgba(112, 132, 255, 0.1)',
      shadowOffset: { height: 8, width: 0 },
      shadowOpacity: 1,
      shadowRadius: 12,
    });
    expect(StyleSheet.flatten(styles.footer)).toMatchObject({
      paddingBottom: getBottomButtonBottomOffset(0),
      paddingTop: 24,
    });
  });

  it('keeps Dark cards distinct from the sheet and the nested token pill', () => {
    const styles = getStyles(false);

    expect(StyleSheet.flatten(styles.directionCard)).toMatchObject({
      backgroundColor: ThemeColorsTurbo.dark['neutral-bg-3'],
    });
    expect(StyleSheet.flatten(styles.amountField)).toMatchObject({
      backgroundColor: ThemeColorsTurbo.dark['neutral-bg-3'],
    });
    expect(StyleSheet.flatten(styles.shortcut)).toMatchObject({
      backgroundColor: ThemeColorsTurbo.dark['neutral-bg-5'],
    });
    for (const card of [
      styles.directionCard,
      styles.amountField,
      styles.shortcut,
    ]) {
      expect(StyleSheet.flatten(card).backgroundColor).not.toBe(
        StyleSheet.flatten(styles.background).backgroundColor,
      );
    }
    expect(StyleSheet.flatten(styles.tokenPill).backgroundColor).toBe(
      ThemeColorsTurbo.dark['neutral-line'],
    );
    expect(StyleSheet.flatten(styles.handleIndicator)).toMatchObject({
      backgroundColor: ThemeColorsTurbo.dark['neutral-sheet-handle'],
    });
  });
});
