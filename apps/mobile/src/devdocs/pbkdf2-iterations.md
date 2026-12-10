# PBKDF2 新旧钱包共存

`RNEncryptor` 使用 PBKDF2-SHA256、256-bit 密钥和 AES-256-CBC。新写入默认使用
600,000 次；5,000 次与 600,000 次的密文长期共存，已有密文不会被自动迁移。

## 写入策略

默认版本由 `DEFAULT_KDF_VERSION` 决定，当前为 600,000 次（`20261022`）。
`new RNEncryptor()` 不需要也不应再显式传入 600,000 次；只有需要固定 5,000 次的
场景才显式传入 `LEGACY_DERIVATION_OPTIONS`。

- 新数据：`encrypt`、`encryptWithDetail` 使用实例版本，默认 600,000 次。预生成
  助记词、keychain 包装数据、新的云备份文件都属于这种情况。
- 覆盖已有密文：使用 `encryptInheriting(password, value, current)`，沿用被覆盖密文
  自身的版本，不隐式升级或降级；没有旧密文时使用实例版本。
- keychain 包装没有沿用逻辑：凡是重写 keychain 条目（开启生物识别、改密、切换
  认证方式的重写、密码解锁后的生物识别修复）都会按默认 600,000 次写入。

云备份只对增量生效，存量备份不做任何更改：

- 云端还没有该助记词的备份文件时，新文件使用默认 600,000 次并携带 `kdf` 元数据。
- 同一助记词再次备份会覆盖同名文件，此时沿用旧文件自身的参数：5,000 次的仍写
  5,000 次，600,000 次的仍写 600,000 次；旧文件读不出或参数无法识别时按 5,000 次
  写，保持改动前的行为。逻辑见 `encryptCloudBackup`。
- 恢复只按每个文件自身的元数据读取，不回写云端，也不升级旧备份。

keyring 的密码校验密文 `booted` 和 vault 通过 `encryptKeyringState` 写入：

- 当当前 Store 中既没有 vault 也没有 `booted` 时，视为新的本地钱包，使用
  600,000 次。全新创建和向空 App 导入助记词都属于这种情况。
- 已存在任一密文时，vault 与 `booted` 分别继承自身参数；仅在其中一种缺失时，
  才使用另一种的参数。混合参数的历史状态不会在改密时被统一升级或降级。
- 旧钱包添加账户、普通保存、重置或修改密码、重启后再次保存都继续使用
  5,000 次；新钱包经过相同操作继续使用 600,000 次。
- 只有旧 `booted` 的空钱包也属于旧钱包，不会在补建 vault 时升级为 600,000 次。
- 用户明确清除钱包数据后，如果两种密文都已不存在，之后创建的是新的本地钱包。

生产启动向 `KeyringService` 传入默认 `RNEncryptor`，写入目标是 600,000 次，但
`upgradeExistingVaults` 默认关闭，`isVaultUpdated` 对任何密文都返回 true，所以旧
vault 不会在 `submitPassword` 中自动升级。写入目标和自动升级是两件事：verified
upgrade 只在调用方显式传入 `upgradeExistingVaults: true` 并提供持久化边界时生效，
且永远不会把更高版本降级到较低目标。

## 密文与读取兼容

600,000 次密文在原来的 `cipher`、`iv`、`salt` 之外增加：

```json
{
  "keyMetadata": {
    "algorithm": "PBKDF2",
    "params": { "iterations": 600000 }
  }
}
```

- 同时缺少 `kdf` 和 `keyMetadata` 的旧密文固定按 5,000 次读取；密码校验失败后
  不再尝试 600,000 次。高迭代密文必须携带元数据，不支持无元数据的高迭代测试密文。
- 有元数据时继续兼容版本化的 `kdf` 和旧 `keyMetadata`，按声明的参数读取。
- `decrypt` 和 `decryptWithDetail` 读取密文自身参数，不依赖实例写入策略。
- 参数仅接受 PBKDF2 的 5,000 或 600,000 次。损坏、未知或过大的参数直接报错，
  不回退到另一组参数重试。
- 600,000 次导出密钥也保存 `keyMetadata`；缓存解密同时检查 salt 和派生参数，
  并继续跳过 PBKDF2。旧版不含元数据的导出密钥仍可用于旧密文。
- salt 编码、IV、摘要算法和 AES 模式保持原实现。

不包含本功能的旧 App 无法通过密码读取 600,000 次本地 vault。新旧参数共存解决的是
当前及后续版本中的升级与长期读取兼容，不代表可以把新 vault 直接回滚给旧 App。
0.7.2 之前的 App 不认识 `kdf` 元数据，固定按 5,000 次读取：无法恢复 600,000 次的
新云备份，也无法读取按 600,000 次写入的 keychain 包装数据（生物识别解锁失败，需改用
密码解锁），需要升级后再使用。

## 验证与性能边界

`encryptor.test.ts` 是单模块 unit 测试，在原生 AES 边界使用 Node crypto，覆盖固定
向量、新旧格式读取、新 keyring 的 600,000 次选择及既有密文参数继承。
`keyringVaultUpgrade.integration.test.ts` 组合真实 KeyringService、RNEncryptor、
ObservableStore 与持久化协调器，覆盖新钱包创建、添加账户、改密、重启，以及旧钱包和
旧空钱包保持 5,000 次。原生 AES 和 MMKV 在 Node 中被边界替身替代，这些测试不证明
原生持久化、App 回滚或设备耗时。

旧钱包 vault 的原生调用数量与迭代次数不变，没有额外的升级任务或后台迁移。默认改为
600,000 次后，新写入的数据在每次派生时都是 5,000 次的 120 倍工作量；Android 的
`react-native-aes-crypto` 使用纯 Java（BouncyCastle）实现 PBKDF2，影响更明显。
keychain 包装数据重写为 600,000 次后，每次生物识别解锁都会多一次 600,000 次派生。
正式发布前仍需在 iOS/Android 验证新钱包创建、密码与生物识别解锁、改密和云备份恢复，
并测量实际解锁耗时。
