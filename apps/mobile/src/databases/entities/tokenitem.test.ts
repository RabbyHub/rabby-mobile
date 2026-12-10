import { TokenItemEntity } from './tokenitem';

jest.mock('typeorm/browser', () => require('typeorm'));

jest.mock('@/utils/token', () => ({
  tokenItemEntityToTokenItem: jest.fn(),
}));

jest.mock('../imports', () => ({
  prepareAppDataSource: jest.fn(async () => undefined),
}));

type RawAmountRow = {
  tokenitem_chain: string;
  tokenitem_id: string;
  total_amount: string;
};

function createQueryBuilderFactory(results: RawAmountRow[][]) {
  const queryCalls: Array<{
    ownerCount: number;
    tokenVariableCount: number;
  }> = [];
  let resultIndex = 0;

  const createQueryBuilder = jest.fn(() => {
    const queryState = {
      ownerCount: 0,
      tokenVariableCount: 0,
    };
    const builder = {
      select: jest.fn(),
      where: jest.fn(),
      andWhere: jest.fn(),
      groupBy: jest.fn(),
      getRawMany: jest.fn(),
    };

    builder.select.mockReturnValue(builder);
    builder.where.mockImplementation(
      (_sql: string, params: { owner_addr: string[] }) => {
        queryState.ownerCount = params.owner_addr.length;
        return builder;
      },
    );
    builder.andWhere.mockImplementation(
      (_sql: string, params: Record<string, string>) => {
        queryState.tokenVariableCount = Object.keys(params).length;
        return builder;
      },
    );
    builder.groupBy.mockReturnValue(builder);
    builder.getRawMany.mockImplementation(async () => {
      queryCalls.push({ ...queryState });
      const result = results[resultIndex] || [];
      resultIndex += 1;
      return result;
    });

    return builder;
  });

  return { createQueryBuilder, queryCalls };
}

describe('TokenItemEntity.getTokenListAmount query batching', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps every query below the conservative SQLite variable budget', async () => {
    const { createQueryBuilder, queryCalls } = createQueryBuilderFactory([]);
    jest.spyOn(TokenItemEntity, 'getRepository').mockReturnValue({
      createQueryBuilder,
    } as never);
    const tokenList = Array.from({ length: 1000 }, (_, index) => ({
      chain: 'eth',
      tokenId: `token-${index}`,
    }));

    const result = await TokenItemEntity.getTokenListAmount({
      owner_addr: ['owner-1', 'owner-2', 'owner-3'],
      tokenList,
    });

    expect(queryCalls).toHaveLength(3);
    expect(
      queryCalls.every(
        call => call.ownerCount + call.tokenVariableCount <= 900,
      ),
    ).toBe(true);
    expect(result).toHaveLength(tokenList.length);
  });

  it('adds amounts returned by separate owner batches', async () => {
    const { createQueryBuilder } = createQueryBuilderFactory([
      [
        {
          tokenitem_chain: 'eth',
          tokenitem_id: 'token-1',
          total_amount: '1.5',
        },
      ],
      [
        {
          tokenitem_chain: 'eth',
          tokenitem_id: 'token-1',
          total_amount: '2.5',
        },
      ],
    ]);
    jest.spyOn(TokenItemEntity, 'getRepository').mockReturnValue({
      createQueryBuilder,
    } as never);

    await expect(
      TokenItemEntity.getTokenListAmount({
        owner_addr: Array.from({ length: 101 }, (_, index) => `owner-${index}`),
        tokenList: [{ chain: 'eth', tokenId: 'token-1' }],
      }),
    ).resolves.toEqual([
      {
        chain: 'eth',
        tokenId: 'token-1',
        amount: 4,
      },
    ]);
  });

  it('deduplicates query inputs without changing the returned token list', async () => {
    const { createQueryBuilder, queryCalls } = createQueryBuilderFactory([]);
    jest.spyOn(TokenItemEntity, 'getRepository').mockReturnValue({
      createQueryBuilder,
    } as never);
    const uniqueTokens = Array.from({ length: 449 }, (_, index) => ({
      chain: 'eth',
      tokenId: `token-${index}`,
    }));
    const tokenList = [...uniqueTokens, uniqueTokens[0]];

    const result = await TokenItemEntity.getTokenListAmount({
      owner_addr: ['owner-1', 'owner-1'],
      tokenList,
    });

    expect(queryCalls).toEqual([
      {
        ownerCount: 1,
        tokenVariableCount: 898,
      },
    ]);
    expect(result).toHaveLength(tokenList.length);
    expect(result[0]).toEqual(result[result.length - 1]);
  });
});

describe('TokenItemEntity.getExpirationByAddresses', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns {} without querying when owner_addrs is empty', async () => {
    const getRepoSpy = jest.spyOn(TokenItemEntity, 'getRepository');
    await expect(TokenItemEntity.getExpirationByAddresses([])).resolves.toEqual(
      {},
    );
    expect(getRepoSpy).not.toHaveBeenCalled();
  });

  it('batches mixed-case/duplicate addresses and computes expiration from MIN(_local_updated_at)', async () => {
    const now = 1_000_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(now);
    const queryBatches: string[][] = [];

    const createQueryBuilder = jest.fn(() => {
      const builder = {
        select: jest.fn(),
        addSelect: jest.fn(),
        where: jest.fn(),
        groupBy: jest.fn(),
        getRawMany: jest.fn(),
      };
      builder.select.mockReturnValue(builder);
      builder.addSelect.mockReturnValue(builder);
      builder.where.mockImplementation(
        (_sql: string, params: { owner_addrs: string[] }) => {
          queryBatches.push(params.owner_addrs);
          return builder;
        },
      );
      builder.groupBy.mockReturnValue(builder);
      builder.getRawMany.mockResolvedValue([
        { ownerAddr: '0xa', minUpdatedAt: String(now - 60_000) },
        { ownerAddr: '0xb', minUpdatedAt: String(now - 11 * 60 * 1000) },
        { ownerAddr: '0xc', minUpdatedAt: '0' },
      ]);
      return builder;
    });

    jest.spyOn(TokenItemEntity, 'getRepository').mockReturnValue({
      createQueryBuilder,
    } as never);

    try {
      const result = await TokenItemEntity.getExpirationByAddresses([
        '0xA',
        '0xa',
        '0xB',
        '0xC',
        '0xD',
        '',
      ]);

      expect(queryBatches).toEqual([['0xa', '0xb', '0xc', '0xd']]);
      expect(result).toEqual({
        '0xa': false,
        '0xb': true,
        '0xc': true,
        '0xd': true,
      });
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('chunks large address lists below the conservative SQLite variable budget', async () => {
    const queryBatches: string[][] = [];
    const createQueryBuilder = jest.fn(() => {
      const builder = {
        select: jest.fn(),
        addSelect: jest.fn(),
        where: jest.fn(),
        groupBy: jest.fn(),
        getRawMany: jest.fn(async () => []),
      };
      builder.select.mockReturnValue(builder);
      builder.addSelect.mockReturnValue(builder);
      builder.where.mockImplementation(
        (_sql: string, params: { owner_addrs: string[] }) => {
          queryBatches.push(params.owner_addrs);
          return builder;
        },
      );
      builder.groupBy.mockReturnValue(builder);
      return builder;
    });

    jest.spyOn(TokenItemEntity, 'getRepository').mockReturnValue({
      createQueryBuilder,
    } as never);

    const addresses = Array.from({ length: 950 }, (_, i) => `0xowner-${i}`);
    const result = await TokenItemEntity.getExpirationByAddresses(addresses);

    expect(queryBatches).toHaveLength(2);
    expect(queryBatches.every(batch => batch.length <= 900)).toBe(true);
    expect(Object.keys(result)).toHaveLength(950);
  });
});
