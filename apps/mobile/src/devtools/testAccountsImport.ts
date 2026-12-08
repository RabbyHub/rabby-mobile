/**
 * Non-production only: seed the app with the private keys / mnemonics that the
 * cold-start KPI runs measure against.
 *
 * Driven by the `debug-import-test-accounts` deeplink so a device-automation
 * run can build a realistic account set without driving the import UI:
 *
 *   rabbygo://go.rabby.io/mobile/debug-import-test-accounts?path=<file>
 *
 * The file is read from the device (the runner pushes it), and every line is
 * one entry:
 *
 *   0xabc...def  some note        -> private key (the note is ignored)
 *   word word ... word             -> mnemonic (12/15/18/21/24 words)
 *   # comment / blank line         -> ignored
 *
 * The same data mutations as the import screens are used, in the same order,
 * so the persisted accounts, keyrings and the data the app later fetches match
 * a real import.
 */
import RNFS from '@rabby-wallet/react-native-fs';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { Platform } from 'react-native';

import { requestKeyring } from '@/core/apis/keyring';
import { verifyPasswordOrUnlock } from '@/core/apis/lock';
import { REGRESSION_DEFAULT_PASSWORD } from './regressionScenarios/credentials.nonprod';
import {
  expectedTestAccountsPath,
  isAllowedTestAccountsPath,
} from './testAccountsPath';

const PRIVATE_KEY_PATTERN = /^(0x)?[0-9a-fA-F]{64}$/;
const MNEMONIC_WORD_COUNTS = new Set([12, 15, 18, 21, 24]);

export type TestAccountsEntry =
  | { kind: 'privateKey'; value: string; note: string }
  | { kind: 'mnemonic'; value: string; note: string };

export type TestAccountsImportResult = {
  ok: boolean;
  code?: string;
  imported: number;
  privateKeys: number;
  mnemonics: number;
  rejected: number;
  failed: number;
  addresses: string[];
};

/**
 * The runner can only drop the seed file in the app-owned directory:
 * - iOS Simulator: `<app container>/Documents/kpi-test-accounts.txt`
 * - Android:       `/sdcard/Android/data/<pkg>/files/kpi-test-accounts.txt`
 *
 * Never trust the deeplink path itself: an arbitrary app/page can open the
 * scheme, and this command deletes the file after reading it.
 */
export function resolveTestAccountsPath(candidate?: string): string | null {
  const baseDir =
    Platform.OS === 'ios'
      ? RNFS.DocumentDirectoryPath
      : RNFS.ExternalDirectoryPath;
  if (!baseDir) {
    return null;
  }
  if (!candidate) {
    return expectedTestAccountsPath(baseDir);
  }
  if (!isAllowedTestAccountsPath(candidate, baseDir)) {
    return null;
  }
  return expectedTestAccountsPath(baseDir);
}

export function parseTestAccountsFile(raw: string): {
  entries: TestAccountsEntry[];
  rejected: number;
} {
  const entries: TestAccountsEntry[] = [];
  let rejected = 0;

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const tokens = trimmed.split(/\s+/);
    const head = tokens[0];

    if (PRIVATE_KEY_PATTERN.test(head)) {
      entries.push({
        kind: 'privateKey',
        value: head.replace(/^0x/i, ''),
        note: tokens.slice(1).join(' '),
      });
      continue;
    }

    if (MNEMONIC_WORD_COUNTS.has(tokens.length)) {
      entries.push({
        kind: 'mnemonic',
        value: tokens.join(' '),
        note: '',
      });
      continue;
    }

    rejected += 1;
  }

  return { entries, rejected };
}

export async function runTestAccountsImport(options: {
  path: string;
}): Promise<TestAccountsImportResult> {
  const startedAt = Date.now();
  const marker = '[debug-import-test-accounts]';
  const emptyResult = {
    ok: false,
    imported: 0,
    privateKeys: 0,
    mnemonics: 0,
    rejected: 0,
    failed: 0,
    addresses: [] as string[],
  };

  const path = resolveTestAccountsPath(options.path);
  if (!path) {
    console.error(`${marker} rejected_path`);
    return { ...emptyResult, code: 'rejected-path' };
  }

  // Authenticate before touching the file: a link must not be able to read or
  // delete anything while the wallet is still locked.
  try {
    await verifyPasswordOrUnlock(REGRESSION_DEFAULT_PASSWORD);
  } catch (error) {
    console.error(
      `${marker} unlock_failed error=${(error as Error)?.message || error}`,
    );
    return { ...emptyResult, code: 'unlock-failed' };
  }

  let raw: string;
  try {
    raw = await RNFS.readFile(path, 'utf8');
  } catch (error) {
    console.error(
      `${marker} read_failed error=${(error as Error)?.message || error}`,
    );
    return { ...emptyResult, code: 'read-failed' };
  }

  // The file carries secrets; drop it as soon as it is in memory.
  try {
    await RNFS.unlink(path);
  } catch {
    // best effort
  }

  const { entries, rejected } = parseTestAccountsFile(raw);
  raw = '';

  const privateKeyEntries = entries.filter(
    entry => entry.kind === 'privateKey',
  );
  const mnemonicEntries = entries.filter(entry => entry.kind === 'mnemonic');

  let imported = 0;
  let failed = 0;
  const addresses: string[] = [];

  const { importPrivateKey } = await import('@/core/apis/privateKey');
  const { generateKeyringWithMnemonic, activeAndPersistAccountsByMnemonics } =
    await import('@/core/apis/mnemonic');

  for (const entry of privateKeyEntries) {
    try {
      const accounts = await importPrivateKey(entry.value);
      addresses.push(...accounts.map(account => account.address));
      imported += 1;
    } catch (error) {
      const reason = (error as Error)?.message || String(error);
      // A duplicate is not a failure for seeding: the account is already there.
      // The keyring reports duplicates as `DuplicateAccountError` with the
      // existing address as the message.
      if (
        /duplicate/i.test(reason) ||
        (error as { name?: string })?.name === 'DuplicateAccountError'
      ) {
        // A duplicate import throws without returning accounts; derive the
        // address so callers can still select the imported account.
        try {
          if (/^0x[0-9a-fA-F]{40}$/.test(reason)) {
            addresses.push(reason);
          } else {
            const { privateKeyToAccount } = await import('viem/accounts');
            addresses.push(
              privateKeyToAccount(`0x${entry.value}` as `0x${string}`).address,
            );
          }
        } catch {
          // Address derivation is a convenience for duplicate imports.
        }
        imported += 1;
      } else {
        failed += 1;
        console.warn(`${marker} private_key_failed note=${entry.note}`);
      }
    }
  }

  for (const entry of mnemonicEntries) {
    try {
      const { keyringId } = await generateKeyringWithMnemonic(
        entry.value,
        '',
        true,
      );
      const firstAddress = await requestKeyring(
        KEYRING_TYPE.HdKeyring,
        'getAddresses',
        keyringId ?? null,
        0,
        1,
      );
      // `HdKeyring.getAccounts` returns plain address strings. A fresh
      // mnemonic has no active accounts until it is persisted, and an existing
      // (duplicate) keyring already reports its active addresses here.
      let importedAddresses = (await requestKeyring(
        KEYRING_TYPE.HdKeyring,
        'getAccounts',
        keyringId ?? null,
      )) as string[] | undefined;
      if (!importedAddresses || importedAddresses.length < 1) {
        await new Promise(resolve => setTimeout(resolve, 1));
        await activeAndPersistAccountsByMnemonics(
          entry.value,
          '',
          firstAddress as any,
          true,
        );
        // Activation updates the keyring membership; re-read it so the
        // reported addresses are the ones the app will actually use.
        importedAddresses = (await requestKeyring(
          KEYRING_TYPE.HdKeyring,
          'getAccounts',
          keyringId ?? null,
        )) as string[] | undefined;
      }
      addresses.push(
        ...(importedAddresses || []).filter(
          (address): address is string =>
            typeof address === 'string' && !!address,
        ),
      );
      imported += 1;
    } catch (error) {
      failed += 1;
      console.warn(
        `${marker} mnemonic_failed error=${(error as Error)?.message || error}`,
      );
    }
  }

  try {
    const { default: accountStore } = await import('@/store/account');
    await accountStore.fetchAccounts({ force: true });
  } catch (error) {
    console.warn(
      `${marker} fetch_accounts_failed error=${
        (error as Error)?.message || error
      }`,
    );
  }

  // Single machine-readable line the runner waits for.
  console.log(
    `${marker} done imported=${imported} privateKeys=${
      privateKeyEntries.length
    } mnemonics=${
      mnemonicEntries.length
    } rejected=${rejected} failed=${failed} elapsedMs=${
      Date.now() - startedAt
    }`,
  );

  return {
    ok: failed === 0,
    code: failed === 0 ? undefined : 'partial-failure',
    imported,
    privateKeys: privateKeyEntries.length,
    mnemonics: mnemonicEntries.length,
    rejected,
    failed,
    addresses,
  };
}
