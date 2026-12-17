import {
  getAutoFloorUpStep,
  getAutoScrollOffset,
  getDrawerTranslateYForHeight,
  getFirstFloorClearOffset,
  getFirstFloorRevealOffset,
  getHomeFloorTravel,
  getScrollContainerPb,
  homeDrawerAnimateMutable,
  isSecondFloorFullyOpen,
  resetHomeDrawerAnimateState,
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

describe('getFirstFloorClearOffset', () => {
  // An iPhone 16: the edit footer starts at 705, a card rests 22 above it.
  const lineY = 683;

  it('lifts a point under the line up to it', () => {
    // The last card's bottom edge, with the Home at its top.
    expect(getFirstFloorClearOffset(0, 741, lineY)).toBe(58);
  });

  it('adds to what is already scrolled', () => {
    expect(getFirstFloorClearOffset(120, 741, lineY)).toBe(178);
  });

  it('leaves the list where it is when the point is clear already', () => {
    expect(getFirstFloorClearOffset(120, 683, lineY)).toBe(120);
    expect(getFirstFloorClearOffset(120, 400, lineY)).toBe(120);
  });
});

describe('getAutoFloorUpStep', () => {
  /**
   * Runs a whole trip to the second floor. `listEndAt` gives the list's end
   * as known on each frame. Returns where the list and the floors are after
   * each frame.
   */
  function run(
    progresses: number[],
    listEndAt: (progress: number) => number,
    travel: number,
  ) {
    let offset = 0;
    let floor = 0;
    let prevProgress = 0;
    return progresses.map(progress => {
      const step = getAutoFloorUpStep(
        Math.max(0, listEndAt(progress) - offset),
        travel - floor,
        prevProgress,
        progress,
      );
      offset += step.scroll;
      floor += step.floor;
      prevProgress = progress;
      return { offset, floor, moved: step.scroll + step.floor };
    });
  }

  it('moves the page as one piece: the list first, then the floors', () => {
    const frames = run([0.1, 0.25, 0.5, 1], () => 100, 500);

    // 600 in all, at the pace of the progress.
    expect(frames[0]!.offset).toBeCloseTo(60);
    expect(frames[0]!.floor).toBeCloseTo(0);
    expect(frames[1]!.offset).toBeCloseTo(100);
    expect(frames[1]!.floor).toBeCloseTo(50);
    expect(frames[2]!.offset).toBeCloseTo(100);
    expect(frames[2]!.floor).toBeCloseTo(200);
    expect(frames[3]!.offset).toBeCloseTo(100);
    expect(frames[3]!.floor).toBeCloseTo(500);
  });

  it('keeps one pace across the point where the list ends', () => {
    const frames = run([0.2, 0.4, 0.6, 0.8, 1], () => 150, 350);

    // Even progress, even steps: the page does not slow down or stop where
    // the scroll hands over to the floors.
    frames.forEach(frame => expect(frame.moved).toBeCloseTo(100));
  });

  it('gives the floors nothing while the list has some way to go', () => {
    const step = getAutoFloorUpStep(80, 500, 0, 0.1);

    expect(step.scroll).toBeCloseTo(58);
    expect(step.floor).toBe(0);
  });

  it('takes up a list end that turns up late', () => {
    // The edit layout is mounted after the first frame: the list has no way
    // to go at first, and 100 from the second frame on.
    const frames = run(
      [0.1, 0.25, 0.5, 1],
      progress => (progress < 0.25 ? 0 : 100),
      500,
    );

    // The floors start, then wait for the list.
    expect(frames[0]!.floor).toBeCloseTo(50);
    expect(frames[1]!.floor).toBeCloseTo(50);
    expect(frames[1]!.offset).toBeGreaterThan(0);
    // The page itself never stops, and both arrive.
    frames.forEach(frame => expect(frame.moved).toBeGreaterThan(0));
    expect(frames[3]!.offset).toBeCloseTo(100);
    expect(frames[3]!.floor).toBeCloseTo(500);
  });

  it('does nothing on a frame that does not advance', () => {
    expect(getAutoFloorUpStep(100, 500, 0.5, 0.5)).toEqual({
      scroll: 0,
      floor: 0,
    });
  });

  it('has nothing to do once both are there', () => {
    expect(getAutoFloorUpStep(0, 0, 0.5, 1)).toEqual({ scroll: 0, floor: 0 });
  });
});

describe('getAutoScrollOffset', () => {
  /** Runs a whole scroll; `targetAt` gives the target known on each frame. */
  function run(
    start: number,
    progresses: number[],
    targetAt: (progress: number) => number,
  ) {
    let offset = start;
    let prevProgress = 0;
    return progresses.map(progress => {
      offset = getAutoScrollOffset(
        offset,
        targetAt(progress),
        prevProgress,
        progress,
      );
      prevProgress = progress;
      return offset;
    });
  }

  it('is the plain interpolation while the target stays put', () => {
    const offsets = run(100, [0.25, 0.5, 0.75, 1], () => 300);
    expect(offsets[0]).toBeCloseTo(150);
    expect(offsets[1]).toBeCloseTo(200);
    expect(offsets[2]).toBeCloseTo(250);
    expect(offsets[3]).toBe(300);
  });

  it('lands on a target that moved on the way, without a jump', () => {
    // The end of the list is reported 200 further once edit mode is laid
    // out, a quarter of the way in.
    const offsets = run(0, [0.25, 0.5, 0.75, 1], progress =>
      progress <= 0.25 ? 100 : 300,
    );
    expect(offsets[0]).toBeCloseTo(25);
    // A third of what is left to the new target, not a third of the way.
    expect(offsets[1]).toBeCloseTo(25 + 275 / 3);
    expect(offsets[3]).toBe(300);
    for (let index = 1; index < offsets.length; index++) {
      expect(offsets[index]).toBeGreaterThan(offsets[index - 1]);
    }
  });

  it('waits at the end it knows until a further one is reported', () => {
    // Already at the old end, which is all the list has for two frames.
    const offsets = run(120, [0.1, 0.2, 0.6, 1], progress =>
      progress <= 0.2 ? 120 : 320,
    );
    expect(offsets[0]).toBe(120);
    expect(offsets[1]).toBe(120);
    expect(offsets[2]).toBeCloseTo(220);
    expect(offsets[3]).toBe(320);
  });

  it('comes back when the target ends up behind it', () => {
    const offsets = run(0, [0.5, 1], progress => (progress <= 0.5 ? 400 : 100));
    expect(offsets[0]).toBeCloseTo(200);
    expect(offsets[1]).toBe(100);
  });

  it('stays put on a frame that makes no progress', () => {
    expect(getAutoScrollOffset(80, 300, 0.4, 0.4)).toBe(80);
    expect(getAutoScrollOffset(80, 300, 0.4, 0.3)).toBe(80);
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

// A height change must re-derive the absolute drag offset: Duo 673 -> 951
// used to freeze the drawer half-way.
describe('getDrawerTranslateYForHeight', () => {
  it('parks an expanded drawer one full new screen up', () => {
    expect(
      getDrawerTranslateYForHeight({ height: 951, isExpanded: true }),
    ).toBe(-951);
    expect(
      getDrawerTranslateYForHeight({ height: 678, isExpanded: true }),
    ).toBe(-678);
  });

  it('keeps a collapsed drawer closed', () => {
    expect(
      getDrawerTranslateYForHeight({ height: 951, isExpanded: false }),
    ).toBe(0);
  });

  it('stays closed when the height is not usable yet', () => {
    expect(getDrawerTranslateYForHeight({ height: 0, isExpanded: true })).toBe(
      0,
    );
    expect(getDrawerTranslateYForHeight({ height: -1, isExpanded: true })).toBe(
      0,
    );
  });
});

describe('resetHomeDrawerAnimateState', () => {
  afterEach(() => {
    resetHomeDrawerAnimateState({ includeLayout: true });
  });

  it('resets drawer open/gesture state without clobbering mounted layout measurements by default', () => {
    homeDrawerAnimateMutable.tabsOpacity.value = 0;
    homeDrawerAnimateMutable.pullPercent.value = -100;
    homeDrawerAnimateMutable.isExpanded.value = true;
    homeDrawerAnimateMutable.translateY.value = -852;
    homeDrawerAnimateMutable.editingFloorTravel.value = 548;
    homeDrawerAnimateMutable.firstFloorRevealY.value = 120;
    homeDrawerAnimateMutable.firstFloorClearY.value = 240;
    homeDrawerAnimateMutable.secondFloorAutoOpen.value = true;
    homeDrawerAnimateMutable.drawerTabPosition.value = 2;
    homeDrawerAnimateMutable.scrollViewContentHeight.value = 1200;
    homeDrawerAnimateMutable.scrollViewLayoutHeight.value = 800;
    homeDrawerAnimateMutable.swipeUpHintHeight.value = 64;
    homeDrawerAnimateMutable.firstFloorContentEnd.value = 900;
    homeDrawerAnimateMutable.secondFloorSwipeEnabled.value = false;

    resetHomeDrawerAnimateState();

    expect(homeDrawerAnimateMutable.tabsOpacity.value).toBe(1);
    expect(homeDrawerAnimateMutable.pullPercent.value).toBe(0);
    expect(homeDrawerAnimateMutable.isExpanded.value).toBe(false);
    expect(homeDrawerAnimateMutable.translateY.value).toBe(0);
    expect(homeDrawerAnimateMutable.editingFloorTravel.value).toBe(0);
    expect(homeDrawerAnimateMutable.firstFloorRevealY.value).toBe(-1);
    expect(homeDrawerAnimateMutable.firstFloorClearY.value).toBe(-1);
    expect(homeDrawerAnimateMutable.secondFloorAutoOpen.value).toBe(false);
    expect(homeDrawerAnimateMutable.drawerTabPosition.value).toBe(0);
    // Layout measurements written by newly mounted children are preserved
    expect(homeDrawerAnimateMutable.scrollViewContentHeight.value).toBe(1200);
    expect(homeDrawerAnimateMutable.scrollViewLayoutHeight.value).toBe(800);
    expect(homeDrawerAnimateMutable.swipeUpHintHeight.value).toBe(64);
    expect(homeDrawerAnimateMutable.firstFloorContentEnd.value).toBe(900);
    expect(homeDrawerAnimateMutable.secondFloorSwipeEnabled.value).toBe(false);
  });

  it('also resets layout measurements when includeLayout is true', () => {
    homeDrawerAnimateMutable.isExpanded.value = true;
    homeDrawerAnimateMutable.translateY.value = -852;
    homeDrawerAnimateMutable.scrollViewContentHeight.value = 1200;
    homeDrawerAnimateMutable.scrollViewLayoutHeight.value = 800;
    homeDrawerAnimateMutable.swipeUpHintHeight.value = 64;
    homeDrawerAnimateMutable.firstFloorContentEnd.value = 900;
    homeDrawerAnimateMutable.secondFloorSwipeEnabled.value = false;

    resetHomeDrawerAnimateState({ includeLayout: true });

    expect(homeDrawerAnimateMutable.isExpanded.value).toBe(false);
    expect(homeDrawerAnimateMutable.translateY.value).toBe(0);
    expect(homeDrawerAnimateMutable.scrollViewContentHeight.value).toBe(0);
    expect(homeDrawerAnimateMutable.scrollViewLayoutHeight.value).toBe(0);
    expect(homeDrawerAnimateMutable.swipeUpHintHeight.value).toBe(0);
    expect(homeDrawerAnimateMutable.firstFloorContentEnd.value).toBe(0);
    expect(homeDrawerAnimateMutable.secondFloorSwipeEnabled.value).toBe(true);
  });
});
