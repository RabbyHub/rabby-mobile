jest.mock('@/constant/universalLink', () => ({
  ALLOWED_UL_DOMAINS: ['https://go.rabby.io', 'rabbygo://go.rabby.io'],
  UL_HOSTNAME: 'go.rabby.io',
  UL_MATCH_PREFIX: '/mobile/',
  UL_PATH_PREFIX: '/mobile/',
}));

jest.mock('@trezor/connect-mobile', () => ({
  __esModule: true,
  default: { handleDeeplink: jest.fn() },
}));

jest.mock('react-native', () => ({
  Linking: { addEventListener: jest.fn() },
}));

import TrezorConnect from '@trezor/connect-mobile';
import { Linking } from 'react-native';
import {
  TREZOR_CONNECT_CALLBACK_URL,
  isTrezorConnectCallbackUrl,
  withTrezorErrorInPayload,
} from '@/core/keyring-bridge/trezor/callbackUrl';
import {
  handleTrezorConnectUrl,
  startSubscribeTrezorConnectOnUrl,
} from './useTrezor';

const handleDeeplink = TrezorConnect.handleDeeplink as jest.Mock;

const callbackWith = (response: unknown) =>
  `${TREZOR_CONNECT_CALLBACK_URL}?id=abc-1&response=${encodeURIComponent(
    JSON.stringify(response),
  )}`;

const readResponse = (url: string) =>
  JSON.parse(
    decodeURIComponent(/[?&]response=([^&#]*)/.exec(url)?.[1] ?? 'null'),
  );

describe('Trezor Connect callback URL', () => {
  it('points Suite at the Rabby Go return link', () => {
    expect(TREZOR_CONNECT_CALLBACK_URL).toBe(
      'https://go.rabby.io/mobile/connect-trezor',
    );
  });

  it.each([
    'https://go.rabby.io/mobile/connect-trezor?id=1&response=%7B%7D',
    'rabbygo://go.rabby.io/mobile/connect-trezor?id=1',
    'HTTPS://GO.RABBY.IO/mobile/connect-trezor#ignored',
  ])('accepts %s', url => {
    expect(isTrezorConnectCallbackUrl(url)).toBe(true);
  });

  it.each([
    'https://go.rabby.io/mobile/money?_cmd=open-home',
    'https://go.rabby.io/mobile/connect-trezor/extra',
    'https://go.rabby.io.evil.test/mobile/connect-trezor?id=1',
    'wc:abc@2?relay-protocol=irn',
    'not a url',
  ])('rejects %s', url => {
    expect(isTrezorConnectCallbackUrl(url)).toBe(false);
  });

  it('copies a Connect 10 error into payload for connect-mobile', () => {
    const error = { message: 'Cancelled', code: 'Method_Cancel' };
    const url = `${callbackWith({ success: false, error })}#tail`;

    const patched = withTrezorErrorInPayload(url);

    expect(readResponse(patched)).toEqual({
      success: false,
      error,
      payload: error,
    });
    expect(patched.startsWith(`${TREZOR_CONNECT_CALLBACK_URL}?id=abc-1&`)).toBe(
      true,
    );
    expect(patched.endsWith('#tail')).toBe(true);
  });

  it.each([
    ['a success', { success: true, payload: { signature: '0x1' } }],
    [
      'a Connect 9 failure',
      {
        success: false,
        payload: { error: 'Cancelled', code: 'Method_Cancel' },
      },
    ],
  ])('keeps %s unchanged', (_name, response) => {
    const url = callbackWith(response);
    expect(withTrezorErrorInPayload(url)).toBe(url);
  });

  it.each([
    `${TREZOR_CONNECT_CALLBACK_URL}`,
    `${TREZOR_CONNECT_CALLBACK_URL}?id=abc-1`,
    `${TREZOR_CONNECT_CALLBACK_URL}?id=abc-1&response=%7Bbroken`,
    `${TREZOR_CONNECT_CALLBACK_URL}?id=abc-1&response=%E0%A4%A`,
    `${TREZOR_CONNECT_CALLBACK_URL}?id=abc-1&response=%5B1%5D`,
    `${TREZOR_CONNECT_CALLBACK_URL}?id=abc-1&response`,
    'not a url',
  ])('leaves %s for connect-mobile to reject', url => {
    expect(withTrezorErrorInPayload(url)).toBe(url);
  });
});

describe('handleTrezorConnectUrl', () => {
  beforeEach(() => {
    handleDeeplink.mockReset();
  });

  it('ignores links that are not Trezor callbacks', () => {
    // A link without `id` would settle every pending Trezor call with an error.
    expect(handleTrezorConnectUrl('https://go.rabby.io/mobile/money')).toBe(
      false,
    );
    expect(handleDeeplink).not.toHaveBeenCalled();
  });

  it('hands the callback to connect-mobile with the error in payload', () => {
    const error = { message: 'Unknown error', code: 'Failure_UnknownCode' };

    expect(
      handleTrezorConnectUrl(callbackWith({ success: false, error })),
    ).toBe(true);

    expect(handleDeeplink).toHaveBeenCalledTimes(1);
    expect(readResponse(handleDeeplink.mock.calls[0][0]).payload).toEqual(
      error,
    );
  });

  it('keeps the app listener alive when connect-mobile throws', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    handleDeeplink.mockImplementation(() => {
      throw new TypeError('Cannot destructure undefined');
    });

    expect(() =>
      handleTrezorConnectUrl(`${TREZOR_CONNECT_CALLBACK_URL}?id=1&response=x`),
    ).not.toThrow();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('subscribes to app links without Connect 9 device events', () => {
    const subscription = { remove: jest.fn() };
    (Linking.addEventListener as jest.Mock).mockReturnValue(subscription);

    expect(startSubscribeTrezorConnectOnUrl()).toBe(subscription);

    const listener = (Linking.addEventListener as jest.Mock).mock.calls[0][1];
    listener({ url: callbackWith({ success: true, payload: {} }) });
    expect(handleDeeplink).toHaveBeenCalledTimes(1);
  });
});
