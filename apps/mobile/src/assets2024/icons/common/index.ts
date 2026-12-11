import RcPinCC from './pin-cc.svg';
import RcIconWarningCC from './warning-cc.svg';
export { default as RcIconWarningCircleCC } from './warning-circle-cc.svg';
import RcCheckboxEmptyCC from './checkbox-empty-cc.svg';
import RcCheckboxFilledBrand from './checkbox-filled-brand.svg';
import RcScannerCC from './scanner-cc.svg';
import RcIconGlobeCC from './globe-cc.svg';

import { makeThemeIcon2024FromCC } from '@/hooks/makeThemeIcon';

const RcCheckboxEmpty = makeThemeIcon2024FromCC(RcCheckboxEmptyCC, ctx => ({
  onLight: ctx.colorsTurbo['neutral-info'],
  onDark: ctx.colorsTurbo['neutral-info'],
}));

export const ICONS_COMMON_2024 = {
  RcPinCC,

  RcCheckboxEmpty,
  RcCheckboxFilledBrand,
  RcScanner: makeThemeIcon2024FromCC(
    RcScannerCC,
    ctx => ({
      onLight: ctx.colorsTurbo['neutral-body'],
      onDark: ctx.colorsTurbo['neutral-body'],
    }),
    { allowColorProp: true },
  ),
};

export { RcIconWarningCC };
export { RcIconGlobeCC };
