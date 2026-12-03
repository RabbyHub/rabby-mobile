import { zustandByMMKV } from '@/core/storage/mmkv';

export const stockHoursPreference = zustandByMMKV('@StockHoursScenarios', {
  enabled: false,
});
