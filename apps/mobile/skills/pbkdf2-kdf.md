---
name: rabby-pbkdf2-kdf
description: 新增或修改 apps/mobile 中用密码加密的数据（RNEncryptor、appEncryptorApi、keyring vault/booted、keychain 包装、云备份、预生成助记词）或 KDF 迭代次数时使用。新写入默认 600,000 次，不要手动指定；已有密文按自身元数据读取，覆盖时沿用原版本，不隐式升级。
---

# Rabby PBKDF2 / KDF 约定

完整背景见 `apps/mobile/src/devdocs/pbkdf2-iterations.md`，实现见
`apps/mobile/src/core/services/encryptor.ts`。

## 规则

1. **新写入用默认值，不手动指定 600k。** `DEFAULT_KDF_VERSION` 是 600,000 次。
   直接用 `appEncryptorApi` 或 `new RNEncryptor()`；不要传
   `keyDerivationOptions: DERIVATION_OPTIONS_OWASP2023`，也不要在业务代码里写
   `KDF_REGISTRY[KDF_VERSION_PBKDF2_600000]`。默认值以后再提高时，这些地方会自动跟上。
2. **只有需要固定 5k 时才显式指定。** 例如为了兼容旧数据必须按旧格式写，传
   `LEGACY_DERIVATION_OPTIONS`，并在旁边注释原因。
3. **存量不改。** 覆盖一份已有密文时用 `encryptInheriting(password, value, current)`
   沿用它自身的版本；keyring 的 `vault` / `booted` 用 `encryptKeyringState`（同一语义）。
   不要因为默认值变了就重写已有密文。
4. **读取永远按密文自身的元数据。** `decrypt` / `decryptWithDetail` 不依赖实例的写入
   版本。无元数据的旧密文固定按 5k 读取，不会再猜 600k；600k 密文必须带 `kdf` 元数据。
5. **自动升级默认关闭。** `isVaultUpdated` 只有在 `upgradeExistingVaults: true` 时才会
   要求升级。生产启动不开启它；需要迁移旧 vault 时走带备份与救援的专门流程（见
   RabbyHub/rabby-mobile#2483），不要直接打开这个开关。
6. **跨服务边界通过 serviceApi。** 业务代码和测试从 `@/core/serviceApi/appEncryptor`
   拿加密能力（`no-runtime-service-imports`）。测试需要 5k 数据时，可用
   `appEncryptorApi.encryptInheriting(password, value, '{}')`：无元数据信封按 5k 继承。

## 现状速查

| 数据                                          | 写入版本                                 | 覆盖已有数据时                                        |
| --------------------------------------------- | ---------------------------------------- | ----------------------------------------------------- |
| keyring `vault` / `booted`                    | 新钱包默认 600k                          | 沿用原版本；旧钱包不自动升级                          |
| 云备份文件                                    | 新文件默认 600k                          | 沿用原文件版本；读不出时按 5k（`encryptCloudBackup`） |
| 预生成助记词                                  | 默认 600k                                | 每次都是新数据                                        |
| keychain 包装（生物识别）                     | 默认 600k                                | 无沿用逻辑，任何重写都按默认值                        |
| Perps（`keyringService.encryptWithPassword`） | `@metamask/browser-passworder` 默认 900k | 不经过 `RNEncryptor`                                  |

## 兼容与性能

- 0.7.2 之前的 App 不认识 `kdf` 元数据，读不了 600k 密文：新云备份恢复失败、
  600k 的 keychain 包装导致生物识别解锁失败（需密码解锁）。
- Android 的 `react-native-aes-crypto` 用纯 Java 实现 PBKDF2，600k 可能达到秒级。
  把新数据放到热路径（启动、解锁、生物识别）前，先评估派生次数并在真机测量。

## 测试

- `src/core/services/encryptor.test.ts`：默认版本、显式 5k、`encryptInheriting`、
  升级策略、元数据兼容。
- `src/core/services/keyringVaultUpgrade.integration.test.ts`：生产默认 encryptor 不
  升级旧钱包；`upgradeExistingVaults: true` 的 verified upgrade 行为。
- `src/core/utils/cloudBackup.test.ts`：新备份 600k、覆盖时沿用原版本、恢复不回写。
