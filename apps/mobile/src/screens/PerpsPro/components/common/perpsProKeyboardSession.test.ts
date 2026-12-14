import {
  createPerpsProKeyboardSession,
  getPerpsProKeyboardAccessoryTop,
} from './perpsProKeyboardSession';

describe('Pro keyboard focus ownership', () => {
  it('adopts an input focused before activation with its latest minimum', () => {
    const session = createPerpsProKeyboardSession();
    const listener = jest.fn();
    session.subscribe(listener);
    const input = {
      blur: jest.fn(),
      isFocused: () => true,
      measureInWindow: jest.fn(),
    };
    session.focus({ id: 'amount', input, minimum: null, scrollTrade: true });
    session.updateMinimum('amount', '15.35 USDC');
    expect(session.getSnapshot()).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    session.setEnabled(true);
    expect(session.getSnapshot()).toMatchObject({
      id: 'amount',
      minimum: '15.35 USDC',
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps a pushed route enabled when the covered route blurs late', () => {
    const session = createPerpsProKeyboardSession();
    const input = {
      blur: jest.fn(),
      isFocused: () => true,
      measureInWindow: jest.fn(),
    };
    session.setEnabled(true, 'perps');
    session.setEnabled(true, 'detail');
    session.setEnabled(false, 'perps');
    session.focus({ id: 'amount', input, minimum: null, scrollTrade: false });
    // A repeated cleanup from the inactive route must not blur this input.
    session.setEnabled(false, 'perps');
    expect(session.getSnapshot()?.id).toBe('amount');
    expect(input.blur).not.toHaveBeenCalled();
  });

  it.each(['blur', 'disable', 'nativeBlur'] as const)(
    'does not restore a pending input after %s',
    action => {
      const session = createPerpsProKeyboardSession();
      const input = {
        blur: jest.fn(),
        isFocused: () => action !== 'nativeBlur',
        measureInWindow: jest.fn(),
      };
      session.focus({
        id: 'amount',
        input,
        minimum: '10 USDC',
        scrollTrade: true,
      });
      if (action === 'blur') {
        session.blur('amount');
      }
      if (action === 'disable') {
        session.setEnabled(false);
      }
      session.setEnabled(true);
      expect(session.getSnapshot()).toBeNull();
      if (action === 'disable') {
        expect(input.blur).toHaveBeenCalledTimes(1);
      }
    },
  );

  it('ignores a late blur and hint update from the previous input', () => {
    const session = createPerpsProKeyboardSession();
    const input = {
      blur: jest.fn(),
      isFocused: () => true,
      measureInWindow: jest.fn(),
    };
    session.setEnabled(true);
    session.focus({
      id: 'amount',
      input,
      minimum: '15.35 USDC',
      scrollTrade: true,
    });
    session.focus({ id: 'price', input, minimum: null, scrollTrade: false });
    session.blur('amount');
    session.updateMinimum('amount', '10 USDC');
    expect(session.getSnapshot()).toMatchObject({ id: 'price', minimum: null });
    session.setEnabled(false);
    expect(input.blur).toHaveBeenCalledTimes(1);
    expect(session.getSnapshot()).toBeNull();
  });

  it('does not publish identical hints and unregisters observers', () => {
    const session = createPerpsProKeyboardSession();
    const listener = jest.fn();
    const unsubscribe = session.subscribe(listener);
    session.setEnabled(true);
    session.focus({
      id: 'amount',
      input: {
        blur: jest.fn(),
        isFocused: () => true,
        measureInWindow: jest.fn(),
      },
      minimum: '10 USDC',
      scrollTrade: true,
    });
    session.updateMinimum('amount', '10 USDC');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    session.blur('amount');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('converts keyboard screen coordinates once, including an already-panned window', () => {
    expect(getPerpsProKeyboardAccessoryTop(560, 24)).toBe(488);
    expect(getPerpsProKeyboardAccessoryTop(560, -160)).toBe(672);
    expect(getPerpsProKeyboardAccessoryTop(20, 24)).toBe(0);
  });
});
