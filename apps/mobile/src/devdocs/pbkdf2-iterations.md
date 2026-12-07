# 钱包 PBKDF2 升级与只读救援

本地 keyring 使用 PBKDF2-SHA256、32 字节 Hex 密钥和 AES-256-CBC。`DEFAULT_KDF_VERSION`
为 600,000 次：新钱包、`appEncryptorApi`（keychain 包装、预生成助记词）和新建的云备份
都按默认值写入，代码中不需要手动指定 600k。已有钱包的普通保存沿用每份密文的参数。
覆盖已有云备份文件时沿用原文件的版本（`encryptCloudBackup` → `encryptInheriting`），
原文件无法读取时按 5,000 次写入，恢复备份不会回写。

## 密文格式

`vault`、`booted` 和已版本化的导出密钥使用下列 KDF 元数据。5,000 次密文使用
`version: "original"` 和 `iterations: 5000`。

```json
{
  "kdf": {
    "version": "20261022",
    "algorithm": "PBKDF2",
    "hash": "sha256",
    "iterations": 600000
  }
}
```

旧 `keyMetadata.params.iterations` 可映射到已注册的 5,000 或 600,000 次参数。
两种元数据同时存在时必须一致。没有元数据的原始密文固定使用 5,000 次。读取遇到
未知版本、冲突或不受支持的迭代次数会停止。有效的 cached key 校验盐和 KDF 版本后
直接解密，跳过 PBKDF2。

Android 600,000 次优先调用异步 QuickCrypto PBKDF2。React Native 向 Android Java 模块
传字符串时会在 NUL 处截断，QuickCrypto 会保留完整字节。旧架构 QuickCrypto 的 Buffer
转换还可能丢掉末尾连续未配对高代理项中的最后一个。密码或盐含 NUL 或未配对代理项时，
读写都直接使用原生 AES 模块的 Java 派生，沿用原始字符串和 600,000 次参数。合法的
代理项对（如 emoji）可以走 QuickCrypto。模块加载或派生失败时，也使用同一参数回退到
Java。Android 5,000 次和 iOS 继续使用原生 AES 模块。两条派生路径共用原有 AES
加解密和密钥格式。

## 验密后的提交

生产 keyring 会在从 `mmkv.keyring` 安全加载的进程中，于锁定钱包成功验密后检查
`vault` 和 `booted`。已达到目标的密文保持原样。有效会话冷启动、有效 cached key、
本次启动从 `mmkv.default` 搬迁或从 checkpoint 恢复均跳过自动升级。

升级先验证候选的密码解密、明文和 exported key，再在独立的加密 MMKV 实例
`mmkv.keyring.kdfBackup` 写入并回读 `snapshot:<id>` 和 `candidate:<id>`。快照保存
旧主记录的完整原文、密码来源和两份记录的 SHA-256 摘要。候选保留原记录的扩展字段，
并把 600k 密文及 `kdfBackupId` 一起提交到原 `mmkv.keyring` 的 `keyringState`。
回读确认后发布运行时状态并更新 cached key。

- 回读为已验证候选时，快照即为正式备份。`confirmedBackupId` 仅在缺失时补写。之后普通
  保存仍携带原 ID，同一钱包冷启动验密后可补写中断的确认。确认成功后可移除候选暂存。
- 回读为原记录时，升级未提交，继续使用 5k 钱包。本进程结束本次尝试，下一次符合
  条件的冷启动从最新主记录重试。`aborted:<id>` 记录已确认未提交的证据。
- 回读无法确定时，暂存保留并暂停钱包保存。导入和改密在更改钱包前提示失败。
- 验密并提交 600k 主记录后，缺失的公开账户信息可在 runtime 完整恢复后补写一次。
  补写使用同一提交协调器，保留密文、备份 ID 和结构扩展字段。

正式快照和确认 ID 永久保留。清空、重置和替换整份钱包解除主记录中的历史关联。
`mmkv.keyring.checkpoint` 仍随日常主记录保存滚动更新。独立备份排除在诊断归档和
iOS 云备份之外。

## 只读救援

在 GetStarted 或 Unlock 的左上角连续点击十次进入。页面先展示可用快照的状态和创建
时间。主记录缺失或损坏时，可独立定位确认过的历史快照。确认 ID 缺失且主记录不可用时，也可
选择通过完整性检查的暂存快照。主记录缺失后，启动流程创建的空白内置密码标记不会挡住
上述独立快照。明确清空或替换钱包后，救援入口隐藏旧钱包历史记录。

快照按创建时的密码来源认证。自定义密码需要当时的钱包密码。自动生成或内置密码需要
新的系统认证。来源未知时可尝试快照密码，或在设备支持时经过系统认证读取设备凭据。
所有路径都必须成功解密所选的快照。认证后可按项查看助记词和独立导入的私钥。退出页面
或切后台会清除本次会话的明文，重新进入需要重新认证。救援全程只读，普通钱包会话保持
原样。

## 验证与性能

`encryptor.test.ts` 验证两条原生派生路径的调用契约、固定向量和 Unicode。
`keyringVaultUpgrade.integration.test.ts` 组合真实 keyring 服务、加密适配器、
ObservableStore 和持久化协调器，在 Node 中替代原生密码学和 MMKV 边界。
覆盖安装、强制停止、Keychain 和耗时应使用实际 Hermes/native 包验证。

升级属于解锁敏感路径。诊断仅记录 KDF 版本、派生实现、阶段、耗时和结果类别。

0.7.2 之前的版本不认识 `kdf` 元数据：回滚后 600k 云备份无法恢复，600k 的 keychain
包装会让生物识别解锁失败，需要改用密码解锁。
