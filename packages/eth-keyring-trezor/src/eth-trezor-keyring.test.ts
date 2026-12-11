import { TransactionFactory } from '@ethereumjs/tx';
import { toChecksumAddress } from '@ethereumjs/util';

import TrezorKeyring from './eth-trezor-keyring';
import { getTrezorResponseError } from './trezor-response';

const ADDRESS = toChecksumAddress('0x19e7e376e7c213b7e7e7e46cc70a5dd086daff2a');
const HD_PATH = "m/44'/60'/0'/0/0";

/**
 * Build a mocked Trezor bridge.
 *
 * @returns The mocked bridge.
 */
function createBridge() {
  return {
    model: '',
    isDeviceConnected: false,
    connectDevices: new Set<string>(),
    init: jest.fn(),
    dispose: jest.fn(),
    getPublicKey: jest.fn(),
    ethereumSignTransaction: jest.fn(),
    ethereumSignMessage: jest.fn(),
    ethereumSignTypedData: jest.fn(),
  };
}

/**
 * Build a keyring that already knows the HD path of ADDRESS.
 *
 * @param bridge - The mocked bridge.
 * @returns The keyring.
 */
async function createKeyring(bridge: ReturnType<typeof createBridge>) {
  const keyring = new TrezorKeyring({ bridge });
  // The constructor resets `accountDetails`, so restore them as a vault would.
  await keyring.deserialize({
    accounts: [ADDRESS],
    accountDetails: {
      [ADDRESS]: {
        hdPath: HD_PATH,
        hdPathType: 'BIP44',
        index: 0,
      },
    },
  });
  return keyring;
}

describe('getTrezorResponseError', () => {
  it.each([
    [
      'a Connect 10 error object',
      {
        success: false,
        error: {
          message: 'Unknown error occurred',
          code: 'Failure_UnknownCode',
        },
      },
      'Unknown error occurred (Failure_UnknownCode)',
    ],
    [
      'a Connect 9 payload error',
      {
        success: false,
        payload: { error: 'Cancelled', code: 'Method_Cancel' },
      },
      'Cancelled (Method_Cancel)',
    ],
    [
      'a connect-mobile callback error',
      {
        payload: {
          success: false,
          error: new Error('Missing `id` parameter.'),
        },
      },
      'Missing `id` parameter.',
    ],
    [
      'a plain error string',
      { success: false, error: 'The provided url is missing `response`.' },
      'The provided url is missing `response`.',
    ],
    [
      'a code without text',
      { error: { code: 'Method_Cancel' } },
      'Method_Cancel',
    ],
    [
      'a message that already names its code',
      { error: { message: 'Method_Cancel: closed', code: 'Method_Cancel' } },
      'Method_Cancel: closed',
    ],
    ['a failure without details', { success: false }, 'Unknown error'],
    ['no response', undefined, 'Unknown error'],
    ['a non-object error', { error: 404 }, 'Unknown error'],
  ])('reads %s', (_name, response, expected) => {
    expect(getTrezorResponseError(response)).toBe(expected);
  });
});

describe('TrezorKeyring with Connect 10', () => {
  it('signs typed data without the plugin hashes', async () => {
    const bridge = createBridge();
    bridge.ethereumSignTypedData.mockResolvedValue({
      success: true,
      payload: { address: ADDRESS, signature: '0xsigned' },
    });
    const keyring = await createKeyring(bridge);
    const typedData = {
      types: {
        EIP712Domain: [{ name: 'name', type: 'string' }],
        Mail: [{ name: 'contents', type: 'string' }],
      },
      primaryType: 'Mail',
      domain: { name: 'Rabby' },
      message: { contents: 'hello' },
    };

    expect(
      await keyring.signTypedData(ADDRESS, typedData, { version: 'V4' }),
    ).toBe('0xsigned');

    expect(bridge.ethereumSignTypedData).toHaveBeenCalledWith({
      path: HD_PATH,
      data: typedData,
      metamask_v4_compat: true,
    });
  });

  it('fills the typed data fields Trezor requires', async () => {
    const bridge = createBridge();
    bridge.ethereumSignTypedData.mockResolvedValue({
      success: true,
      payload: { address: ADDRESS, signature: '0xsigned' },
    });
    const keyring = await createKeyring(bridge);

    await keyring.signTypedData(ADDRESS, { primaryType: 'EIP712Domain' });

    expect(bridge.ethereumSignTypedData).toHaveBeenCalledWith({
      path: HD_PATH,
      data: {
        types: { EIP712Domain: [] },
        message: {},
        domain: {},
        primaryType: 'EIP712Domain',
      },
      metamask_v4_compat: true,
    });
  });

  it('shows the Trezor error code when typed data signing fails', async () => {
    const bridge = createBridge();
    bridge.ethereumSignTypedData.mockResolvedValue({
      success: false,
      error: { message: 'Action cancelled', code: 'Failure_ActionCancelled' },
    });
    const keyring = await createKeyring(bridge);

    await expect(
      keyring.signTypedData(ADDRESS, { primaryType: 'EIP712Domain' }),
    ).rejects.toThrow('Action cancelled (Failure_ActionCancelled)');
  });

  it('shows the Trezor error code when transaction signing fails', async () => {
    const bridge = createBridge();
    bridge.ethereumSignTransaction.mockResolvedValue({
      success: false,
      error: {
        message: 'Unknown error occurred',
        code: 'Failure_UnknownCode',
      },
    });
    const keyring = await createKeyring(bridge);
    const tx = TransactionFactory.fromTxData({
      type: 2,
      chainId: 1,
      nonce: 0,
      maxFeePerGas: 1,
      maxPriorityFeePerGas: 1,
      gasLimit: 21000,
      to: ADDRESS,
      value: 1,
    });

    await expect(keyring.signTransaction(ADDRESS, tx)).rejects.toThrow(
      'Unknown error occurred (Failure_UnknownCode)',
    );
    expect(bridge.ethereumSignTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        path: HD_PATH,
        transaction: expect.objectContaining({
          chainId: 1,
          to: ADDRESS.toLowerCase(),
        }),
      }),
    );
  });

  it('shows the Trezor error code when message signing fails', async () => {
    const bridge = createBridge();
    bridge.ethereumSignMessage.mockResolvedValue({
      success: false,
      payload: { error: 'Cancelled', code: 'Method_Cancel' },
    });
    const keyring = await createKeyring(bridge);

    await expect(
      keyring.signPersonalMessage(ADDRESS, '0x68656c6c6f'),
    ).rejects.toThrow('Cancelled (Method_Cancel)');
  });

  it('shows the Trezor error code when unlocking fails', async () => {
    const bridge = createBridge();
    bridge.getPublicKey.mockResolvedValue({
      success: false,
      error: { message: 'Device disconnected', code: 'Device_Disconnected' },
    });
    const keyring = await createKeyring(bridge);

    await expect(keyring.unlock()).rejects.toThrow(
      'Device disconnected (Device_Disconnected)',
    );
    expect(bridge.getPublicKey).toHaveBeenCalledWith({
      bundle: [{ path: "m/44'/60'/0'/0", coin: 'ETH' }],
    });
  });
});
