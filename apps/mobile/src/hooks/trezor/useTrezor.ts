import { Linking } from 'react-native';
import TrezorConnect from '@trezor/connect-mobile';
import {
  isTrezorConnectCallbackUrl,
  withTrezorErrorInPayload,
} from '@/core/keyring-bridge/trezor/callbackUrl';

export const handleTrezorConnectUrl = (url: string) => {
  if (!isTrezorConnectCallbackUrl(url)) {
    return false;
  }

  try {
    TrezorConnect.handleDeeplink(withTrezorErrorInPayload(url));
  } catch (error) {
    // connect-mobile 10.0.1 settles the call with an error before it throws
    // on a malformed `response`, so the pending request is already answered.
    console.error('TrezorConnect handleDeeplink error', error);
  }
  return true;
};

export const startSubscribeTrezorConnectOnUrl = () => {
  // Connect 10 removed `TrezorConnect.on`: Trezor Suite owns device events.
  const subscription = Linking.addEventListener('url', event => {
    handleTrezorConnectUrl(event.url);
  });

  return subscription;
};
