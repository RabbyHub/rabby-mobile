---
name: mobile-mixpanel-analytics
description: When adding, changing, or reviewing Mixpanel product events in `apps/mobile`, send them through `track()` from `@/utils/analytics`, define each event and its properties in `AnalyticsEvents` first, keep the consent gate and the anonymous-only identity, and never send wallet addresses, hashes, amounts, or dapp URLs. GA screen views stay in `@/utils/analytics/ga4`.
---

# Mixpanel Analytics

Rabby Mobile reports product events to Mixpanel through a typed `track()`
entry point, the same shape the Rabby extension uses (RabbyHub/Rabby#4408).
Everything lives in `src/utils/analytics/`. GA keeps its screen views in
`ga4.ts` there, with its own event names; nothing here changes GA. Do not add another analytics SDK or bring back
festats/Matomo: #2278 removed them on purpose.

## Setup

| Detail         | Value                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------ |
| Entry point    | `track(event, props)` from `@/utils/analytics` (`src/utils/analytics/index.ts`)                                    |
| SDK client     | `mixpanel` in `src/utils/analytics/mixpanel.ts` (`mixpanel-react-native`, exact pin in `apps/mobile/package.json`) |
| Mode           | JavaScript mode (`useNative: false`). Native autolinking is off in `react-native.config.js`                        |
| Storage        | MMKV file `mmkv.mixpanel` (`MMKV_FILE_NAMES.MIXPANEL`)                                                             |
| Data residency | US: `https://api.mixpanel.com` (`MIXPANEL_SERVER_URL`)                                                             |
| Token          | `RABBY_MOBILE_MIXPANEL_TOKEN` from `@env`. Empty means Mixpanel is off                                             |
| Consent        | Required: every event checks `canTrackUserBehavior()`                                                              |
| Events         | `home_entry_clicked` (Home taps, and Perps card taps on the Ongoing tab as `screen_id: 'ongoing'`)                 |
|                | `perps_close_order_placed` (accepted Perps closes by `close_source`; only `home_card` and `ongoing_card` so far)   |

- Call sites import `track` from `@/utils/analytics`, never `mixpanel` from
  `@/utils/analytics/mixpanel` or `mixpanel-react-native` directly, so every event gets
  type-checked names and properties and the address redaction.
- The SDK loads lazily on the first allowed event, so builds without a token,
  and users who opted out, never load it.
- `@react-native-async-storage/async-storage` is not installed. Metro maps the
  SDK's fallback import to
  `src/utils/analytics/mixpanelAsyncStorageShim.js`.
- Every event carries `app_version`, `app_env` and `build_channel`, added by
  the client to each event. Don't move them to SDK super properties: the
  opt-out `reset()` clears those. The SDK adds `$os`, `$os_version`, and device
  make and model.
- Every event also carries `app_language`, the language Rabby shows: a code
  from `src/assets/locales/index.json`, such as `en-US` or `zh-CN`. It is read
  from i18next (`i18n.language`) when the event fires, and set after the
  caller's properties so a caller can't override it. The extension sends the
  same property with its own codes (`en`, `ja`; RabbyHub/Rabby#4442).
- Use a dev Mixpanel project for local and regression builds: put its token in
  `.env.local` (git-ignored) or the CI environment.

## Consent and identity

- New installs stay opted out until the user enables data analysis at
  password setup. Users can opt out in Settings at any time
  (`userBehaviorTrackingOptOut`).
- Opting out calls `syncMixpanelWithOptOut()` (from `PreferenceService` and the
  `startupCoreLoader` preference subscriber). It discards every queued event
  and resets a loaded client to a new anonymous ID, or clears the MMKV file if
  the SDK never loaded.
- Every upload checks `canTrackUserBehavior()` again: the SDK's
  `MixpanelNetwork.sendRequest` is wrapped before the client exists, and a
  batch sent while opted out is dropped. The wrapper also turns off the SDK's
  own retries inside one request, so a failed batch waits for the next flush
  and its consent check. `mixpanel.sdk.test.ts` covers this against the real
  SDK queue; keep it passing when upgrading `mixpanel-react-native`, whose
  internals the wrapper relies on (`src/types/mixpanel-react-native.d.ts`).
- There is no `identify()`, no People profiles, and no `alias()`. A wallet
  address is not a user ID. Hashing one still links all of a wallet's activity,
  so do not add identity without a product and privacy decision.
- Do not call the SDK's `optOutTracking()` / `optInTracking()`. In JavaScript
  mode, opting out keeps the queued events and stops the upload loop until the
  next launch.

## Adding an event

1. Add it to `AnalyticsEvents` in `src/utils/analytics/index.ts`, with a type
   for each property. Unknown events, and missing, misspelled or extra properties, then
   fail to compile.
2. Names are `snake_case`, object plus past-tense verb (`home_entry_clicked`).
   Properties are `snake_case`. Put what varies in a property, never in the
   event name.
3. Fire it where the action happens, once per user action, and only when the
   action does something.
4. No wallet or contract addresses, transaction hashes, amounts or balances,
   full dapp URLs or paths, seed or key material, or free text. `track()`
   redacts anything shaped like `0x` plus 40 or more hex digits, but that is a
   safety net, not permission. Prefer enums, numbers and booleans, and send
   numbers as numbers.
5. Omit a property that has no value. Never send `null`, `''`, `'unknown'`,
   or `0` as a placeholder.
6. Keep hot paths cheap: `track()` returns at once. Do not call it during
   render or inside loops.
7. Add a test, and check the event in Mixpanel Live View on the dev project
   before calling it done.
