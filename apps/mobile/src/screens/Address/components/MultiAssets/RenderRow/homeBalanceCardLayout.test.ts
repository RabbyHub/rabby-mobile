import {
  getHomeMiniCurveSlotWidth,
  resolveHomeChangeRowLayout,
} from './homeBalanceCardLayout';

describe('homeBalanceCardLayout', () => {
  describe('getHomeMiniCurveSlotWidth', () => {
    it('uses narrow widths on <= 375dp screens while preserving compact and default tiers', () => {
      // Narrow tier (nova 12 活力版 360dp, iPhone SE/mini 375pt, zoomed 320dp)
      expect(getHomeMiniCurveSlotWidth(320, true)).toBe(76);
      expect(getHomeMiniCurveSlotWidth(360, true)).toBe(76);
      expect(getHomeMiniCurveSlotWidth(375, true)).toBe(76);
      expect(getHomeMiniCurveSlotWidth(360, false)).toBe(72);
      expect(getHomeMiniCurveSlotWidth(375, false)).toBe(72);

      // Compact tier (376..409, including iPhone Duo outer 382pt and iPhone 15 393pt)
      expect(getHomeMiniCurveSlotWidth(382, true)).toBe(100);
      expect(getHomeMiniCurveSlotWidth(393, true)).toBe(100);
      expect(getHomeMiniCurveSlotWidth(382, false)).toBe(92);

      // Default tier (>= 410)
      expect(getHomeMiniCurveSlotWidth(410, true)).toBe(116);
      expect(getHomeMiniCurveSlotWidth(430, false)).toBe(116);
    });
  });

  describe('resolveHomeChangeRowLayout', () => {
    it('returns default 14px/16px on standard screen with normal length text', () => {
      expect(
        resolveHomeChangeRowLayout({
          winWidth: 390,
          changePercent: '0.27%',
          change: '$12.34',
          isLoss: false,
          isHidden: false,
        }),
      ).toEqual({
        fontTier: 'default',
        fontSize: 14,
        arrowSize: 16,
        isNarrowScreen: false,
        isLongChangeText: false,
        isExtraLongChangeText: false,
      });
    });

    it('drops to 13px/16px on 21-22 chars and 12px/14px on >22 chars on standard screens', () => {
      // `+1.23%(+0.012 ETH)` (18) + `24h` (3) = 21 chars -> 13px / 16px arrow
      expect(
        resolveHomeChangeRowLayout({
          winWidth: 390,
          changePercent: '1.23%',
          change: '0.012 ETH',
          isLoss: false,
          isHidden: false,
        }),
      ).toEqual({
        fontTier: 'long',
        fontSize: 13,
        arrowSize: 16,
        isNarrowScreen: false,
        isLongChangeText: true,
        isExtraLongChangeText: false,
      });

      // `+0.27%(+0.0₄5052 BTC)` (21) + `24h` (3) = 24 chars -> 12px / 14px arrow
      expect(
        resolveHomeChangeRowLayout({
          winWidth: 390,
          changePercent: '0.27%',
          change: '0.0₄5052 BTC',
          isLoss: false,
          isHidden: false,
        }),
      ).toEqual({
        fontTier: 'compact',
        fontSize: 12,
        arrowSize: 14,
        isNarrowScreen: false,
        isLongChangeText: true,
        isExtraLongChangeText: true,
      });
    });

    it('uses 12px/14px on narrow (<= 375dp) screen with normal text and 11px/14px with long text', () => {
      expect(
        resolveHomeChangeRowLayout({
          winWidth: 360,
          changePercent: '0.27%',
          change: '$12.34',
          isLoss: false,
          isHidden: false,
        }),
      ).toEqual({
        fontTier: 'compact',
        fontSize: 12,
        arrowSize: 14,
        isNarrowScreen: true,
        isLongChangeText: false,
        isExtraLongChangeText: false,
      });

      expect(
        resolveHomeChangeRowLayout({
          winWidth: 360,
          changePercent: '0.27%',
          change: '0.0₄5052 BTC',
          isLoss: false,
          isHidden: false,
        }),
      ).toEqual({
        fontTier: 'extraCompact',
        fontSize: 11,
        arrowSize: 14,
        isNarrowScreen: true,
        isLongChangeText: true,
        isExtraLongChangeText: true,
      });
    });

    it('does not treat hidden or empty change text as long text', () => {
      expect(
        resolveHomeChangeRowLayout({
          winWidth: 360,
          changePercent: '0.27%',
          change: '0.0₄5052 BTC',
          isLoss: false,
          isHidden: true,
        }),
      ).toMatchObject({
        fontTier: 'compact',
        fontSize: 12,
        isLongChangeText: false,
        isExtraLongChangeText: false,
      });

      expect(
        resolveHomeChangeRowLayout({
          winWidth: 390,
          changePercent: '',
          change: '0.0₄5052 BTC',
          isLoss: false,
          isHidden: false,
        }),
      ).toMatchObject({
        fontTier: 'default',
        fontSize: 14,
        isLongChangeText: false,
        isExtraLongChangeText: false,
      });
    });
  });
});
