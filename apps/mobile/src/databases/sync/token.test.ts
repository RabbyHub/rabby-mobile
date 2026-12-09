import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { EVENT_PATCH_SINGLE_TOKEN, eventBus } from '@/utils/events';
import { TokenItemEntity } from '../entities/tokenitem';
import { batchSaveWithPQueueAndTransaction } from './_task';
import { patchSingleToken } from './token';

jest.mock('typeorm/browser', () => require('typeorm'));
jest.mock('@op-engineering/op-sqlite', () => ({
  ANDROID_DATABASE_PATH: '',
  IOS_LIBRARY_PATH: '',
  open: jest.fn(),
}));
jest.mock('../imports', () => ({
  prepareAppDataSource: jest.fn(async () => undefined),
}));
jest.mock('./_task', () => ({
  batchSaveWithPQueueAndTransaction: jest.fn(async () => ({
    taskKey: 'token-single-test',
    taskSignal: new AbortController().signal,
  })),
}));
jest.mock('@/utils/events', () => ({
  EVENT_PATCH_SINGLE_TOKEN: 'EVENT_PATCH_SINGLE_TOKEN',
  eventBus: {
    emit: jest.fn(),
  },
}));

const OLDEST = 1_700_000_000_000;
const makeToken = (id: string) =>
  ({ id, chain: 'eth', amount: 1, price: 2 } as TokenItem);
const write = jest.mocked(batchSaveWithPQueueAndTransaction);

describe('patchSingleToken cache timestamps', () => {
  beforeEach(() => {
    write.mockClear();
    jest.mocked(eventBus.emit).mockClear();
    jest.spyOn(TokenItemEntity, 'getOldestUpdatedAt').mockResolvedValue(OLDEST);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('preserves existing oldest updated timestamp when patching a single token', async () => {
    await patchSingleToken('0xAbCd', makeToken('eth'));

    expect(TokenItemEntity.getOldestUpdatedAt).toHaveBeenCalledWith('0xabcd');
    const rows = write.mock.calls[0]?.[1] as TokenItemEntity[];
    expect(rows[0]?._local_updated_at).toBe(OLDEST);
  });

  it('writes 0 timestamp when the address has no cached rows yet', async () => {
    jest.mocked(TokenItemEntity.getOldestUpdatedAt).mockResolvedValueOnce(0);

    await patchSingleToken('0xAbCd', makeToken('eth'));

    const rows = write.mock.calls[0]?.[1] as TokenItemEntity[];
    expect(rows[0]?._local_updated_at).toBe(0);
  });

  it('still emits EVENT_PATCH_SINGLE_TOKEN when SQLite timestamp lookup throws', async () => {
    const token = makeToken('eth');
    jest
      .mocked(TokenItemEntity.getOldestUpdatedAt)
      .mockRejectedValueOnce(new Error('sqlite failed'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await patchSingleToken('0xAbCd', token);

    expect(write).not.toHaveBeenCalled();
    expect(eventBus.emit).toHaveBeenCalledWith(EVENT_PATCH_SINGLE_TOKEN, {
      address: '0xAbCd',
      token,
    });
  });
});
