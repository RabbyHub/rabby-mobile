import type { TrezorBridgeInterface } from '@rabby-wallet/eth-keyring-trezor';
import TrezorConnect from '@trezor/connect-mobile';
import { Linking } from 'react-native';
import { TREZOR_CONNECT_CALLBACK_URL } from './callbackUrl';

export default class TrezorBridge implements TrezorBridgeInterface {
  isDeviceConnected = false;
  model = '';
  connectDevices = new Set<string>();
  init: TrezorBridgeInterface['init'] = async config => {
    if (!this.isDeviceConnected) {
      // Connect 10 opens `https://connect.trezor.io/10/deeplink/1/` by default,
      // which Trezor Suite answers in the Connect 10 shape.
      await TrezorConnect.init({
        manifest: {
          email: 'support@rabby.io',
          appName: 'Rabby Wallet',
          appUrl: 'https://rabby.io/',
        },
        deeplinkOpen: url => {
          console.debug('deeplinkOpen', url);
          Linking.openURL(url);
        },
        deeplinkCallbackUrl: TREZOR_CONNECT_CALLBACK_URL,
        ...config,
      });
      this.isDeviceConnected = true;
    }
  };
  dispose = () => {
    // Connect 10 forgets its settings on dispose, so the next call must init.
    this.isDeviceConnected = false;
    return TrezorConnect.dispose();
  };

  getPublicKey = TrezorConnect.ethereumGetPublicKey;

  ethereumSignTransaction = TrezorConnect.ethereumSignTransaction;

  ethereumSignMessage = TrezorConnect.ethereumSignMessage;

  ethereumSignTypedData = TrezorConnect.ethereumSignTypedData;
}
