import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import { render } from '@testing-library/react-native';
import { Gesture } from 'react-native-gesture-handler';
import type { GestureType, NativeGesture } from 'react-native-gesture-handler';

import {
  DrawerPagerGestureContext,
  useDrawerPageScrollGesture,
} from './drawerPageGesture';

const renderPages = (
  drawerGesture: GestureType,
  pagerGesture: GestureType | null = null,
) => {
  const pages: Record<string, NativeGesture> = {};
  const Page = ({ name }: { name: string }) => {
    pages[name] = useDrawerPageScrollGesture(drawerGesture);
    return null;
  };
  const tree = () => (
    <DrawerPagerGestureContext.Provider value={pagerGesture}>
      <Page name="more" />
      <Page name="favorite" />
      <Page name="all" />
    </DrawerPagerGestureContext.Provider>
  );
  const screen = render(tree());

  return { pages, rerender: () => screen.rerender(tree()) };
};

describe('useDrawerPageScrollGesture', () => {
  it('gives every page its own gesture object', () => {
    const { pages } = renderPages(Gesture.Pan());

    // A detector re-tags the object it attaches, so pages sharing one object
    // leave every earlier page's native handler undropped.
    expect(new Set(Object.values(pages)).size).toBe(3);
  });

  it('runs each page scroll alongside the drawer pull', () => {
    const drawerGesture = Gesture.Pan();
    const { pages } = renderPages(drawerGesture);

    for (const page of Object.values(pages)) {
      expect(page.config.simultaneousWith).toEqual([drawerGesture]);
      expect(page.config.shouldCancelWhenOutside).toBe(false);
    }
  });

  it('also runs it alongside the Android pager swipe', () => {
    const drawerGesture = Gesture.Pan();
    const pagerGesture = Gesture.Pan();
    const { pages } = renderPages(drawerGesture, pagerGesture);

    for (const page of Object.values(pages)) {
      expect(page.config.simultaneousWith).toEqual([
        drawerGesture,
        pagerGesture,
      ]);
    }
  });

  it('keeps a page on the same object across renders', () => {
    const { pages, rerender } = renderPages(Gesture.Pan());
    const first = { ...pages };

    rerender();

    expect(pages.more).toBe(first.more);
    expect(pages.favorite).toBe(first.favorite);
    expect(pages.all).toBe(first.all);
  });
});
