import React from 'react';
import { View } from 'react-native';
import { AppSwitch2024 } from '@/components/customized/Switch2024';
import { Text } from '@/components/Typography';
import { stockHoursPreference } from './preference.regression';

export function StockHoursSetting() {
  const enabled = stockHoursPreference(state => state.enabled);
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        alignItems: 'center',
        paddingVertical: 12,
      }}>
      <AppSwitch2024
        accessibilityLabel="股票交易时间场景"
        value={enabled}
        onValueChange={value =>
          stockHoursPreference.setState({ enabled: value })
        }
      />
      <Text>股票交易时间场景</Text>
    </View>
  );
}
