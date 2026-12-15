import type { DataSource } from 'typeorm/browser';

import { createMemoryAppDataSource } from '../../test-support/database/createMemoryAppDataSource';
import {
  HistoryItemEntity,
  type HistoryPageCursor,
} from './entities/historyItem';

const OWNER_A = '0x000000000000000000000000000000000000000a';
const OWNER_B = '0x000000000000000000000000000000000000000b';
const OTHER = '0x00000000000000000000000000000000000000ff';

const nowSec = () => Math.floor(Date.now() / 1000);

const makeHistoryItem = (input: {
  owner: string;
  txHash: string;
  time_at: number;
  cate_id?: string;
  status?: number;
  tx_from_address?: string;
  receiveTokenId?: string;
  receives?: HistoryItemEntity['receives'];
  sends?: HistoryItemEntity['sends'];
  is_scam?: boolean;
  is_small_tx?: boolean;
}) => {
  const item = new HistoryItemEntity();
  item.owner_addr = input.owner;
  item.chain = 'eth';
  item.txHash = input.txHash;
  item.time_at = input.time_at;
  item.cate_id = input.cate_id ?? 'send';
  item.status = input.status ?? 1;
  item.tx_from_address = input.tx_from_address ?? input.owner;
  item.is_scam = input.is_scam ?? false;
  item.is_small_tx = input.is_small_tx ?? false;
  if (input.receiveTokenId) {
    item.receives = [
      {
        token_id: input.receiveTokenId,
        amount: 1,
        from_addr: OTHER,
      } as HistoryItemEntity['receives'][number],
    ];
  }
  if (input.receives) {
    item.receives = input.receives;
  }
  if (input.sends) {
    item.sends = input.sends;
  }
  item.makeDbId();
  return item;
};

describe('HistoryItemEntity queries', () => {
  let dataSource: DataSource | undefined;

  afterEach(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
    dataSource = undefined;
  });

  const saveItems = async (items: HistoryItemEntity[]) => {
    dataSource = await createMemoryAppDataSource();
    await dataSource.getRepository(HistoryItemEntity).save(items);
    return dataSource;
  };

  const readAllPages = async (
    source: DataSource,
    owners: string[],
    pageSize: number,
  ) => {
    const pages: string[][] = [];
    let cursor: HistoryPageCursor | null = null;
    for (let guard = 0; guard < 20; guard++) {
      const { items, hasMore, nextCursor } =
        await HistoryItemEntity.getHistoryItemsPaginated(
          owners,
          { pageSize, cursor },
          source,
        );
      pages.push(items.map(item => item._db_id));
      if (!hasMore) {
        break;
      }
      cursor = nextCursor ?? null;
    }
    return pages;
  };

  it('keeps a self-transfer visible for both owners across a page boundary', async () => {
    const sameTime = nowSec() - 60;
    const newer = makeHistoryItem({
      owner: OWNER_A,
      txHash: '0xnewer',
      time_at: sameTime + 10,
    });
    // one transaction between two owned addresses produces two rows with the same time_at
    const send = makeHistoryItem({
      owner: OWNER_A,
      txHash: '0xself',
      time_at: sameTime,
      cate_id: 'send',
    });
    const receive = makeHistoryItem({
      owner: OWNER_B,
      txHash: '0xself',
      time_at: sameTime,
      cate_id: 'receive',
      tx_from_address: OWNER_A,
    });
    const source = await saveItems([newer, send, receive]);

    const pages = await readAllPages(source, [OWNER_A, OWNER_B], 2);

    expect(pages).toEqual([[newer._db_id, receive._db_id], [send._db_id]]);
  });

  it('pages through many rows sharing one timestamp without gaps or duplicates', async () => {
    const sameTime = nowSec() - 60;
    const items = [
      makeHistoryItem({
        owner: OWNER_A,
        txHash: '0xa1',
        time_at: sameTime + 1,
      }),
      ...Array.from({ length: 5 }, (_, index) =>
        makeHistoryItem({
          owner: OWNER_A,
          txHash: `0xsame${index}`,
          time_at: sameTime,
          cate_id: index % 2 ? 'receive' : 'send',
        }),
      ),
      makeHistoryItem({
        owner: OWNER_A,
        txHash: '0xa2',
        time_at: sameTime - 1,
      }),
    ];
    const source = await saveItems(items);

    const pages = await readAllPages(source, [OWNER_A], 2);
    const { items: everything } =
      await HistoryItemEntity.getHistoryItemsPaginated(
        [OWNER_A],
        { pageSize: 100 },
        source,
      );

    expect(pages.flat()).toEqual(everything.map(item => item._db_id));
    expect(new Set(pages.flat()).size).toBe(items.length);
  });

  it('pages token history through rows sharing one timestamp without gaps or duplicates', async () => {
    const tokenId = '0xtoken';
    const sameTime = nowSec() - 60;
    const tokenItems = [
      makeHistoryItem({
        owner: OWNER_A,
        txHash: '0xt-newer',
        time_at: sameTime + 1,
        receiveTokenId: tokenId,
      }),
      ...Array.from({ length: 5 }, (_, index) =>
        makeHistoryItem({
          owner: OWNER_A,
          txHash: `0xt-same${index}`,
          time_at: sameTime,
          cate_id: index % 2 ? 'receive' : 'send',
          receiveTokenId: tokenId,
        }),
      ),
    ];
    const otherTokenItem = makeHistoryItem({
      owner: OWNER_A,
      txHash: '0xt-other',
      time_at: sameTime,
      receiveTokenId: '0xother',
    });
    const source = await saveItems([...tokenItems, otherTokenItem]);

    const token = { chain: 'eth', id: tokenId.toUpperCase() };
    const collected: string[] = [];
    let cursor: HistoryPageCursor | null = null;
    for (let guard = 0; guard < 20; guard++) {
      const page = await HistoryItemEntity.getHistoryItemsPaginated(
        [OWNER_A.toUpperCase()],
        { token, cursor, pageSize: 2, filterScamAndSmallTx: true },
        source,
      );
      collected.push(...page.items.map(item => item._db_id));
      if (!page.hasMore) {
        break;
      }
      cursor = page.nextCursor ?? null;
    }
    const { items: everything } =
      await HistoryItemEntity.getHistoryItemsPaginated(
        [OWNER_A],
        { token, pageSize: 100, filterScamAndSmallTx: true },
        source,
      );

    expect(collected).toEqual(everything.map(item => item._db_id));
    expect(new Set(collected)).toEqual(
      new Set(tokenItems.map(item => item._db_id)),
    );
  });

  it('filters token history before paging across approvals, sends and trusted receipts', async () => {
    const token = { chain: 'eth', id: '0xabcd' };
    const row = (txHash: string, offset: number) =>
      makeHistoryItem({
        owner: OWNER_A,
        txHash,
        time_at: nowSec() - 60 - offset,
      });
    const receipt = (id: string, offset: number, signer: string) => {
      const item = row(id, offset);
      item.is_small_tx = true;
      item.tx_from_address = signer;
      item.receives = [
        {
          token_id: '0xABcd',
          amount: 0.01,
          price: 1,
          from_addr: OWNER_B,
          token: { ...item.token_approve_item, is_verified: true },
        },
      ];
      return item;
    };
    const scam = receipt('scam', 0, OWNER_B);
    scam.is_scam = true;
    const otherChain = row('wrong-chain', 1);
    otherChain.chain = 'bsc';
    otherChain.token_approve_id = token.id;
    const approval = row('approve', 3);
    approval.token_approve_id = '0xABCD';
    const send = row('sent', 5);
    send.sends = [
      {
        token_id: '0xaBcD',
        amount: 1,
        to_addr: OTHER,
        token: send.token_approve_item,
      },
    ];
    const source = await saveItems([
      scam,
      otherChain,
      receipt('forged-sender', 2, OTHER),
      approval,
      receipt('trusted', 4, OWNER_B),
      send,
    ]);
    const options = {
      token,
      filterScamAndSmallTx: true,
      trustedSigners: [OWNER_B.toUpperCase()],
      pageSize: 2,
    };
    const first = await HistoryItemEntity.getHistoryItemsPaginated(
      [OWNER_A],
      options,
      source,
    );
    expect(first.items.map(item => item.txHash)).toEqual([
      'approve',
      'trusted',
    ]);
    expect(first.hasMore).toBe(true);
    const next = await HistoryItemEntity.getHistoryItemsPaginated(
      [OWNER_A],
      {
        ...options,
        cursor: first.nextCursor,
      },
      source,
    );
    expect(next.items.map(item => item.txHash)).toEqual(['sent']);
    expect(next.hasMore).toBe(false);
  });

  it('keeps small txs that a trusted address signed and that gave the user a priced token', async () => {
    const CONTACT = '0x00000000000000000000000000000000000000cd';
    const NFT_ID = 'a'.repeat(32);
    type Token = HistoryItemEntity['receives'][number]['token'];
    const coreToken = { is_core: true, price: 1 } as Token;
    const verifiedToken = { is_verified: true, price: 2 } as Token;
    const unpricedToken = { is_core: true, price: 0 } as Token;
    const unlistedToken = { price: 1 } as Token;
    const receive = (
      amount: number,
      token: Token,
      price?: number,
      token_id = '0xtoken',
    ) => ({ token_id, amount, price, from_addr: CONTACT, token });
    const recent = nowSec() - 60;
    const smallTx = (
      txHash: string,
      offset: number,
      tx_from_address: string,
      transfers: Pick<
        Parameters<typeof makeHistoryItem>[0],
        'receives' | 'sends' | 'is_scam'
      > = {},
    ) =>
      makeHistoryItem({
        owner: OWNER_A,
        txHash,
        time_at: recent - offset,
        cate_id: 'receive',
        tx_from_address,
        is_small_tx: true,
        ...transfers,
      });

    const source = await saveItems([
      makeHistoryItem({
        owner: OWNER_A,
        txHash: '0xregular',
        time_at: recent,
        tx_from_address: OTHER,
      }),
      // the stored signer and the trusted set may differ in case
      smallTx('0xcontact', 1, CONTACT.toUpperCase().replace('0X', '0x'), {
        receives: [receive(0.05, coreToken, 1)],
      }),
      // one priced receive is enough, and the price can come from the token
      smallTx('0xcontact-verified', 2, CONTACT, {
        receives: [
          receive(1000, unlistedToken, 1),
          receive(0.01, verifiedToken),
        ],
      }),
      // only what the user received counts
      smallTx('0xcontact-send', 3, CONTACT, {
        sends: [{ ...receive(0.01, coreToken, 1), to_addr: OTHER }],
      }),
      smallTx('0xcontact-zero', 4, CONTACT, {
        receives: [receive(0, coreToken, 1)],
      }),
      smallTx('0xcontact-no-price', 5, CONTACT, {
        receives: [receive(1, unpricedToken)],
      }),
      smallTx('0xcontact-no-transfer', 6, CONTACT),
      // like judgeIsSmallUsdTx, an unlisted token's price is not trusted
      smallTx('0xcontact-unlisted', 7, CONTACT, {
        receives: [receive(1000, unlistedToken, 1)],
      }),
      smallTx('0xcontact-nft', 8, CONTACT, {
        receives: [receive(1, coreToken, 1, NFT_ID)],
      }),
      // a token contract can emit a transfer "from" the contact in a tx a
      // stranger signed
      smallTx('0xspoofed', 9, OTHER, {
        receives: [receive(0.05, coreToken, 1)],
      }),
      smallTx('0xscam', 10, CONTACT, {
        receives: [receive(0.05, coreToken, 1)],
        is_scam: true,
      }),
    ]);

    const shownIds = async (trustedSigners?: string[]) => {
      const { items } = await HistoryItemEntity.getHistoryItemsPaginated(
        [OWNER_A],
        { pageSize: 100, filterScamAndSmallTx: true, trustedSigners },
        source,
      );
      return items.map(item => item.txHash);
    };

    await expect(shownIds([CONTACT])).resolves.toEqual([
      '0xregular',
      '0xcontact',
      '0xcontact-verified',
    ]);
    await expect(shownIds([])).resolves.toEqual(['0xregular']);
    await expect(shownIds()).resolves.toEqual(['0xregular']);
  });

  it('counts rows of one owner inside an inclusive time range', async () => {
    const from = nowSec() - 24 * 60 * 60;
    const to = nowSec() - 60;
    const source = await saveItems([
      makeHistoryItem({ owner: OWNER_A, txHash: '0xc-from', time_at: from }),
      makeHistoryItem({ owner: OWNER_A, txHash: '0xc-mid', time_at: from + 1 }),
      makeHistoryItem({ owner: OWNER_A, txHash: '0xc-to', time_at: to }),
      makeHistoryItem({ owner: OWNER_A, txHash: '0xc-old', time_at: from - 1 }),
      makeHistoryItem({ owner: OWNER_A, txHash: '0xc-new', time_at: to + 1 }),
      makeHistoryItem({
        owner: OWNER_B,
        txHash: '0xc-other',
        time_at: from + 1,
      }),
    ]);

    await expect(
      HistoryItemEntity.countInTimeRange(OWNER_A, from, to, source),
    ).resolves.toBe(3);
  });

  it('finds the synced row of one owner tx on one chain', async () => {
    const recent = nowSec() - 60;
    const source = await saveItems([
      makeHistoryItem({
        owner: OWNER_A,
        txHash: '0xswap',
        time_at: recent,
        receiveTokenId: OTHER,
      }),
      makeHistoryItem({ owner: OWNER_B, txHash: '0xswap', time_at: recent }),
    ]);

    const found = await HistoryItemEntity.findOwnerTx(
      `0x${OWNER_A.slice(2).toUpperCase()}`,
      'eth',
      '0xswap',
      source,
    );
    expect(found?.owner_addr).toBe(OWNER_A);
    expect(found?.receives.map(item => item.token_id)).toEqual([OTHER]);

    await expect(
      HistoryItemEntity.findOwnerTx(OWNER_A, 'bsc', '0xswap', source),
    ).resolves.toBeNull();
    await expect(
      HistoryItemEntity.findOwnerTx(OWNER_A, 'eth', '0xmissing', source),
    ).resolves.toBeNull();
  });

  it('returns the newest time per owner, merging owner address case', async () => {
    const now = nowSec();
    const source = await saveItems([
      makeHistoryItem({ owner: OWNER_A, txHash: '0xa1', time_at: now - 30 }),
      makeHistoryItem({ owner: OWNER_A, txHash: '0xa2', time_at: now - 10 }),
      makeHistoryItem({
        owner: OWNER_B.toUpperCase().replace('0X', '0x'),
        txHash: '0xb1',
        time_at: now - 5,
      }),
      makeHistoryItem({ owner: OWNER_B, txHash: '0xb2', time_at: now - 50 }),
    ]);

    await expect(
      HistoryItemEntity.getLatestTimeByOwner(source),
    ).resolves.toEqual({
      [OWNER_A]: now - 10,
      [OWNER_B]: now - 5,
    });
  });

  it('returns no owners for an empty history table', async () => {
    dataSource = await createMemoryAppDataSource();

    await expect(
      HistoryItemEntity.getLatestTimeByOwner(dataSource),
    ).resolves.toEqual({});
  });

  it('returns the status of unread incoming transactions', async () => {
    const recent = nowSec() - 60;
    const failed = makeHistoryItem({
      owner: OWNER_A,
      txHash: '0xfailed',
      time_at: recent,
      status: 0,
      tx_from_address: OTHER,
    });
    const succeeded = makeHistoryItem({
      owner: OWNER_A,
      txHash: '0xsucceeded',
      time_at: recent - 1,
      status: 1,
      tx_from_address: OTHER,
    });
    const source = await saveItems([failed, succeeded]);

    const unread = await HistoryItemEntity.getUnreadHistoryCount(
      [OWNER_A],
      recent - 3600,
      source,
    );

    expect(unread).toEqual([
      { owner_addr: OWNER_A, txHash: '0xfailed', status: 0 },
      { owner_addr: OWNER_A, txHash: '0xsucceeded', status: 1 },
    ]);
  });
});
