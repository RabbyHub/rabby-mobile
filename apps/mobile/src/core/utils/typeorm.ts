import { APP_DB_PREFIX, ORM_TABLE_NAMES } from '@/databases/constant';
import { getSqliteVariableBatchSize } from '@/core/databases/sqliteVariableLimit';
import { stringUtils } from '@rabby-wallet/base-utils';
import {
  BaseEntity,
  ColumnType,
  getMetadataArgsStorage,
} from 'typeorm/browser';
import type { Scalar, SQLBatchTuple } from '@op-engineering/op-sqlite';
import { ColumnMetadataArgs } from 'typeorm/browser/metadata-args/ColumnMetadataArgs';

type ColumnInfo = {
  $col: ColumnMetadataArgs;
  propertyName: string;
  databaseName: string;
  targetCls: Function;
  type: ColumnType | undefined;
  isPrimary: boolean;
};

type ParseEntityOpts = {
  tableName?: string;
  upsetExcludeColumns?: string[];
};

type ParsedEntityInfo = {
  tableName: string;
  columns: Function[];
  propMapToColumn: Record<string, ColumnInfo>;
  orderedPropertyNames: string[];
  upsertSql: string;
  getUpsertSql: (rowCount: number) => string;
};

type EntityConstructor = typeof BaseEntity;
const ParsedMap = new Map<EntityConstructor, ParsedEntityInfo>();

export const DEFAULT_UPDATE_SET_IGNORE = ['_local_created_at', 'created_at'];
export function parseEntityColumns<T extends EntityConstructor>(
  entityCls: T,
  options?: ParseEntityOpts,
) {
  const storage = getMetadataArgsStorage();
  // console.debug('[parseEntityColumns] parseEntityColumns:: storage', storage);
  const foundTableName = storage.tables.find(
    item => item.target === entityCls,
  )?.name;
  let tableName = foundTableName || options?.tableName;
  if (!tableName) {
    throw new Error(
      `parseEntityColumns: table name not found for entity ${entityCls.name}`,
    );
  }
  tableName = stringUtils.ensurePrefix(tableName, APP_DB_PREFIX);

  const allColumns = storage.columns;
  const { upsetExcludeColumns = DEFAULT_UPDATE_SET_IGNORE } = options || {};

  const parseResult = {
    tableName,
    ancestors: [] as Function[],
    columns: [] as ParsedEntityInfo['columns'],
    propMapToColumn: {} as ParsedEntityInfo['propMapToColumn'],
    orderedPropertyNames: [] as ParsedEntityInfo['orderedPropertyNames'],
  };

  let currentProto = entityCls.prototype;
  while (currentProto) {
    parseResult.ancestors.push(currentProto.constructor);
    currentProto = Object.getPrototypeOf(currentProto);
    if (currentProto === Object.prototype) {
      break;
    }
  }
  const ancestorsSet = new Set(parseResult.ancestors);
  // console.debug('[parseEntityColumns] parseEntityColumns:: allColumns', allColumns);

  const insertGenerator = {
    maybeConflictColumns: [] as ColumnInfo[],
    updateSetColumns: [] as ColumnInfo[],
    columnNames: [] as string[],
  };

  // const metadata = entityCls.getRepository().metadata;
  allColumns.forEach(column => {
    const target = column.target as Function;
    if (!ancestorsSet.has(target)) {
      return;
    }

    const col = {
      $col: column,
      propertyName: column.propertyName,
      databaseName: column.options.name || column.propertyName,
      type: column.options.type,
      targetCls: target,
      isPrimary: !!column.options.primary,
      updateSetIgnore: upsetExcludeColumns.includes(column.propertyName),
    };
    if (col.isPrimary) {
      insertGenerator.maybeConflictColumns.push(col);
    } else if (!col.updateSetIgnore) {
      insertGenerator.updateSetColumns.push(col);
    }
    parseResult.orderedPropertyNames.push(col.propertyName);
    insertGenerator.columnNames.push(`"${col.databaseName}"`);
    parseResult.propMapToColumn[col.propertyName] = col;
  });

  const updateSet = insertGenerator.updateSetColumns
    .map(col => `"${col.databaseName}" = EXCLUDED."${col.databaseName}"`)
    .join(', ');

  const conflictColumns = insertGenerator.maybeConflictColumns
    .map(col => `"${col.databaseName}"`)
    .join(', ');

  const columnNames = insertGenerator.columnNames.join(', ');
  const values = `(${insertGenerator.columnNames.map(() => '?').join(', ')})`;
  const statements = new Map<number, string>();
  function getUpsertSql(rowCount: number) {
    let sql = statements.get(rowCount);
    if (!sql) {
      sql = `
INSERT INTO "${tableName}" (${columnNames})
VALUES ${values}${`, ${values}`.repeat(rowCount - 1)}
ON CONFLICT (${conflictColumns}) DO UPDATE SET ${updateSet}
  `;
      statements.set(rowCount, sql);
    }
    return sql;
  }

  return { ...parseResult, upsertSql: getUpsertSql(1), getUpsertSql };
}

// op-sqlite prepares a statement for every parameter row, even when the SQL
// text is shared. Keep all statements in the caller's single executeBatch.
export function buildTokenUpsertCommands(
  entityCls: EntityConstructor,
  sql: string,
  rows: Scalar[][],
): SQLBatchTuple[] {
  const parsed = ParsedMap.get(entityCls);
  const width = parsed?.orderedPropertyNames.length;
  if (
    rows.length < 2 ||
    parsed?.tableName !== APP_DB_PREFIX + ORM_TABLE_NAMES.cache_tokenitem ||
    parsed.upsertSql !== sql ||
    !width ||
    rows.some(row => row.length !== width)
  ) {
    return [[sql, rows]];
  }

  const limit = getSqliteVariableBatchSize({ variablesPerItem: width });
  const commands: SQLBatchTuple[] = [];
  for (let start = 0; start < rows.length; start += limit) {
    const count = Math.min(limit, rows.length - start);
    const params = new Array<Scalar>(count * width);
    let index = 0;
    for (let i = start; i < start + count; i++) {
      const row = rows[i];
      for (let j = 0; j < row.length; j++) {
        params[index++] = row[j];
      }
    }
    commands.push([parsed.getUpsertSql(count), params]);
  }
  return commands;
}

export function ParseEntity() {
  return function <T extends EntityConstructor>(constructor: T) {
    const parseResult = parseEntityColumns(constructor);
    const upsertParamReaders = parseResult.orderedPropertyNames.map(
      propName => {
        const column = parseResult.propMapToColumn[propName];
        const colOptions = column?.$col.options;
        const optTransformers = colOptions?.transformer;
        const transformers = !optTransformers
          ? []
          : Array.isArray(optTransformers)
          ? optTransformers
          : [optTransformers].filter(Boolean);
        const optDefaultValue = colOptions?.default;

        return function readUpsertParam(entity: Record<string, unknown>) {
          let transformedValue = entity[propName];
          for (let i = 0; i < transformers.length; i += 1) {
            const transformer = transformers[i];
            if (typeof transformer.to === 'function') {
              transformedValue = transformer.to(transformedValue);
            }
          }

          if (transformedValue === undefined && optDefaultValue !== undefined) {
            return typeof optDefaultValue === 'function'
              ? optDefaultValue()
              : optDefaultValue;
          }

          return transformedValue;
        };
      },
    );
    console.debug(
      `[codestub][${parseResult.tableName}] ParseEntity constructor`,
      constructor,
    );

    Object.defineProperty(constructor, '__parsedEntityInfo', {
      value: parseResult,
      writable: false,
      enumerable: false,
      configurable: false,
    });
    Object.defineProperty(constructor, 'stmSql', {
      value: parseResult.upsertSql,
      writable: false,
      enumerable: false,
      configurable: false,
    });

    Object.defineProperty(constructor, 'getStatementSql', {
      value: function () {
        return parseResult.upsertSql;
      },
      writable: false,
      enumerable: false,
      configurable: false,
    });

    Object.defineProperty(constructor.prototype, 'getUpsertParams', {
      value: function (): Scalar[] {
        const params = new Array(upsertParamReaders.length);
        for (let i = 0; i < upsertParamReaders.length; i += 1) {
          params[i] = upsertParamReaders[i](this as Record<string, unknown>);
        }

        return params as Scalar[];
      },
      writable: false,
      enumerable: false,
      configurable: false,
    });

    Object.defineProperty(constructor.prototype, 'bindUpsertParams', {
      value: function (stm: any) {
        const params = this.getUpsertParams();

        stm.bindSync(params);
        return stm;
      },
      writable: false,
      enumerable: false,
      configurable: false,
    });

    ParsedMap.set(constructor, parseResult);
  };
}
