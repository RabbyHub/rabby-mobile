import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { TokenItemEntity } from '../entities/tokenitem';
import { prepareAppDataSource } from '../imports';
import { batchSaveWithPQueueAndTransaction } from './_task';
import { eventBus, EVENT_PATCH_SINGLE_TOKEN } from '@/utils/events';

export async function patchSingleToken(address: string, token: TokenItem) {
  const ownerAddr = address.toLowerCase();
  try {
    const tokenItem = new TokenItemEntity();
    TokenItemEntity.fillEntity(tokenItem, ownerAddr, token);
    await prepareAppDataSource();
    // 沿用该地址现有最老时间戳（无本地缓存时为 0），避免单币更新伪造全地址未过期
    tokenItem._local_updated_at = await TokenItemEntity.getOldestUpdatedAt(
      ownerAddr,
    );
    const { taskSignal, taskKey } = await batchSaveWithPQueueAndTransaction(
      TokenItemEntity,
      [tokenItem],
      {
        owner_addr: ownerAddr,
        taskFor: 'token',
        batchSize: 100,
        concurrency: 1,
        noNeedAbort: true,
      },
    );
    if (taskSignal.aborted) {
      console.warn(`[${taskKey}] patchSingleToken upsertion was aborted.`);
    } else {
      console.debug(`[${taskKey}] patchSingleToken upsert tasks created`);
    }
  } catch (error) {
    console.error('Batch upsert patchSingleToken failed:', error);
  }

  eventBus.emit(EVENT_PATCH_SINGLE_TOKEN, {
    address,
    token,
  });
}
