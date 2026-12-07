import { DataSourceOptions } from 'typeorm/browser';

import { SQLite } from '@/core/databases/exports';
import { getMigrations } from './migrations';
import { APP_DB_PREFIX, getRabbyAppDbName } from './constant';
import {
  exp_dropAndResyncDataSource,
  initializeAppDataSource,
} from './imports';
import { abortAllSyncTasks } from './sync/_task';
import {
  RabbyOrmDevConsoleLogger,
  RabbyOrmDeployedConsoleLogger,
  RnSqlExecutionTimes,
} from './logger';
import { ALL_ORM_ENTITIES } from './entities';

const dbOptions: DataSourceOptions = {
  type: 'react-native',
  database: getRabbyAppDbName(),
  // The op-sqlite adapter resolves the existing app database directory.
  location: 'default',
  // "query" | "schema" | "error" | "warn" | "info" | "log" | "migration"
  logging: __DEV__
    ? ['error', 'query', 'schema', 'migration']
    : ['error', 'migration'],
  // logger: isNonPublicProductionEnv ? 'file' : 'advanced-console',
  // logger: __DEV__ ? 'advanced-console' : 'simple-console',
  logger: __DEV__
    ? new RabbyOrmDevConsoleLogger()
    : new RabbyOrmDeployedConsoleLogger(),
  // don't synchronize on initial load, we will handle it manually
  synchronize: false,
  driver: SQLite,
  entityPrefix: APP_DB_PREFIX,
  entities: Object.values(ALL_ORM_ENTITIES),
  maxQueryExecutionTime: 10 * 1e3,
  rnMaxQueryExecutionTime: RnSqlExecutionTimes.config,
  // only enable file logger in non-public production env, avoid leaking user's sensitive info
  // migrationsRun: true,
  migrations: getMigrations(),
};

export async function startAppDataSource(reason = 'unknown') {
  console.debug('[startAppDataSource] start', { reason });
  return initializeAppDataSource(dbOptions);
}

export async function exp_reConnectAppDataSource() {
  abortAllSyncTasks('reconnect-app-data-source');

  return exp_dropAndResyncDataSource(dbOptions);
}
