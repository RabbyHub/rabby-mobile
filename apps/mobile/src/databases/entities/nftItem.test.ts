import { NFTItemEntity } from './nftItem';

jest.mock('typeorm/browser', () => require('typeorm'));

jest.mock('../imports', () => ({
  prepareAppDataSource: jest.fn(async () => undefined),
}));

describe('NFTItemEntity.getExpirationByAddresses', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns {} without querying when owner_addrs is empty', async () => {
    const getRepoSpy = jest.spyOn(NFTItemEntity, 'getRepository');
    await expect(NFTItemEntity.getExpirationByAddresses([])).resolves.toEqual(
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

    jest.spyOn(NFTItemEntity, 'getRepository').mockReturnValue({
      createQueryBuilder,
    } as never);

    try {
      const result = await NFTItemEntity.getExpirationByAddresses([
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

    jest.spyOn(NFTItemEntity, 'getRepository').mockReturnValue({
      createQueryBuilder,
    } as never);

    const addresses = Array.from({ length: 950 }, (_, i) => `0xowner-${i}`);
    const result = await NFTItemEntity.getExpirationByAddresses(addresses);

    expect(queryBatches).toHaveLength(2);
    expect(queryBatches.every(batch => batch.length <= 900)).toBe(true);
    expect(Object.keys(result)).toHaveLength(950);
  });
});
