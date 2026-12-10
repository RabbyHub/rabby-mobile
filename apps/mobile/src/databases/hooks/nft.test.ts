jest.mock('@/core/request', () => ({
  openapi: {
    collectionList: jest.fn(),
    listNFT: jest.fn(),
  },
}));
jest.mock('@/databases/entities/nftItem', () => ({
  NFTItemEntity: {
    batchQueryNFTs: jest.fn(),
    isExpired: jest.fn(),
  },
}));
jest.mock('@/databases/sync/assets', () => ({
  syncRemoteNFTs: jest.fn(),
}));
jest.mock('@/utils/collections', () => ({
  isValidCollection: jest.fn(() => true),
}));

import { openapi } from '@/core/request';
import { NFTItemEntity } from '@/databases/entities/nftItem';
import { syncRemoteNFTs } from '@/databases/sync/assets';
import { isValidCollection } from '@/utils/collections';
import { batchQueryNFTSnapshotWithLocalCache } from './nft';

const mockedOpenapi = jest.mocked(openapi);
const mockedNftEntity = jest.mocked(NFTItemEntity);
const mockedSyncRemoteNFTs = jest.mocked(syncRemoteNFTs);
const mockedIsValidCollection = jest.mocked(isValidCollection);

describe('NFT snapshot loading', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedIsValidCollection.mockReturnValue(true);
  });

  it('publishes a successful empty remote result as an empty snapshot', async () => {
    mockedNftEntity.isExpired.mockResolvedValue(true);
    mockedOpenapi.collectionList.mockResolvedValue([]);

    await expect(
      batchQueryNFTSnapshotWithLocalCache(
        { id: '0xabc', isAll: true, sortByCredit: true },
        false,
        true,
      ),
    ).resolves.toEqual({ status: 'snapshot', nfts: [] });
    expect(mockedOpenapi.listNFT).not.toHaveBeenCalled();
    expect(mockedSyncRemoteNFTs).toHaveBeenCalledWith('0xabc', []);
  });

  it('reports an unchanged result when a fresh cache needs no publication', async () => {
    mockedNftEntity.isExpired.mockResolvedValue(false);

    await expect(
      batchQueryNFTSnapshotWithLocalCache(
        { id: '0xabc', isAll: true, sortByCredit: true },
        false,
        true,
      ),
    ).resolves.toEqual({ status: 'unchanged' });
    expect(mockedNftEntity.batchQueryNFTs).not.toHaveBeenCalled();
    expect(mockedOpenapi.listNFT).not.toHaveBeenCalled();
    expect(mockedOpenapi.collectionList).not.toHaveBeenCalled();
  });

  it('returns a fresh cached snapshot when the caller needs a value', async () => {
    const cachedNfts = [{ id: 'cached' }];
    mockedNftEntity.isExpired.mockResolvedValue(false);
    mockedNftEntity.batchQueryNFTs.mockResolvedValue(cachedNfts as never);

    await expect(
      batchQueryNFTSnapshotWithLocalCache(
        { id: '0xabc', isAll: true, sortByCredit: true },
        false,
        false,
      ),
    ).resolves.toEqual({ status: 'snapshot', nfts: cachedNfts });
  });

  it('does not disguise a failed remote request as an empty snapshot', async () => {
    mockedNftEntity.isExpired.mockResolvedValue(true);
    mockedOpenapi.collectionList.mockRejectedValue(new Error('network failed'));

    await expect(
      batchQueryNFTSnapshotWithLocalCache(
        { id: '0xabc', isAll: true, sortByCredit: true },
        false,
        true,
      ),
    ).rejects.toThrow('network failed');
    expect(mockedSyncRemoteNFTs).not.toHaveBeenCalled();
  });

  it('lets a caller reject remote work before network requests start', async () => {
    mockedNftEntity.isExpired.mockResolvedValue(true);
    const beforeRemote = jest.fn(() => false);

    await expect(
      batchQueryNFTSnapshotWithLocalCache(
        { id: '0xabc', isAll: true, sortByCredit: true },
        false,
        true,
        { beforeRemote },
      ),
    ).resolves.toEqual({ status: 'superseded' });
    expect(beforeRemote).toHaveBeenCalledTimes(1);
    expect(mockedOpenapi.listNFT).not.toHaveBeenCalled();
    expect(mockedOpenapi.collectionList).not.toHaveBeenCalled();
  });

  it('returns remote data without persisting when commit is deferred', async () => {
    const remoteNft = { id: 'remote' };
    mockedNftEntity.isExpired.mockResolvedValue(true);
    mockedOpenapi.collectionList.mockResolvedValue([
      {
        id: 'col-1',
        chain: 'eth',
        nft_list: [remoteNft],
      },
    ] as never);

    const result = await batchQueryNFTSnapshotWithLocalCache(
      { id: '0xabc', isAll: true, sortByCredit: true },
      false,
      true,
      { deferPersistence: true },
    );

    expect(mockedOpenapi.listNFT).not.toHaveBeenCalled();
    expect(result.status).toBe('snapshot');
    if (result.status !== 'snapshot') {
      throw new Error('Expected an NFT snapshot');
    }
    expect(result.remoteNfts).toEqual(result.nfts);
    expect(result.nfts).toEqual([
      expect.objectContaining({
        id: remoteNft.id,
        collection: expect.objectContaining({
          id: 'col-1',
          chain: 'eth',
          nft_list: [],
        }),
      }),
    ]);
    expect(mockedSyncRemoteNFTs).not.toHaveBeenCalled();
  });

  it('flattens valid collections and filters out invalid collections without calling listNFT', async () => {
    mockedNftEntity.isExpired.mockResolvedValue(true);
    mockedIsValidCollection.mockImplementation(
      (collection?: { is_verified?: boolean | null }) =>
        collection?.is_verified !== false,
    );
    mockedOpenapi.collectionList.mockResolvedValue([
      {
        id: 'valid-col',
        chain: 'eth',
        is_verified: true,
        nft_list: [{ id: 'nft-1' }, { id: 'nft-2' }],
      },
      {
        id: 'scam-col',
        chain: 'eth',
        is_verified: false,
        nft_list: [{ id: 'nft-scam' }],
      },
    ] as never);

    const result = await batchQueryNFTSnapshotWithLocalCache(
      { id: '0xabc', isAll: true, sortByCredit: true },
      false,
      true,
    );

    expect(mockedOpenapi.listNFT).not.toHaveBeenCalled();
    expect(result).toEqual({
      status: 'snapshot',
      nfts: [
        {
          id: 'nft-1',
          collection: expect.objectContaining({
            id: 'valid-col',
            nft_list: [],
          }),
        },
        {
          id: 'nft-2',
          collection: expect.objectContaining({
            id: 'valid-col',
            nft_list: [],
          }),
        },
      ],
    });
    expect(mockedSyncRemoteNFTs).toHaveBeenCalledWith('0xabc', [
      expect.objectContaining({ id: 'nft-1' }),
      expect.objectContaining({ id: 'nft-2' }),
    ]);
  });

  it('skips NFTItemEntity.isExpired when force is true', async () => {
    mockedOpenapi.collectionList.mockResolvedValue([]);

    await expect(
      batchQueryNFTSnapshotWithLocalCache(
        { id: '0xabc', isAll: true, sortByCredit: true },
        true,
        true,
      ),
    ).resolves.toEqual({ status: 'snapshot', nfts: [] });

    expect(mockedNftEntity.isExpired).not.toHaveBeenCalled();
    expect(mockedOpenapi.collectionList).toHaveBeenCalledTimes(1);
  });

  it('uses options.isExpiredOverride without calling NFTItemEntity.isExpired', async () => {
    mockedOpenapi.collectionList.mockResolvedValue([]);

    await expect(
      batchQueryNFTSnapshotWithLocalCache(
        { id: '0xabc', isAll: true, sortByCredit: true },
        false,
        true,
        { isExpiredOverride: false },
      ),
    ).resolves.toEqual({ status: 'unchanged' });
    expect(mockedNftEntity.isExpired).not.toHaveBeenCalled();
    expect(mockedOpenapi.collectionList).not.toHaveBeenCalled();

    await expect(
      batchQueryNFTSnapshotWithLocalCache(
        { id: '0xabc', isAll: true, sortByCredit: true },
        false,
        true,
        { isExpiredOverride: true },
      ),
    ).resolves.toEqual({ status: 'snapshot', nfts: [] });
    expect(mockedNftEntity.isExpired).not.toHaveBeenCalled();
    expect(mockedOpenapi.collectionList).toHaveBeenCalledTimes(1);
  });
});
