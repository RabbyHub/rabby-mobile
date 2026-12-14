import {
  makeActiveIcon2024FromCC,
  makeThemeIcon2024FromCC,
} from '@/hooks/makeThemeIcon';

import { default as RcIconMoreCC } from './icon-more-cc.svg';
export const RcIconMore = makeActiveIcon2024FromCC(RcIconMoreCC, ctx => ({
  activeColor: ctx.colorsTurbo['brand-default'],
  inactiveColor: ctx.colorsTurbo['neutral-info'],
}));

import { default as RcIconNavBackCC } from './icon-nav-back-cc.svg';
export const RcIconNavBack = makeActiveIcon2024FromCC(RcIconNavBackCC, ctx =>
  ctx.isLight
    ? {
        activeColor: ctx.colorsTurbo['brand-default'],
        inactiveColor: ctx.colorsTurbo['neutral-info'],
      }
    : {
        activeColor: ctx.colorsTurbo['brand-default'],
        inactiveColor: ctx.colorsTurbo['neutral-secondary'],
      },
);

import { default as RcIconNavForwardCC } from './icon-nav-forward-cc.svg';
export const RcIconNavForward = makeActiveIcon2024FromCC(
  RcIconNavForwardCC,
  ctx =>
    ctx.isLight
      ? {
          activeColor: ctx.colorsTurbo['brand-default'],
          inactiveColor: ctx.colorsTurbo['neutral-info'],
        }
      : {
          activeColor: ctx.colorsTurbo['brand-default'],
          inactiveColor: ctx.colorsTurbo['neutral-secondary'],
        },
);

import { default as RcIconNavReloadCC } from './icon-nav-reload.svg';
export const RcIconNavReload = makeActiveIcon2024FromCC(
  RcIconNavReloadCC,
  ctx => ({
    activeColor: ctx.colorsTurbo['brand-default'],
    inactiveColor: ctx.colorsTurbo['neutral-info'],
  }),
);

import { default as RcIconCloseDappCC } from './icon-close-dapp-cc.svg';
export const RcIconCloseDapp = makeThemeIcon2024FromCC(
  RcIconCloseDappCC,
  ctx => ({
    onLight: ctx.colorsTurbo['neutral-title-1'],
    onDark: ctx.colorsTurbo['neutral-title-1'],
  }),
);
