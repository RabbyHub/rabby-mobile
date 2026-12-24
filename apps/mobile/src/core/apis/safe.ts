import { ethers } from 'ethers';
// import { preferenceService } from '../service';
import type { Chain } from '@/constant/chains';
import { findChain } from '@/utils/chain';
import type { SafeMessage } from '@rabby-wallet/gnosis-sdk';
import Safe from '@rabby-wallet/gnosis-sdk';
import { t } from 'i18next';
import { isAddress } from 'web3-utils';
import { builtinEthereumProvider, EthereumProvider } from './ethereumProvider';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { getKeyring } from './keyring';
import type { GnosisKeyring } from '@rabby-wallet/eth-keyring-gnosis';
import {
  TransactionBuiltEvent,
  TransactionConfirmedEvent,
} from '@rabby-wallet/eth-keyring-gnosis';
import { EVENTS, eventBus } from '@/utils/events';
import type { Account } from '@/types/account';
import { without } from 'lodash';
import { toChecksumAddress } from '@ethereumjs/util';
import { hashSafeMessage } from '@safe-global/protocol-kit/dist/src/utils/eip-712';
import PQueue from 'p-queue';
import type { SafeTransactionItem } from '@rabby-wallet/gnosis-sdk/dist/api';
import { GNOSIS_SUPPORT_CHAINS } from '@rabby-wallet/gnosis-sdk/dist/api';
import {
  ensureKeyringRuntimeReadyForApi,
  getKeyringByTypeSnapshot,
  keyringServiceApi,
} from '@/core/serviceApi/keyring';
import {
  getFallbackAccountSnapshot,
  preferenceServiceApi,
} from '@/core/serviceApi/preference';
import { createSafeNetworkSync } from '@/core/utils/safeNetworkSync';
import { publishGnosisNetworks } from '@/core/utils/safeNetworkEvents';

const gnosisPQueue = new PQueue({
  interval: 1000,
  intervalCap: 5,
  carryoverConcurrencyCount: false,
  concurrency: 2,
});

export const createSafeService = async ({
  address,
  networkId,
}: {
  address: string;
  networkId: string;
}) => {
  const account = getFallbackAccountSnapshot();
  const currentProvider = new EthereumProvider();
  if (account) {
    currentProvider.currentAccount = account.address;
    currentProvider.currentAccountType = account.type;
    currentProvider.currentAccountBrand = account.brandName;
  }
  currentProvider.chainId = networkId;

  const provider = new ethers.providers.Web3Provider(currentProvider) as any;

  const version = await Safe.getSafeVersion({
    address,
    provider,
  });

  const safe = new Safe(address, version, provider, networkId);
  return safe;
};

class ApisSafe {
  private readonly networkSync = createSafeNetworkSync<GnosisKeyring>({
    getKeyring: async () => {
      await ensureKeyringRuntimeReadyForApi('api.sync_safe_networks');
      return getKeyringByTypeSnapshot(KEYRING_TYPE.GnosisKeyring) as
        | GnosisKeyring
        | undefined;
    },
    getSupportedNetworks: () =>
      GNOSIS_SUPPORT_CHAINS.flatMap(chainEnum => {
        const chain = findChain({ enum: chainEnum });
        return chain ? [chain.network] : [];
      }),
    isSafe: async (address, networkId) => {
      const safe = await createSafeService({ address, networkId });
      return (await safe.getOwners()).length > 0;
    },
    persist: keyring => keyringServiceApi.persistKeyringsForKeyring(keyring),
    publish: publishGnosisNetworks,
  });

  fetchGnosisChainList = (address: string, excludeChains?: string[]) => {
    if (!isAddress(address)) {
      return Promise.reject(new Error(t('background.error.invalidAddress')));
    }
    return Promise.all(
      without(GNOSIS_SUPPORT_CHAINS, ...(excludeChains || [])).map(
        async chainEnum => {
          const chain = findChain({ enum: chainEnum });
          try {
            const safe = await createSafeService({
              address,
              networkId: chain!.network,
            });
            const owners = await safe.getOwners();
            if (owners) {
              return chain;
            }
          } catch (e) {
            // console.error(e);
            return null;
          }
        },
      ),
    ).then(chains => chains.filter((chain): chain is Chain => !!chain));
  };
  importGnosisAddress = async (address: string, networkIds: string[]) => {
    let keyring, isNewKey;
    const keyringType = KEYRING_TYPE.GnosisKeyring;
    try {
      keyring = await getKeyring(keyringType);
    } catch {
      const GnosisKeyring = await keyringServiceApi.getKeyringClassForType(
        keyringType,
      );
      keyring = new GnosisKeyring({});
      isNewKey = true;
    }

    keyring.setAccountToAdd(address);
    keyring.setNetworkIds(address, networkIds);
    await keyringServiceApi.addNewAccount(keyring);
    if (isNewKey) {
      await keyringServiceApi.addKeyring(keyring);
    }
    (keyring as GnosisKeyring).on(TransactionBuiltEvent, data => {
      eventBus.emit(EVENTS.broadcastToUI, {
        method: TransactionBuiltEvent,
        params: data,
      });
      (keyring as GnosisKeyring).on(TransactionConfirmedEvent, data => {
        eventBus.emit(EVENTS.broadcastToUI, {
          method: TransactionConfirmedEvent,
          params: data,
        });
      });
    });
    await preferenceServiceApi.initCurrentAccount();
  };
  syncAllGnosisNetworks = () => this.networkSync.syncAll();

  syncGnosisNetworks = (address: string) =>
    this.networkSync.syncAddress(address);
  getSafeVersion = async ({
    address,
    networkId,
  }: {
    address: string;
    networkId: string;
  }) => {
    const account = getFallbackAccountSnapshot();
    if (!account) {
      throw new Error(t('background.error.noCurrentAccount'));
    }
    const currentProvider = new EthereumProvider();
    currentProvider.currentAccount = account.address;
    currentProvider.currentAccountType = account.type;
    currentProvider.currentAccountBrand = account.brandName;
    currentProvider.chainId = networkId;

    return Safe.getSafeVersion({
      address,
      provider: new ethers.providers.Web3Provider(currentProvider) as any,
    });
  };

  getBasicSafeInfo = async ({
    address,
    networkId,
  }: {
    address: string;
    networkId: string;
  }) => {
    const safe = await createSafeService({ address, networkId });
    return safe.getBasicSafeInfo();
  };

  getGnosisNetworkIds = async (address: string) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    const networkId = keyring.networkIdsMap[address.toLowerCase()];
    if (networkId === undefined) {
      throw new Error(`Address ${address} is not in keyring"`);
    }
    return networkId;
  };

  getGnosisTransactionHash = async () => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (keyring.currentTransaction) {
      return keyring.getTransactionHash();
    }
    return null;
  };

  getGnosisTransactionSignatures = async () => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (keyring.currentTransaction) {
      const sigs = Array.from(keyring.currentTransaction.signatures.values());
      return sigs.map(sig => ({ data: sig.data, signer: sig.signer }));
    }
    return [];
  };

  setGnosisTransactionHash = async (hash: string) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    keyring.currentTransactionHash = hash;
  };

  buildGnosisTransaction = async (
    safeAddress: string,
    account: Account,
    tx,
    version: string,
    networkId: string,
  ) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (keyring) {
      const currentProvider = new EthereumProvider();
      currentProvider.currentAccount = account.address;
      currentProvider.currentAccountType = account.type;
      currentProvider.currentAccountBrand = account.brandName;
      currentProvider.chainId = networkId;
      await keyring.buildTransaction(
        safeAddress,
        tx,
        new ethers.providers.Web3Provider(currentProvider),
        version,
        networkId,
      );
    } else {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
  };

  validateGnosisTransaction = async (
    {
      account,
      tx,
      version,
      networkId,
    }: {
      account: Account;
      tx;
      version: string;
      networkId: string;
    },
    hash: string,
  ) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (keyring) {
      builtinEthereumProvider.currentAccount = account.address;
      builtinEthereumProvider.currentAccountType = account.type;
      builtinEthereumProvider.currentAccountBrand = account.brandName;
      builtinEthereumProvider.chainId = networkId;
      return keyring.validateTransaction(
        {
          address: account.address,
          transaction: tx,
          provider: new ethers.providers.Web3Provider(builtinEthereumProvider),
          version,
          networkId,
        },
        hash,
      );
    } else {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
  };

  postGnosisTransaction = async () => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (!keyring || !keyring.currentTransaction) {
      throw new Error(t('background.error.notFoundTxGnosisKeyring'));
    }
    return keyring.postTransaction();
  };

  getGnosisAllPendingTxs = async (address: string) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (!keyring) {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
    const networks = keyring.networkIdsMap[address.toLowerCase()];
    if (!networks || !networks.length) {
      return null;
    }
    const results = (
      await Promise.all(
        networks.map(async networkId => {
          return gnosisPQueue.add(async () => {
            try {
              const safe = await createSafeService({
                networkId: networkId,
                address,
              });
              const { results } = await safe.getPendingTransactions();
              return {
                networkId,
                txs: results,
              };
            } catch (e) {
              console.error(e);
              return {
                networkId,
                txs: [],
              };
            }
          });
        }),
      )
    ).filter(Boolean);

    const total = results.reduce((t, item) => {
      return t + (item ? item.txs.length : 0);
    }, 0);

    return {
      total,
      results: results as { networkId: string; txs: SafeTransactionItem[] }[],
    };
  };

  getGnosisAllPendingMessages = async (address: string) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (!keyring) {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
    const networks = keyring.networkIdsMap[address.toLowerCase()];
    if (!networks || !networks.length) {
      return null;
    }
    const safeAddress = toChecksumAddress(address);
    const results = (
      await Promise.all(
        networks.map(async networkId => {
          return gnosisPQueue.add(async () => {
            try {
              const safe = await createSafeService({
                networkId: networkId,
                address: safeAddress,
              });
              const threshold = await safe.getThreshold();
              const { results } = await safe.getMessages();
              return {
                networkId,
                messages: results.filter(
                  item => item.confirmations.length < threshold,
                ),
              };
            } catch (e) {
              console.error(e);
              return {
                networkId,
                messages: [],
              };
            }
          });
        }),
      )
    ).filter(Boolean);

    const total = results.reduce((t, item) => {
      return t + (item ? item.messages.length : 0);
    }, 0);

    return {
      total,
      results: results as { networkId: string; messages: SafeMessage[] }[],
    };
  };

  getGnosisPendingTxs = async (address: string, networkId: string) => {
    if (!networkId) {
      return [];
    }
    const safe = await createSafeService({
      networkId: networkId,
      address,
    });
    const { results } = await safe.getPendingTransactions();
    return results;
  };

  getGnosisOwners = async (
    account: Account,
    safeAddress: string,
    version: string,
    networkId: string,
  ) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (!keyring) {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
    const currentProvider = new EthereumProvider();
    currentProvider.currentAccount = account.address;
    currentProvider.currentAccountType = account.type;
    currentProvider.currentAccountBrand = account.brandName;
    currentProvider.chainId = networkId;

    const owners = await keyring.getOwners(
      safeAddress,
      version,
      new ethers.providers.Web3Provider(currentProvider),
      networkId,
    );
    return owners;
  };

  signGnosisTransaction = async (account: Account) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (keyring.currentTransaction && keyring.safeInstance) {
      builtinEthereumProvider.currentAccount = account.address;
      builtinEthereumProvider.currentAccountType = account.type;
      builtinEthereumProvider.currentAccountBrand = account.brandName;
      builtinEthereumProvider.chainId = keyring.safeInstance.network;
      return keyring.confirmTransaction({
        safeAddress: keyring.safeInstance.safeAddress,
        transaction: keyring.currentTransaction,
        networkId: keyring.safeInstance.network,
        provider: new ethers.providers.Web3Provider(builtinEthereumProvider),
      });
    }
  };

  checkGnosisTransactionCanExec = async () => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (keyring.currentTransaction && keyring.safeInstance) {
      const threshold = await keyring.safeInstance.getThreshold();
      return keyring.currentTransaction.signatures.size >= threshold;
    }
    return false;
  };

  execGnosisTransaction = async (account: Account) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (keyring.currentTransaction && keyring.safeInstance) {
      builtinEthereumProvider.currentAccount = account.address;
      builtinEthereumProvider.currentAccountType = account.type;
      builtinEthereumProvider.currentAccountBrand = account.brandName;
      builtinEthereumProvider.chainId = keyring.safeInstance.network;
      await keyring.execTransaction({
        safeAddress: keyring.safeInstance.safeAddress,
        transaction: keyring.currentTransaction,
        networkId: keyring.safeInstance.network,
        provider: new ethers.providers.Web3Provider(builtinEthereumProvider),
      });
    }
  };

  gnosisGenerateTypedData = async () => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (!keyring) {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
    if (!keyring.currentTransaction) {
      throw new Error(t('background.error.notFoundTxGnosisKeyring'));
    }
    return keyring.generateTypedData();
  };

  gnosisAddConfirmation = async (address: string, signature: string) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (!keyring) {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
    if (!keyring.currentTransaction) {
      throw new Error(t('background.error.notFoundTxGnosisKeyring'));
    }
    await keyring.addConfirmation(address, signature);
  };

  gnosisAddPureSignature = async (address: string, signature: string) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (!keyring) {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
    if (!keyring.currentTransaction) {
      throw new Error(t('background.error.notFoundTxGnosisKeyring'));
    }
    await keyring.addPureSignature(address, signature);
  };

  gnosisAddSignature = async (address: string, signature: string) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (!keyring) {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
    if (!keyring.currentTransaction) {
      throw new Error(t('background.error.notFoundTxGnosisKeyring'));
    }
    await keyring.addSignature(address, signature);
  };

  clearGnosisTransaction = async () => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_TYPE.GnosisKeyring);
    if (keyring.currentTransaction || keyring.safeInstance) {
      keyring.currentTransaction = null;
      keyring.safeInstance = null;
    }
  };

  buildGnosisMessage = async ({
    account,
    safeAddress,
    networkId,
    version,
    message,
  }: {
    safeAddress: string;
    account: Account;
    version: string;
    networkId: string;
    message: string | Record<string, any>;
  }) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_CLASS.GNOSIS);
    if (keyring) {
      const currentProvider = new EthereumProvider();
      currentProvider.currentAccount = account.address;
      currentProvider.currentAccountType = account.type;
      currentProvider.currentAccountBrand = account.brandName;
      currentProvider.chainId = networkId;
      return keyring.buildMessage({
        address: safeAddress,
        provider: new ethers.providers.Web3Provider(currentProvider),
        version,
        networkId,
        message: message as any,
      });
    } else {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
  };

  // getGnosisSafeMessageInfo = async () => {
  //   const keyring: GnosisKeyring = await getKeyring(KEYRING_CLASS.GNOSIS);
  //   if (!keyring) {
  //     throw new Error(t('background.error.notFoundGnosisKeyring'));
  //   }
  //   return keyring.getMessageInfo();
  // };

  addGnosisMessage = async ({
    signerAddress,
    signature,
  }: {
    signerAddress: string;
    signature: string;
  }) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_CLASS.GNOSIS);
    if (!keyring) throw new Error(t('background.error.notFoundGnosisKeyring'));
    return keyring.addMessage({
      signerAddress,
      signature,
    });
  };

  addGnosisMessageSignature = async ({
    signerAddress,
    signature,
  }: {
    signerAddress: string;
    signature: string;
  }) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_CLASS.GNOSIS);
    if (!keyring) throw new Error(t('background.error.notFoundGnosisKeyring'));
    return keyring.addMessageSignature({
      signerAddress,
      signature,
    });
  };

  handleGnosisMessage = async ({
    signerAddress,
    signature,
    safeMessage,
    account,
  }: {
    signerAddress: string;
    signature: string;
    safeMessage?: {
      safeMessageHash: string;
      safeAddress: string;
      message: string | Record<string, any>;
      chainId: number;
      version: string;
      confirmations?: Array<{ owner: string; signature: string }>;
    };
    account?: Account;
  }) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_CLASS.GNOSIS);
    if (!keyring) {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }
    // Unlocking the wallet can restore keyring instances and drop the
    // in-memory Safe message built before the approval prompt. Rehydrate it
    // from the request snapshot before deciding create vs append.
    if (!keyring.currentSafeMessage && safeMessage && account) {
      await this.buildGnosisMessage({
        safeAddress: safeMessage.safeAddress,
        account,
        version: safeMessage.version,
        networkId: String(safeMessage.chainId),
        message: safeMessage.message,
      });
      let existingConfirmations = safeMessage.confirmations || [];
      if (!existingConfirmations.length) {
        try {
          const currentSafeMessage = await this.getGnosisMessage({
            chainId: safeMessage.chainId,
            messageHash: safeMessage.safeMessageHash,
          });
          existingConfirmations =
            currentSafeMessage?.confirmations || existingConfirmations;
        } catch (error: any) {
          if ((error?.response?.status ?? error?.status) !== 404) {
            throw error;
          }
        }
      }
      await Promise.all(
        existingConfirmations.map(item =>
          this.addPureGnosisMessageSignature({
            signerAddress: item.owner,
            signature: item.signature,
          }),
        ),
      );
    }
    const sigs = await this.getGnosisMessageSignatures();
    if (sigs.length > 0) {
      await this.addGnosisMessageSignature({
        signature: signature,
        signerAddress: signerAddress,
      });
    } else {
      await this.addGnosisMessage({
        signature: signature,
        signerAddress: signerAddress,
      });
    }
  };

  addPureGnosisMessageSignature = async ({
    signerAddress,
    signature,
  }: {
    signerAddress: string;
    signature: string;
  }) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_CLASS.GNOSIS);
    if (!keyring) throw new Error(t('background.error.notFoundGnosisKeyring'));
    return keyring.addPureMessageSignature({
      signerAddress,
      signature,
    });
  };

  getGnosisMessage = async ({
    chainId,
    messageHash,
  }: {
    chainId: number;
    messageHash: string;
  }) => {
    return Safe.getMessage(messageHash, String(chainId));
  };

  getGnosisMessageHash = async ({
    safeAddress,
    chainId,
    message,
  }: {
    safeAddress: string;
    chainId: number;
    message: string | Record<string, any>;
  }) => {
    const safe = await createSafeService({
      address: safeAddress,
      networkId: String(chainId),
    });
    return safe.getSafeMessageHash(hashSafeMessage(message as any));
  };

  getGnosisMessageSignatures = async () => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_CLASS.GNOSIS);
    if (keyring.currentSafeMessage) {
      const sigs = Array.from(keyring.currentSafeMessage.signatures.values());
      return sigs.map(sig => ({ data: sig.data, signer: sig.signer }));
    }
    return [];
  };

  validateGnosisMessage = async (
    {
      address,
      chainId,
      message,
    }: {
      address: string;
      chainId: number;
      message: string | Record<string, any>;
    },
    hash: string,
  ) => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_CLASS.GNOSIS);
    if (!keyring) {
      throw new Error(t('background.error.notFoundGnosisKeyring'));
    }

    if (
      !keyring.accounts.find(
        account => account.toLowerCase() === address.toLowerCase(),
      )
    ) {
      throw new Error('Can not find this address');
    }
    const checksumAddress = toChecksumAddress(address);

    const safe = await createSafeService({
      address: checksumAddress,
      networkId: String(chainId),
    });
    const currentSafeMessageHash = await safe.getSafeMessageHash(
      hashSafeMessage(message as any),
    );
    return currentSafeMessageHash === hash;
  };

  clearGnosisMessage = async () => {
    const keyring: GnosisKeyring = await getKeyring(KEYRING_CLASS.GNOSIS);
    if (keyring.currentSafeMessage || keyring.safeInstance) {
      keyring.currentSafeMessage = null;
      keyring.safeInstance = null;
    }
  };
}

export const apisSafe = new ApisSafe();
