import type { Scalar, SQLBatchTuple } from '@op-engineering/op-sqlite';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { Platform } from 'react-native';
import type { DataSource } from 'typeorm/browser';
import { SQLITE_SAFE_VARIABLE_BUDGET } from '@/core/databases/sqliteVariableLimit';
import { resolveDriverAndConnectionFromRepo } from '@/core/databases/typeormConnection';
import { createMemoryAppDataSource } from '../../../test-support/database/createMemoryAppDataSource';
import { TokenItemEntity } from '../entities/tokenitem';
import { batchSaveWithPQueueAndTransaction } from './_task';

const owner = '0xabc';
const originalOS = Platform.OS;

function makeTokens(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const token = new TokenItemEntity();
    TokenItemEntity.fillEntity(token, owner, {
      id: `token-${i % 17}`,
      chain: 'eth',
      name: `token '?, ("value") ${i}`,
      price: i / 10,
      amount: 100 + i,
      is_verified: i % 2 === 0 ? true : null,
      raw_amount: String(100 + i),
    } as TokenItem);
    token._local_created_at = 1000 + i;
    token._local_updated_at = 2000 + i;
    return token;
  });
}

describe('scheduled Token upserts', () => {
  let source: DataSource;
  let table: string;
  let batches: number[][];

  beforeEach(async () => {
    source = await createMemoryAppDataSource();
    const repo = source.getRepository(TokenItemEntity);
    table = repo.metadata.tableName;
    batches = [];
    const { connection } = resolveDriverAndConnectionFromRepo(repo);
    // Substitute only the native executeBatch boundary. Each call gets one
    // SQLite transaction, including every repetition of the same statement.
    Object.assign(connection.getDb(), {
      async executeBatch(commands: SQLBatchTuple[]) {
        const widths: number[] = [];
        batches.push(widths);
        await source.transaction(async manager => {
          for (const [sql, params] of commands) {
            const rows = Array.isArray(params?.[0]) ? params : [params];
            for (const row of rows as Scalar[][]) {
              widths.push(row.length);
              await manager.query(sql, row);
            }
          }
        });
      },
    });
    Platform.OS = 'android';
  });

  afterEach(async () => {
    Platform.OS = originalOS;
    await source?.destroy();
  });

  const save = (rows: TokenItemEntity[]) =>
    batchSaveWithPQueueAndTransaction(TokenItemEntity, rows, {
      taskFor: 'token',
      owner_addr: owner,
      batchSize: 120,
      delayBetweenTasks: 0,
      waitTaskDoneReturn: true,
      printLog: false,
    });

  it('preserves batch boundaries, duplicate-key order, timestamps and row triggers', async () => {
    await source.query(
      'CREATE TABLE audit (op TEXT, id TEXT, updated INTEGER)',
    );
    for (const op of ['INSERT', 'UPDATE']) {
      await source.query(`CREATE TRIGGER log_${op} AFTER ${op} ON "${table}"
        BEGIN INSERT INTO audit VALUES ('${op}', NEW._db_id, NEW._local_updated_at); END`);
    }
    const snapshot = async () => ({
      tokens: await source.query(`SELECT * FROM "${table}" ORDER BY rowid`),
      audit: await source.query('SELECT * FROM audit ORDER BY rowid'),
    });
    const rows = makeTokens(466);
    const width = rows[0].getUpsertParams!().length;
    Platform.OS = 'ios';
    expect((await save(rows)).queueCompleted).toBe(true);
    expect(batches.flat()).toEqual(Array(rows.length).fill(width));
    const expected = await snapshot();
    expect(expected.audit).toHaveLength(rows.length);
    expect(expected.tokens[0]).toMatchObject({
      _local_created_at: 1000,
      _local_updated_at: 2459,
    });
    await source.query(`DELETE FROM "${table}"`);
    await source.query('DELETE FROM audit');

    batches = [];
    Platform.OS = 'android';
    expect((await save(rows)).queueCompleted).toBe(true);
    expect(await snapshot()).toEqual(expected);
    expect(
      batches.map(batch => batch.reduce((n, w) => n + w / width, 0)),
    ).toEqual([120, 120, 120, 106]);
    expect(Math.max(...batches.flat())).toBeLessThanOrEqual(
      SQLITE_SAFE_VARIABLE_BUDGET,
    );
    const rowsPerStatement = Math.floor(SQLITE_SAFE_VARIABLE_BUDGET / width);
    expect(batches.map(batch => batch.length)).toEqual(
      [120, 120, 120, 106].map(count => Math.ceil(count / rowsPerStatement)),
    );
  });

  it('rolls back all statements in the failing batch and keeps prior commits', async () => {
    const rows = makeTokens(200);
    await source.query(`CREATE TRIGGER reject_token BEFORE INSERT ON "${table}"
      WHEN NEW._local_updated_at = 2199 BEGIN SELECT RAISE(ABORT, 'stop token'); END`);
    await expect(save(rows)).rejects.toThrow('stop token');
    expect(batches).toHaveLength(2);
    expect(batches[1].length).toBeGreaterThan(1);
    const [last] = await source.query(
      `SELECT MAX(_local_updated_at) AS stamp FROM "${table}"`,
    );
    expect(last.stamp).toBe(2119);
  });
});
