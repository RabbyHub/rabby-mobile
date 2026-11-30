import {
  getFirstFloorRevealOffset,
  getHomeFloorTravel,
  getScrollContainerPb,
  isSecondFloorFullyOpen,
  shouldHoldFirstFloorAtEnd,
} from './useHomeDrawerAnimate';

describe('getHomeFloorTravel', () => {
  const screenHeight = 852;

  it('is a full screen outside the feature-card edit mode', () => {
    expect(getHomeFloorTravel(screenHeight, 0)).toBe(screenHeight);
    expect(getHomeFloorTravel(screenHeight, -1)).toBe(screenHeight);
  });

  it('is the edit-mode distance while the cards are edited', () => {
    expect(getHomeFloorTravel(screenHeight, 548)).toBe(548);
  });

  it('never exceeds a full screen', () => {
    expect(getHomeFloorTravel(screenHeight, screenHeight + 200)).toBe(
      screenHeight,
    );
  });

  it('keeps a minimum distance when the hint sits high on the screen', () => {
    const travel = getHomeFloorTravel(screenHeight, 40);

    expect(travel).toBeGreaterThan(40);
    expect(travel).toBeCloseTo(screenHeight * 0.35);
  });

  it('passes an unmeasured screen through', () => {
    expect(getHomeFloorTravel(0, 548)).toBe(0);
  });
});

describe('isSecondFloorFullyOpen', () => {
  const screenHeight = 852;

  it('is true once the drawer has travelled a full screen', () => {
    expect(isSecondFloorFullyOpen(-screenHeight, screenHeight)).toBe(true);
    expect(isSecondFloorFullyOpen(-screenHeight - 1, screenHeight)).toBe(true);
  });

  it('is false anywhere short of that', () => {
    // The first floor is back in view from the first point of the way down.
    expect(isSecondFloorFullyOpen(-screenHeight + 1, screenHeight)).toBe(false);
    expect(isSecondFloorFullyOpen(-400, screenHeight)).toBe(false);
    expect(isSecondFloorFullyOpen(0, screenHeight)).toBe(false);
  });

  it('is false before the screen is measured', () => {
    // A drawer at 0 over a screen of 0 is closed, not open.
    expect(isSecondFloorFullyOpen(0, 0)).toBe(false);
  });
});

describe('shouldHoldFirstFloorAtEnd', () => {
  const screenHeight = 852;
  const editingTravel = 548;

  it('holds while the drawer rests fully open', () => {
    expect(shouldHoldFirstFloorAtEnd(-screenHeight, screenHeight, 0)).toBe(
      true,
    );
    expect(
      shouldHoldFirstFloorAtEnd(-screenHeight, screenHeight, editingTravel),
    ).toBe(true);
  });

  it('leaves the list alone on the way down outside edit mode', () => {
    // The list is scrolled back to its top there.
    expect(shouldHoldFirstFloorAtEnd(-400, screenHeight, 0)).toBe(false);
    expect(shouldHoldFirstFloorAtEnd(-1, screenHeight, 0)).toBe(false);
  });

  it('holds for as long as the drawer is on screen in edit mode', () => {
    expect(shouldHoldFirstFloorAtEnd(-400, screenHeight, editingTravel)).toBe(
      true,
    );
    expect(shouldHoldFirstFloorAtEnd(-1, screenHeight, editingTravel)).toBe(
      true,
    );
  });

  it('never holds once the drawer is closed', () => {
    expect(shouldHoldFirstFloorAtEnd(0, screenHeight, 0)).toBe(false);
    expect(shouldHoldFirstFloorAtEnd(0, screenHeight, editingTravel)).toBe(
      false,
    );
  });

  it('does not hold before the screen is measured', () => {
    expect(shouldHoldFirstFloorAtEnd(0, 0, editingTravel)).toBe(false);
  });
});

describe('getFirstFloorRevealOffset', () => {
  // The list's viewport starts under the Home header.
  const viewportTop = 119;

  it('scrolls by the distance from the point to the top of the viewport', () => {
    // Home at its top, the point 480pt down the window.
    expect(getFirstFloorRevealOffset(0, 480, viewportTop)).toBe(361);
  });

  it('adds to what is already scrolled', () => {
    expect(getFirstFloorRevealOffset(100, 380, viewportTop)).toBe(361);
  });

  it('scrolls back when the point is above the viewport', () => {
    expect(getFirstFloorRevealOffset(300, 19, viewportTop)).toBe(200);
  });

  it('never asks for a negative offset', () => {
    expect(getFirstFloorRevealOffset(20, 19, viewportTop)).toBe(0);
  });
});

describe('getScrollContainerPb', () => {
  it('is the designed gap on iOS, whatever the home indicator takes', () => {
    expect(getScrollContainerPb(0)).toBe(30);
    expect(getScrollContainerPb(34)).toBe(30);
  });

  it('clears an Android navigation bar that is taller than the gap', () => {
    jest.isolateModules(() => {
      jest.doMock('@/core/native/utils', () => ({
        ...jest.requireActual('@/core/native/utils'),
        IS_ANDROID: true,
        IS_IOS: false,
      }));
      const android: typeof import('./useHomeDrawerAnimate') = require('./useHomeDrawerAnimate');

      expect(android.getScrollContainerPb(0)).toBe(30);
      expect(android.getScrollContainerPb(24)).toBe(30);
      expect(android.getScrollContainerPb(48)).toBe(48);
    });
    jest.dontMock('@/core/native/utils');
  });
});
