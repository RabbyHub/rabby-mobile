import type { AppColorsTurboVariants } from '@/constant/theme';
import { RoundedFontStyles } from '@/core/utils/fonts';

import {
  getPerpsProMetadataTagContainerStyle,
  getPerpsProMetadataTagTextStyle,
  getPerpsProSolidSideTagContainerStyle,
  getPerpsProSolidSideTagTextStyle,
  getPerpsProTintedTagContainerStyle,
  getPerpsProTintedTagTextStyle,
} from './perpsProSemanticTagStyles';

const colorsTurbo = {
  'green-default': 'green-default',
  'green-light-1': 'green-light-1',
  'neutral-bg-5': 'neutral-bg-5',
  'neutral-foot': 'neutral-foot',
  'neutral-InvertHighlight': 'neutral-InvertHighlight',
  'red-default': 'red-default',
  'red-light-1': 'red-light-1',
} as AppColorsTurboVariants;

describe('perpsProSemanticTagStyles', () => {
  it('matches the metadata tag contract without a border or readability variant', () => {
    const container = getPerpsProMetadataTagContainerStyle(colorsTurbo);
    const text = getPerpsProMetadataTagTextStyle(colorsTurbo);

    expect(container).toEqual({
      backgroundColor: 'neutral-bg-5',
      borderCurve: 'continuous',
      borderRadius: 4,
      paddingHorizontal: 4,
      paddingVertical: 1,
    });
    expect(text).toEqual({
      color: 'neutral-foot',
      ...RoundedFontStyles.medium,
      fontSize: 12,
      lineHeight: 16,
    });
    expect(container).not.toHaveProperty('borderColor');
    expect(container).not.toHaveProperty('borderWidth');
    expect(text).not.toHaveProperty('fontVariant');
  });

  it.each([
    ['positive', 'green-light-1', 'green-default'],
    ['negative', 'red-light-1', 'red-default'],
  ] as const)(
    'matches the %s tinted tag contract',
    (tone, backgroundColor, color) => {
      const container = getPerpsProTintedTagContainerStyle(colorsTurbo, tone);
      const text = getPerpsProTintedTagTextStyle(colorsTurbo, tone);

      expect(container).toEqual({
        backgroundColor,
        borderCurve: 'continuous',
        borderRadius: 4,
        paddingHorizontal: 4,
        paddingVertical: 1,
      });
      expect(text).toEqual({
        color,
        ...RoundedFontStyles.medium,
        fontSize: 12,
        lineHeight: 16,
      });
      expect(container).not.toHaveProperty('borderColor');
      expect(container).not.toHaveProperty('borderWidth');
      expect(text).not.toHaveProperty('fontVariant');
    },
  );

  it.each([
    ['positive', 'green-default'],
    ['negative', 'red-default'],
  ] as const)(
    'matches the solid %s side tag contract',
    (tone, backgroundColor) => {
      const container = getPerpsProSolidSideTagContainerStyle(
        colorsTurbo,
        tone,
      );
      const text = getPerpsProSolidSideTagTextStyle(colorsTurbo);

      expect(container).toEqual({
        alignItems: 'center',
        backgroundColor,
        borderCurve: 'continuous',
        borderRadius: 4,
        height: 16,
        justifyContent: 'center',
        paddingHorizontal: 4,
      });
      expect(text).toEqual({
        color: 'neutral-InvertHighlight',
        ...RoundedFontStyles.bold,
        fontSize: 12,
        lineHeight: 16,
      });
      expect(container).not.toHaveProperty('borderColor');
      expect(container).not.toHaveProperty('borderWidth');
      expect(container).not.toHaveProperty('width');
      expect(text).not.toHaveProperty('fontVariant');
    },
  );
});
