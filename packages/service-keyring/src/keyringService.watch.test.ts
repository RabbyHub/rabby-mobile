import * as sinon from 'sinon';
import { KeyringService } from '../src/keyringService';
import mockEncryptor from '../test/mock-encryptor';
import { KEYRING_TYPE, KeyringTypeName } from '@rabby-wallet/keyring-utils';
import { keyringSdks } from '../src/types';

const password = 'password123';
const walletOneSeedWords =
  'puzzle seed penalty soldier say clay field arctic metal hen cage runway';

describe('KeyringService setup', () => {
  let keyringService: KeyringService;

  beforeAll(() => {
    keyringService = new KeyringService({ encryptor: mockEncryptor as any });
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('boot', () => {
    it('should load store', async () => {
      keyringService.loadStore({});
      expect(keyringService.store).not.toBeUndefined();
    });

    it('should booted', async () => {
      keyringService.boot('password');
      expect(keyringService.store.getState().booted).toBeUndefined();
    });
  });

  describe('setLocked', () => {
    it('setLocked correctly sets lock state', async () => {
      await keyringService.setLocked();
      await expect(keyringService.persistAllKeyrings()).rejects.toThrow(
        'KeyringService - password is not a string',
      );
      expect(keyringService.memStore.getState().isUnlocked).toBe(false);
      expect(keyringService.keyrings).toHaveLength(0);
    });

    it('emits "lock" event', async () => {
      const spy = sinon.spy();
      keyringService.on('lock', spy);
      await keyringService.setLocked();
      expect(spy.calledOnce).toBe(true);
    });
  });
});

describe('keyringService support eth-keyring-watch', () => {
  let keyringService: KeyringService;

  const TEST_ADDR = '0x39b97205b9826f21fd39b535cf972c809e160e5f';
  const TEST_ADDR_2 = '0x2222222222222222222222222222222222222222';
  const TEST_HD_ADDR = '0x1111111111111111111111111111111111111111';

  class TestHdKeyring {
    static type = KEYRING_TYPE.HdKeyring;

    type = KEYRING_TYPE.HdKeyring;

    byImport = true;

    publicKey = 'base-public-key';

    hasBackup = true;

    needPassphrase = true;

    private accounts = [TEST_HD_ADDR];

    async serialize() {
      return {
        mnemonic: walletOneSeedWords,
        accounts: this.accounts,
      };
    }

    async deserialize(data: { accounts?: string[] }) {
      this.accounts = data.accounts || [];
    }

    async getAccounts() {
      return this.accounts;
    }

    async getAccountsWithBrand() {
      return this.accounts.map(address => ({
        address,
        brandName: 'Rabby Wallet',
      }));
    }

    async getInfoByAddress() {
      return {
        basePublicKey: 'base-public-key',
        hdPathType: 'LedgerLive',
        index: 0,
      };
    }
  }

  beforeEach(async () => {
    keyringService = new KeyringService({ encryptor: mockEncryptor as any });
    keyringService.loadStore({});
    await keyringService.boot(password);
    await keyringService.clearKeyrings();
  });

  afterEach(() => {
    sinon.restore();
  });

  async function addWatchAddress(address = TEST_ADDR) {
    const keyring = await keyringService.addNewKeyring(
      KEYRING_TYPE.WatchAddressKeyring as KeyringTypeName,
    );

    keyring.setAccountToAdd(address);
    await keyringService.addNewAccount(keyring);
  }

  function setSensitiveHdKeyringInRuntime() {
    keyringService.keyrings = [
      {
        type: KEYRING_TYPE.HdKeyring,
        byImport: true,
        publicKey: 'base-public-key',
        hasBackup: true,
        needPassphrase: true,
        serialize: async () => ({
          mnemonic: walletOneSeedWords,
          accounts: [TEST_HD_ADDR],
        }),
        getAccounts: async () => [TEST_HD_ADDR],
        getAccountsWithBrand: async () => [
          {
            address: TEST_HD_ADDR,
            brandName: 'Rabby Wallet',
          },
        ],
        getInfoByAddress: async () => ({
          basePublicKey: 'base-public-key',
          hdPathType: 'LedgerLive',
          index: 0,
        }),
      } as any,
    ];
  }

  describe('keyring', () => {
    it('#addNewKeyring', async () => {
      const spy = sinon.spy();
      const spyCallback = sinon.spy();

      keyringService.on('newAccount', spy);
      expect(spy.calledOnce).toBe(false);
      expect(spyCallback.calledOnce).toBe(false);

      let keyring = await keyringService.addNewKeyring(
        'Watch Address' as KeyringTypeName,
      );

      keyring.setAccountToAdd(TEST_ADDR);

      keyringService.addListener('newAccount', spyCallback);

      await keyringService.addNewAccount(keyring);
      expect(spy.calledOnce).toBe(true);
      expect(spyCallback.calledOnce).toBe(true);
    });

    it('adds multiple Watch addresses with one persistence and alias update', async () => {
      const onSetAddressAliases = sinon.spy(
        async (_keyring: unknown, _accounts: unknown[]) => undefined,
      );
      keyringService = new KeyringService({
        encryptor: mockEncryptor as any,
        onSetAddressAliases,
      });
      keyringService.loadStore({});
      await keyringService.boot(password);
      await keyringService.clearKeyrings();
      const keyring = await keyringService.addNewKeyring(
        KEYRING_TYPE.WatchAddressKeyring as KeyringTypeName,
      );
      const persistSpy = sinon.spy(keyringService, 'persistAllKeyrings');
      const newAccountSpy = sinon.spy();
      keyringService.on('newAccount', newAccountSpy);

      await expect(
        keyringService.addNewWatchAccounts(keyring, [
          TEST_ADDR,
          TEST_ADDR_2,
          TEST_ADDR,
        ]),
      ).resolves.toEqual([TEST_ADDR, TEST_ADDR_2]);

      await expect(keyring.getAccounts()).resolves.toEqual([
        TEST_ADDR,
        TEST_ADDR_2,
      ]);
      expect(persistSpy.calledOnce).toBe(true);
      expect(onSetAddressAliases.calledOnce).toBe(true);
      expect(onSetAddressAliases.firstCall.args[1]).toEqual([
        expect.objectContaining({ address: TEST_ADDR }),
        expect.objectContaining({ address: TEST_ADDR_2 }),
      ]);
      expect(newAccountSpy.callCount).toBe(2);
    });

    it('restores unencrypted watch keyrings while locked', async () => {
      await addWatchAddress();
      await keyringService.setLocked();

      expect(keyringService.isUnlocked()).toBe(false);
      expect(keyringService.keyrings).toHaveLength(1);
      await expect(
        keyringService.getKeyringForAccount(
          TEST_ADDR,
          KEYRING_TYPE.WatchAddressKeyring,
        ),
      ).resolves.toBeTruthy();
    });

    it('does not duplicate unencrypted keyrings on repeated restore', async () => {
      await addWatchAddress();
      await keyringService.setLocked();
      await keyringService.restoreUnencryptedKeyrings();
      await keyringService.restoreUnencryptedKeyrings();

      const accounts = await keyringService.getAllVisibleAccountsArray();
      expect(keyringService.keyrings).toHaveLength(1);
      expect(accounts).toHaveLength(1);
      expect(accounts[0].address).toBe(TEST_ADDR);
    });

    it('keeps a versioned public account snapshot for locked sensitive keyrings', async () => {
      setSensitiveHdKeyringInRuntime();
      await keyringService.persistAllKeyrings();
      await keyringService.setLocked();

      const snapshot = keyringService.store.getState().publicAccountSnapshot;
      const accounts = await keyringService.getAllVisibleAccountsArray();

      expect(snapshot?.version).toBe(4);
      expect(accounts).toHaveLength(1);
      expect(accounts[0]).toEqual(
        expect.objectContaining({
          address: TEST_HD_ADDR,
          brandName: 'Rabby Wallet',
          hasBackup: true,
          needPassphrase: true,
          hdPathBasePublicKey: 'base-public-key',
          hdPathType: 'LedgerLive',
          hdPathIndex: 0,
        }),
      );
    });

    it('preserves an authoritative empty snapshot after removing the last account', async () => {
      await addWatchAddress();
      await keyringService.removeAccount(
        TEST_ADDR,
        KEYRING_TYPE.WatchAddressKeyring as KeyringTypeName,
      );
      const persistedState = keyringService.store.getState();
      const restoredService = new KeyringService({
        encryptor: mockEncryptor as any,
      });

      restoredService.loadStore(persistedState);

      expect(persistedState.publicAccountSnapshot?.accounts).toEqual([]);
      expect(restoredService.hasPersistedPublicAccountSnapshot()).toBe(true);
      expect(restoredService.hasPublicAccountSnapshot()).toBe(false);
      await expect(restoredService.getCountOfAccountsInKeyring()).resolves.toBe(
        0,
      );
    });

    it('keeps the previous snapshot when locking during serialization', async () => {
      setSensitiveHdKeyringInRuntime();
      await keyringService.persistAllKeyrings();
      const before = keyringService.store.getState();
      const saving = keyringService.persistAllKeyrings();
      const lock = keyringService.setLocked();
      await expect(saving).rejects.toThrow('Wallet changed');
      await lock;
      expect(keyringService.store.getState()).toBe(before);
      const restarted = new KeyringService();
      restarted.loadStore(keyringService.store.getState());
      expect(restarted.hasVault()).toBe(true);
      expect(await restarted.getCountOfAccountsInKeyring()).toBe(1);
    });

    /** Gate an async step without timing assumptions. */
    function deferred() {
      let resolve!: () => void;
      const promise = new Promise<void>(release => {
        resolve = release;
      });
      return { promise, resolve };
    }

    it('keeps newer locked watch accounts across a stale encrypted save and re-unlock', async () => {
      const encrypting = deferred();
      const resume = deferred();
      let pause = false;
      keyringService = new KeyringService({
        encryptor: {
          ...mockEncryptor,
          async encrypt(input: string, value: unknown) {
            if (pause) {
              encrypting.resolve();
              await resume.promise;
            }
            return mockEncryptor.encrypt(input, value);
          },
        } as any,
        keyringClasses: [
          TestHdKeyring as any,
          ...Object.values(keyringSdks),
        ] as any,
      });
      keyringService.loadStore({});
      await keyringService.boot(password);
      keyringService.keyrings = [new TestHdKeyring() as any];
      await keyringService.persistAllKeyrings();
      pause = true;
      const stale = keyringService.persistAllKeyrings();
      await encrypting.promise;
      await keyringService.setLocked();
      await addWatchAddress();
      await keyringService.submitPassword(password);
      const current = keyringService.store.getState();
      resume.resolve();
      await expect(stale).rejects.toThrow('Wallet changed');
      expect(keyringService.store.getState()).toBe(current);
      await keyringService.setLocked();
      expect((await keyringService.getAccounts()).sort()).toStrictEqual(
        [TEST_HD_ADDR, TEST_ADDR].sort(),
      );
    });

    /** Pause one vault decrypt while allowing competing requests to finish. */
    async function pauseFirstVaultRead() {
      const started = deferred();
      const resume = deferred();
      let paused = false;
      const service = new KeyringService({
        encryptor: {
          ...mockEncryptor,
          async decryptWithDetail(input: string, encrypted: string) {
            if (input !== password) {
              throw new Error('incorrect password');
            }
            if (!paused && encrypted === service.store.getState().vault) {
              paused = true;
              started.resolve();
              await resume.promise;
            }
            return mockEncryptor.decryptWithDetail(input, encrypted);
          },
        } as any,
        keyringClasses: [TestHdKeyring as any],
      });
      service.loadStore({});
      await service.boot(password);
      service.keyrings = [new TestHdKeyring() as any];
      await service.persistAllKeyrings();
      await service.setLocked();
      return { service, decrypting: started.promise, resume: resume.resolve };
    }

    it('does not rotate credentials underneath a pending unlock', async () => {
      const { service, decrypting, resume } = await pauseFirstVaultRead();
      const before = service.store.getState();
      const unlocking = service.submitPassword(password);
      await decrypting;
      await expect(
        service.updatePassword(password, 'new-password'),
      ).rejects.toThrow('Wallet changed');
      resume();
      await unlocking;
      expect(service.isUnlocked()).toBe(true);
      expect(service.keyrings).toHaveLength(1);
      expect(service.store.getState()).toBe(before);
    });

    it.each(['failed unlock', 'successful unlock', 'lock'])(
      'isolates a locked password change interrupted by a %s',
      async interruption => {
        const { service, decrypting, resume } = await pauseFirstVaultRead();
        const before = service.store.getState();
        const change = service.updatePassword(password, 'new-password');
        await decrypting;
        const interrupt = {
          'failed unlock': () =>
            expect(service.submitPassword('wrong')).rejects.toThrow(
              'incorrect password',
            ),
          'successful unlock': () => service.submitPassword(password),
          lock: () => service.setLocked(),
        };
        await interrupt[interruption as keyof typeof interrupt]();
        const current = service.keyrings[0];
        resume();
        await expect(change).rejects.toThrow('Wallet changed');
        const unlocked = interruption === 'successful unlock';
        expect(service.store.getState()).toBe(before);
        expect(service.isUnlocked()).toBe(unlocked);
        expect(service.isKeyringRuntimeReady()).toBe(unlocked);
        expect(service.keyrings).toHaveLength(unlocked ? 1 : 0);
        expect(service.keyrings[0]).toBe(current);
      },
    );

    it.each(['locked', 'deferred', 'unlocked'])(
      'preserves HD and newer watch accounts during password rotation (%s)',
      async mode => {
        keyringService.keyringClasses.push(TestHdKeyring as any);
        keyringService.keyrings = [new TestHdKeyring() as any];
        await keyringService.persistAllKeyrings();
        await keyringService.setLocked();
        await addWatchAddress();
        const unlocked = mode !== 'locked';
        if (unlocked) {
          await keyringService.submitPassword(password, {
            deferKeyringRuntimeRestore: mode === 'deferred',
          });
        }
        const before = keyringService.store.getState();
        const display = keyringService.displayForKeyring.bind(keyringService);
        const read = sinon
          .stub(keyringService, 'displayForKeyring')
          .callsFake(keyring => {
            if (keyringService.store.getState() !== before) {
              return Promise.reject(new Error('display after password commit'));
            }
            return display(keyring);
          });
        await keyringService.updatePassword(password, 'new-password');
        read.restore();
        expect(read.callCount).toBe(2);
        const { publicAccountSnapshot } = keyringService.store.getState();
        expect(publicAccountSnapshot?.accounts).toHaveLength(2);
        for (const account of publicAccountSnapshot!.accounts) {
          expect(account).not.toHaveProperty('keyring');
        }
        const displayed = keyringService.memStore.getState().keyrings;
        expect(displayed.map(item => item.type)).toStrictEqual(
          keyringService.keyrings.map(keyring => keyring.type),
        );
        expect(keyringService.isUnlocked()).toBe(unlocked);
        expect(keyringService.isKeyringRuntimeReady()).toBe(unlocked);
        expect(keyringService.keyrings).toHaveLength(unlocked ? 2 : 1);
        expect(
          keyringService.getKeyringsByType(KEYRING_TYPE.HdKeyring),
        ).toHaveLength(unlocked ? 1 : 0);
        await keyringService.setLocked();
        await keyringService.submitPassword('new-password');
        expect((await keyringService.getAccounts()).sort()).toStrictEqual(
          [TEST_HD_ADDR, TEST_ADDR].sort(),
        );
      },
    );

    it('preserves locked sensitive vault data when updating password', async () => {
      const service = new KeyringService({
        encryptor: mockEncryptor as any,
        keyringClasses: [TestHdKeyring as any],
      });
      service.loadStore({});
      await service.boot(password);
      service.keyrings = [new TestHdKeyring() as any];
      await service.persistAllKeyrings();
      await service.setLocked();

      expect(service.isUnlocked()).toBe(false);
      expect(service.keyrings).toHaveLength(0);

      await service.updatePassword(password, 'new-password');

      expect(service.isUnlocked()).toBe(false);
      expect(service.store.getState().hasEncryptedKeyringData).toBe(true);

      await service.submitPassword('new-password');

      const accounts = await service.getAllVisibleAccountsArray();
      expect(accounts).toEqual([
        expect.objectContaining({
          address: TEST_HD_ADDR,
          brandName: 'Rabby Wallet',
          type: KEYRING_TYPE.HdKeyring,
        }),
      ]);
    });

    it('commits password ciphertext and auth metadata in one store update', async () => {
      const atomicEncryptor = {
        encrypt: async (currentPassword: string, value: unknown) =>
          JSON.stringify({ password: currentPassword, value }),
        decryptWithDetail: async (currentPassword: string, payload: string) => {
          const parsed = JSON.parse(payload);
          if (parsed.password !== currentPassword) {
            throw new Error('incorrect password');
          }
          return { vault: parsed.value };
        },
      };
      const service = new KeyringService({
        encryptor: atomicEncryptor as any,
      });
      service.loadStore({});
      await service.boot(password);
      await service.clearKeyrings();

      const updates: Array<ReturnType<typeof service.store.getState>> = [];
      service.store.subscribe(state => updates.push(state));

      await service.updatePassword(password, 'new-password', {
        passwordState: {
          version: 1,
          origin: 'user',
          pendingAuthTransition: 'disable-biometrics',
        },
      });

      expect(updates).toHaveLength(1);
      expect(JSON.parse(updates[0].booted || '').password).toBe('new-password');
      expect(JSON.parse(updates[0].vault || '').password).toBe('new-password');
      expect(updates[0].passwordState).toEqual({
        version: 1,
        origin: 'user',
        pendingAuthTransition: 'disable-biometrics',
      });

      expect(service.completeAuthTransition('disable-biometrics')).toBe(true);
      expect(service.completeAuthTransition('disable-biometrics')).toBe(false);
    });

    it('waits for deferred runtime restore when typed unencrypted keyring is not loaded', async () => {
      const service = new KeyringService({
        encryptor: mockEncryptor as any,
        keyringClasses: [
          TestHdKeyring as any,
          ...Object.values(keyringSdks),
        ] as any,
      });
      service.loadStore({});
      await service.boot(password);
      service.keyrings = [new TestHdKeyring() as any];

      const watchKeyring = await service.addNewKeyring(
        KEYRING_TYPE.WatchAddressKeyring as KeyringTypeName,
      );
      watchKeyring.setAccountToAdd(TEST_ADDR);
      await service.addNewAccount(watchKeyring);
      await service.setLocked();

      expect(service.isUnlocked()).toBe(false);
      expect(service.keyrings.map(keyring => keyring.type)).toEqual([
        KEYRING_TYPE.WatchAddressKeyring,
      ]);

      await service.submitPassword(password, {
        deferKeyringRuntimeRestore: true,
        deferMemStoreKeyringsUpdate: true,
      });

      expect(service.isUnlocked()).toBe(true);
      expect(service.isKeyringRuntimeReady()).toBe(false);
      expect(service.keyrings).toHaveLength(0);

      const keyring = await service.getKeyringForAccount(
        TEST_ADDR,
        KEYRING_TYPE.WatchAddressKeyring,
      );

      expect(keyring.type).toBe(KEYRING_TYPE.WatchAddressKeyring);
      expect(service.isKeyringRuntimeReady()).toBe(true);
      expect(service.memStore.getState().keyrings).toEqual([
        expect.objectContaining({
          type: KEYRING_TYPE.HdKeyring,
        }),
        expect.objectContaining({
          type: KEYRING_TYPE.WatchAddressKeyring,
          accounts: [
            expect.objectContaining({
              address: TEST_ADDR,
            }),
          ],
        }),
      ]);
    });

    it('ignores legacy public account snapshot versions', async () => {
      setSensitiveHdKeyringInRuntime();
      await keyringService.persistAllKeyrings();

      const snapshot = keyringService.store.getState().publicAccountSnapshot;
      keyringService.store.updateState({
        publicAccountSnapshot: {
          ...snapshot,
          version: 3,
          accounts: snapshot?.accounts.map(account => ({
            ...account,
            hdPathIndex: undefined,
          })),
        },
      } as any);
      await keyringService.setLocked();

      await expect(
        keyringService.getAllVisibleAccountsArray(),
      ).resolves.toEqual([]);
      expect(keyringService.hasPublicAccountSnapshot()).toBe(false);
    });

    it('preserves sensitive public snapshot when locked unencrypted keyrings change', async () => {
      setSensitiveHdKeyringInRuntime();
      await keyringService.persistAllKeyrings();
      await keyringService.setLocked();

      await addWatchAddress();

      const accounts = await keyringService.getAllVisibleAccountsArray();
      const snapshot = keyringService.store.getState().publicAccountSnapshot;

      expect(snapshot?.accounts.map(item => item.address).sort()).toEqual(
        [TEST_HD_ADDR, TEST_ADDR].sort(),
      );
      expect(accounts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            address: TEST_HD_ADDR,
            brandName: 'Rabby Wallet',
          }),
          expect.objectContaining({
            address: TEST_ADDR,
          }),
        ]),
      );
    });

    it('rejects locked sensitive addKeyring before mutating runtime', async () => {
      await keyringService.setLocked();

      const getAccounts = sinon.spy(async () => [TEST_HD_ADDR]);
      const hdKeyring = {
        type: KEYRING_TYPE.HdKeyring,
        getAccounts,
      };

      await expect(keyringService.addKeyring(hdKeyring as any)).rejects.toThrow(
        'background.error.unlock',
      );
      expect(getAccounts.called).toBe(false);
      expect(keyringService.keyrings).toHaveLength(0);
    });

    it('rejects locked sensitive addNewAccount before mutating keyring', async () => {
      await keyringService.setLocked();

      const addAccounts = sinon.spy(async () => [TEST_HD_ADDR]);
      const hdKeyring = {
        type: KEYRING_TYPE.HdKeyring,
        addAccounts,
      };

      await expect(
        keyringService.addNewAccount(hdKeyring as any),
      ).rejects.toThrow('background.error.unlock');
      expect(addAccounts.called).toBe(false);
      expect(keyringService.keyrings).toHaveLength(0);
    });

    it('rejects locked extension sync before touching vault data', async () => {
      await keyringService.setLocked();

      await expect(keyringService.syncExtensionData([])).rejects.toThrow(
        'background.error.unlock',
      );
    });

    it('emits one newAccount signal after extension sync adds addresses', async () => {
      await keyringService.persistAllKeyrings();

      const sourceKeyringService = new KeyringService({
        encryptor: mockEncryptor as any,
      });
      sourceKeyringService.loadStore({});
      await sourceKeyringService.boot(password);
      await sourceKeyringService.clearKeyrings();
      const sourceKeyring = await sourceKeyringService.addNewKeyring(
        KEYRING_TYPE.WatchAddressKeyring as KeyringTypeName,
      );
      sourceKeyring.setAccountToAdd(TEST_ADDR);
      await sourceKeyringService.addNewAccount(sourceKeyring);
      await sourceKeyringService.persistAllKeyrings();

      const spy = sinon.spy();
      keyringService.on('newAccount', spy);

      const addedAccounts = await keyringService.syncExtensionData(
        sourceKeyringService.store.getState().vault as any,
      );

      expect(addedAccounts).toEqual([
        expect.objectContaining({
          address: TEST_ADDR,
          brandName: KEYRING_TYPE.WatchAddressKeyring,
          type: KEYRING_TYPE.WatchAddressKeyring,
        }),
      ]);
      expect(spy.calledOnceWithExactly(addedAccounts[0])).toBe(true);
    });

    it('dedupes repeated addresses from extension vault', async () => {
      await keyringService.persistAllKeyrings();

      const upperAddr = `0x${TEST_ADDR.slice(2).toUpperCase()}`;
      const addedAccounts = await keyringService.syncExtensionData([
        {
          type: KEYRING_TYPE.WatchAddressKeyring,
          data: { accounts: [TEST_ADDR, upperAddr, TEST_ADDR, TEST_ADDR_2] },
        },
        {
          type: KEYRING_TYPE.WatchAddressKeyring,
          data: { accounts: [TEST_ADDR] },
        },
      ] as any);

      expect(addedAccounts.map(a => a.address)).toStrictEqual([
        TEST_ADDR,
        TEST_ADDR_2,
      ]);
      expect(await keyringService.getAllVisibleAccountsArray()).toHaveLength(2);
    });

    it('keeps object accounts when syncing extension vault', async () => {
      class TestWalletConnectKeyring {
        static type = KEYRING_TYPE.WalletConnectKeyring;

        type = KEYRING_TYPE.WalletConnectKeyring;

        accounts: { address: string; brandName: string }[] = [];

        async serialize() {
          return { accounts: this.accounts };
        }

        async deserialize(data: { accounts?: any[] }) {
          this.accounts = data.accounts || [];
        }

        async getAccounts() {
          return this.accounts.map(a => a.address);
        }

        async getAccountsWithBrand() {
          return this.accounts;
        }
      }

      keyringService = new KeyringService({
        encryptor: mockEncryptor as any,
        keyringClasses: [TestWalletConnectKeyring as any],
      });
      keyringService.loadStore({});
      await keyringService.boot(password);
      await keyringService.clearKeyrings();
      await keyringService.persistAllKeyrings();

      const addedAccounts = await keyringService.syncExtensionData([
        {
          type: KEYRING_TYPE.WalletConnectKeyring,
          data: {
            accounts: [
              { address: TEST_ADDR, brandName: 'MetaMask' },
              { address: TEST_ADDR_2, brandName: 'MetaMask' },
            ],
          },
        },
      ] as any);

      expect(addedAccounts.map(a => a.address)).toStrictEqual([
        TEST_ADDR,
        TEST_ADDR_2,
      ]);
    });

    it('rejects locked private key export', async () => {
      await keyringService.setLocked();

      await expect(keyringService.exportAccount(TEST_HD_ADDR)).rejects.toThrow(
        'background.error.unlock',
      );
    });
  });
});
