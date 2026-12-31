---
name: rabby-tx-scope
description: Rabby 内置功能发起交易时必须声明交易所属模块（scope）。新增或修改 apps/mobile 中发起交易的入口（sendTransaction、MiniSign、SignTx 内部请求、txNonceSequencer 的 nonce 预设）、交易的 ga，或 PRE_EXEC_SCOPE 时使用；dapp 请求不声明 scope。
---

# Rabby 交易模块声明（scope）

## 为什么必须声明

一笔内置交易属于哪个模块，决定了两件事：

1. **推荐 nonce**：从链上 nonce 开始，排在所有已完成的本地交易和同模块的全部 pending 交易之后（`core/apis/scopedNonce.ts`）。其他模块和 dapp 的 pending 交易只在发出后 10 分钟内（`RECENT_PENDING_TX_MS`）计入，且 nonce 必须连续；超时的不会再拖住它。Tempo 链上带 `nonceKey` 的交易另有独立的 nonce 序列，不计入。
2. **预执行回放**：签名页预执行时只回放同模块的 pending 交易（`apisTransactionHistory.getPendingTxs`）。例如 Swap 会回放排在它前面的 approve，但不会回放一笔 pending 的 Send。

没有 scope 的交易只能按“其他来源”计入，超过 10 分钟就不会被同模块的后续交易认出来，预执行也不会回放它。该模块再发一笔时，就会和还在 pending 的前一笔用同一个 nonce，导致第二笔失败或把第一笔替换掉（QA 1515：Swap pending 时取报价，第一笔上链后提交报 invalid nonce）。

scope 的唯一来源是 `utils/preExecScope.ts` 的 `resolvePreExecScope(ga)`。交易历史会把发起时的 `ga` 记在 `$ctx.ga` 上，之后其他交易判断“是不是同模块”时，读的就是这里。

## 规则

1. **每个内置模块发起的交易都带一个能解析出 scope 的 `ga`。**

   - 在 `PRE_EXEC_SCOPE` 里找到所属模块。`ga.source` / `ga.category` 已经能唯一对应到这个模块时，沿用现有映射即可，例如 `{ category: 'Swap', source: 'swap' }`。
   - `source` 被多个模块共用（如 `memecoin`）、表达不出模块（如 Lending 的各个操作），或者想让意图更明确时，显式写 `ga.preExecScope: PRE_EXEC_SCOPE.Xxx`。这个字段优先级最高。参考 `Lending/utils/constant.ts` 的 `LENDING_TX_GA`、GasAccount 的 `GAS_ACCOUNT_TOP_UP_GA`、ConvertDust 的 `CONVERT_DUST_TX_GA` 和 MemeCoin 的 `MEME_COIN_TX_GA`。
   - 同一个模块的所有交易入口（approve、主交易、重试、降级到 SignTx 的路径）用同一套 `ga`，不要只给主交易加。

2. **`ga` 要一路传到签名入口。**

   - `sendTransaction` / `sendTransactionByMiniSignV2`：传 `ga`。
   - MiniSign（`useMiniApproval`、MiniSignV2 `config.ga`）：传 `ga`。
   - 打开 SignTx 的内部请求：`$ctx: { ga }`，origin 必须是 `INTERNAL_REQUEST_ORIGIN`。
   - 只在 UI 层埋点、但没传给签名入口的 `ga`，不算声明。构造交易时（`isBuild`）传给 `buildDexSwap` / `approveToken` 等函数的 `ga` 也不算：返回的只是交易对象，签名时还要另外传。
   - 用 MiniSign 的 `prefetch` 时，`prefetch` 和 `openDirect` 都要带 `ga`：签名器按交易指纹复用 prefetch 的预执行结果。

3. **业务端预设 nonce 时，传同一个 scope。**

   - `createTxNonceSequencer`、`sendTxsWithPresetNonce`、`createSentTxNonceFloor` 都接收 `scope`，值必须等于这批交易的 `resolvePreExecScope(ga)`。推荐直接写 `scope: resolvePreExecScope(ga)` 或同一个 `PRE_EXEC_SCOPE.Xxx` 常量，不要两处各写一份字面量。
   - 不传 scope 时，预设 nonce 不计入同模块超过 10 分钟的 pending 交易。这时它会和那些交易撞 nonce，而签名页会原样签预设的 nonce（`hasPresetNonce`），不会再纠正。
   - 一个模块内部即使既有 swap 也有 bridge（如 MemeCoin 的腿），也按模块用一个 scope，不要拆成 Swap / Bridge：同链上后一条腿的预执行需要回放前一条还 pending 的腿。

4. **新模块先登记 scope。**

   - 在 `PRE_EXEC_SCOPE` 加一项。如果 `ga.source` / `ga.category` 稳定且只属于这个模块，可以同时补 `SCOPE_BY_SOURCE` / `SCOPE_BY_CATEGORY`；否则用显式的 `ga.preExecScope`。
   - 在 `utils/preExecScope.test.ts` 加用例，断言这个模块真实使用的 `ga` 能解析出它。
   - 不要为了“蹭”别的模块的排队效果，借用别的模块的 scope。两个模块共用 scope，会让一方陈旧的 pending 交易把另一方也卡住。做法类似的模块也各用各的，例如 ConvertDust 底层是 swap，但用自己的 `convertDust`，不用 `swap`。

5. **dapp 请求不声明 scope。** 非 `INTERNAL_REQUEST_ORIGIN` 的请求，它的 `$ctx` 来自 dapp 自己，`isInternalTxGroupOfScope` 会忽略。不要在代理 dapp 交易的路径上设置 `preExecScope`。

6. **加速 / 取消保持 `'all'`。** SignTx 对加速和取消交易回放所有本地 pending 交易，这和模块无关，不要改成按模块回放。nonce 已在链上被用掉的除外（`isNonceUsed`）：占用它的交易已经在链上状态里，任何 scope 都不回放。

## 取舍（已与产品确认）

- 不同模块（或 dapp）在前一笔发出 10 分钟内发交易，会排在它后面。前一笔超过 10 分钟仍 pending 时，会复用它的 nonce：gas 更高就替换前一笔，否则广播时报 `replacement underpriced`。
- 一笔被丢弃的 pending 交易最多卡住其他模块和 dapp 10 分钟；它自己的模块会一直被卡住，直到用户加速、取消或清空交易历史。
- 这条时间规则只影响推荐 nonce，不影响预执行回放：`getPendingTxs` 仍只回放同模块的 pending 交易，dapp 交易不回放。

## 自查清单

- [ ] 新增或修改的每个交易入口都传了 `ga`，并且 `resolvePreExecScope(ga)` 不为 `null`。
- [ ] approve、主交易、重试、SignTx 降级路径的 `ga` 一致。
- [ ] 预设 nonce 的 helper 传的 `scope` 与 `ga` 解析结果一致。
- [ ] 新模块已加入 `PRE_EXEC_SCOPE`，并在 `preExecScope.test.ts` 有用例。
- [ ] 没有给 dapp 请求设置 scope。

## 相关文件

- `src/utils/preExecScope.ts`：`PRE_EXEC_SCOPE`、`resolvePreExecScope`
- `src/core/apis/scopedNonce.ts`：`isInternalTxGroupOfScope`、`getNextLocalNonce`
- `src/core/apis/recommendNonce.ts`、`src/components/Approval/components/SignTx/calc.ts`：带 `scope` 的 `getRecommendNonce`
- `src/core/apis/transactionHistory.ts`：`getPendingTxs({ scope })`
- `src/utils/txNonceSequencer.ts`：`createTxNonceSequencer`、`sendTxsWithPresetNonce`、`createSentTxNonceFloor`
- `src/utils/sendTransaction.ts`：`sendTransaction`、`sendTransactionByMiniSignV2`
