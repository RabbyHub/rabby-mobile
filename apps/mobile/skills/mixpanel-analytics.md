---
name: mobile-mixpanel-analytics
description: When adding, changing, or reviewing product analytics events in `apps/mobile`, send them through `@/utils/mixpanel` (`trackMixpanelEvent`), add each event to its typed tracking plan, and keep the consent gate and the anonymous-only identity. Never send wallet addresses, hashes, amounts, or dapp origins.
---

# Mixpanel Analytics

Product events in Rabby Mobile go to Mixpanel. Firebase Analytics stays only
for GA screen views (`src/utils/analytics.ts`). Do not add another analytics
SDK or bring back festats/Matomo: #2278 removed them on purpose.

## Setup

| Detail         | Value                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------- |
| SDK            | `mixpanel-react-native` (exact pin in `apps/mobile/package.json`)                           |
| Mode           | JavaScript mode (`useNative: false`). Native autolinking is off in `react-native.config.js` |
| Storage        | MMKV file `mmkv.mixpanel` (`MMKV_FILE_NAMES.MIXPANEL`)                                      |
| Data residency | US: `https://api.mixpanel.com` (`MIXPANEL_SERVER_URL`)                                      |
| Token          | `RABBY_MOBILE_MIXPANEL_TOKEN` from `@env`. Empty means Mixpanel is off                      |
| CDP            | none                                                                                        |
| Consent        | required: everything is gated by `canTrackUserBehavior()`                                   |

- The only client lives in `src/utils/mixpanel.ts`. Feature code imports
  `trackMixpanelEvent`, never `mixpanel-react-native`.
- The SDK loads lazily on the first allowed event, so builds without a token,
  and users who opted out, never load it.
- `@react-native-async-storage/async-storage` is not installed. Metro maps the
  SDK's fallback import to `src/utils/mixpanelAsyncStorageShim.js`.
- Use a dev Mixpanel project for local and regression builds: put its token in
  `.env.local` (git-ignored) or the CI environment. Every event carries the
  `app_env` and `build_channel` super properties.

## Consent and identity

- New installs stay opted out until the user enables data analysis at
  password setup. Users can opt out in Settings at any time
  (`userBehaviorTrackingOptOut`).
- Opting out calls `syncMixpanelWithOptOut()` (from `PreferenceService` and the
  `startupCoreLoader` preference subscriber). It resets a loaded client to a
  new anonymous ID, or clears the MMKV file if the SDK never loaded.
- There is no `identify()`, no People profiles, and no `alias()`. A wallet
  address is not a user ID. Hashing one still links all of a wallet's activity,
  so do not add identity without a product and privacy decision.
- Do not call the SDK's `optOutTracking()` / `optInTracking()`. In JavaScript
  mode, opting out stops the upload loop until the next launch.

## Tracking plan

Events and properties are typed in `MixpanelEventProperties`
(`src/utils/mixpanel.ts`). Add new events there first.

| Event                   | Trigger                                                                                                     | Properties                                                                                                                                                                                                  | Where                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `screen_viewed`         | A navigation route becomes current                                                                          | `screen_name`                                                                                                                                                                                               | `src/utils/analytics.ts` (`analytics.logScreenView`, called from `AppNavigation.tsx`)                          |
| `wallet_added`          | The import success screen opens for created or imported addresses; extension sync sends one per wallet type | `wallet_type` (keyring type), `address_count`                                                                                                                                                               | `src/screens/Address/ImportSuccessScreen2024.tsx`, `src/screens/SyncExtension/SyncExtensionPasswordScreen.tsx` |
| `transaction_submitted` | A signed transaction is broadcast, or accepted by Rabby's push service                                      | `source` (`rabby` / `dapp`), `feature` (built-in only, from `resolvePreExecScope`), `chain_id`, `wallet_type`, `gas_payment` (`native` / `gas_account` / `gasless`), `kind` (`new` / `speed_up` / `cancel`) | `src/core/controllers/provider.ts` (`onTransactionCreated`)                                                    |

Super properties on every event: `app_version`, `app_env`, `build_channel`.
The SDK adds `$os`, `$os_version`, and device make and model.

Not covered: Safe (Gnosis) transactions return before broadcast, so a Safe
proposal sends no `transaction_submitted`.

## Rules for new events

1. Names are `snake_case`, past-tense verb plus noun; properties are
   `snake_case`; booleans start with `is_`. Never build a name at runtime.
2. Fire after the action succeeds, at the place that knows it happened
   (a broadcast, a persisted write), not on a button press.
3. No wallet or contract addresses, transaction hashes, amounts or balances,
   dapp origins or URLs, seed or key material, or free text. Prefer enums,
   numbers, and booleans. Send numbers as numbers.
4. Omit a property that has no value. Never send `null`, `''`, `'unknown'`,
   or `0` as a placeholder.
5. Dapp transactions never get a `feature`: their `$ctx` comes from the dapp.
6. Keep hot paths cheap: `trackMixpanelEvent` returns at once, and the SDK
   loads lazily. Do not call it in render or inside loops.
7. Update the table above, add a test, and check the event in Mixpanel Live
   View on a dev project before calling it done.
