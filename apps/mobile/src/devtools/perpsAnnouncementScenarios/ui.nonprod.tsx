import { AppBottomSheetModal } from '@/components';
import { AppSwitch2024 } from '@/components/customized/Switch2024';
import { Text } from '@/components/Typography';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { isNonPublicProductionEnv } from '@/constant';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import React, { useCallback, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  findPerpsAnnouncementScenario,
  PERPS_ANNOUNCEMENT_SCENARIOS,
  type PerpsAnnouncementScenarioContext,
} from './scenarios.nonprod';
import {
  getPerpsAnnouncementScenarioContext,
  perpsAnnouncementScenarioSetting,
  refetchPerpsAnnouncementScenario,
  resetPerpsAnnouncementDismissals,
  updatePerpsAnnouncementScenarioSetting,
} from './source.nonprod';

const SWITCH_LABEL =
  '用本地场景模拟 hyperliquid_events / Mock hyperliquid_events with local scenarios';

/** Regression Switches row: turns the scenario picker on Perps pages on. */
export function PerpsAnnouncementScenarioSwitch() {
  const { styles } = useTheme2024({ getStyle });
  const enabled = perpsAnnouncementScenarioSetting(state => state.enabled);

  if (!isNonPublicProductionEnv) {
    return null;
  }

  return (
    <View style={styles.switchSection}>
      <Text style={styles.switchTitle}>
        Perps 公告测试场景 / Perps Announcement Scenarios
      </Text>
      <View style={styles.switchRow}>
        <AppSwitch2024
          accessibilityLabel={SWITCH_LABEL}
          value={enabled}
          onValueChange={value => {
            updatePerpsAnnouncementScenarioSetting({ enabled: value });
          }}
        />
        <Text style={styles.switchLabel}>{SWITCH_LABEL}</Text>
      </View>
      <Text style={styles.meta}>
        {
          '开启后，Simple 和 Pro 页面左侧会出现「公告模拟」入口，用于选择场景；所选场景同样作用于交易对详情页。仅测试包生效，生产包始终使用后端数据。\nWhen on, Simple and Pro show an "Announcement mock" tab on the left edge to pick a scenario; the chosen scenario also applies to Market Detail. Test builds only; production always uses the backend.'
        }
      </Text>
    </View>
  );
}

const describeContext = (ctx: PerpsAnnouncementScenarioContext) =>
  [
    ctx.heldCoins.length
      ? `持仓 / Held: ${ctx.heldCoins.join(', ')}`
      : '持仓 / Held: 无，仅持仓可见的场景不会显示 / none (holder-only scenarios stay hidden)',
    `HIP-3: ${ctx.hip3Coin ?? '无 / none listed'}`,
  ].join('\n');

/** Left-edge tab on Perps pages that opens the scenario list. */
export function PerpsAnnouncementScenarioPicker() {
  const { colors2024, isLight, styles } = useTheme2024({ getStyle });
  const { bottom } = useSafeAreaInsets();
  const modalRef = useRef<AppBottomSheetModal>(null);
  const enabled = perpsAnnouncementScenarioSetting(state => state.enabled);
  const scenarioId = perpsAnnouncementScenarioSetting(
    state => state.scenarioId,
  );
  const [context, setContext] = useState<string>('');

  const open = useCallback(() => {
    setContext(describeContext(getPerpsAnnouncementScenarioContext()));
    modalRef.current?.present();
  }, []);

  const select = useCallback((id: string) => {
    modalRef.current?.close();
    updatePerpsAnnouncementScenarioSetting({ scenarioId: id });
  }, []);

  if (!isNonPublicProductionEnv || !enabled) {
    return null;
  }

  const current = findPerpsAnnouncementScenario(scenarioId);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={open}
        style={styles.tab}
        testID="perps-announcement-scenario-tab">
        <Text numberOfLines={1} style={styles.tabText}>
          公告模拟 / Announcement mock: {current?.label ?? scenarioId}
        </Text>
      </Pressable>
      <AppBottomSheetModal
        ref={modalRef}
        snapPoints={['80%']}
        {...makeBottomSheetProps({
          colors: colors2024,
          linearGradientType: isLight ? 'bg0' : 'bg1',
        })}>
        <BottomSheetScrollView
          contentContainerStyle={[
            styles.sheet,
            { paddingBottom: bottom + 24 },
          ]}>
          <Text style={styles.sheetTitle}>
            Perps 公告测试场景 / Perps Announcement Scenarios
          </Text>
          <Text style={styles.meta}>{context}</Text>
          <View style={styles.actions}>
            <SheetAction
              label="重新拉取 / Refetch"
              onPress={() => {
                modalRef.current?.close();
                refetchPerpsAnnouncementScenario();
              }}
            />
            <SheetAction
              label="重置已关闭 / Reset dismissed"
              onPress={() => {
                modalRef.current?.close();
                resetPerpsAnnouncementDismissals();
              }}
            />
            <SheetAction
              label="关闭模拟 / Turn off"
              onPress={() => {
                modalRef.current?.close();
                updatePerpsAnnouncementScenarioSetting({ enabled: false });
              }}
            />
          </View>
          {PERPS_ANNOUNCEMENT_SCENARIOS.map((scenario, index) => {
            const selected = scenario.id === scenarioId;
            const showGroup =
              PERPS_ANNOUNCEMENT_SCENARIOS[index - 1]?.group !== scenario.group;
            return (
              <React.Fragment key={scenario.id}>
                {showGroup ? (
                  <Text style={styles.group}>{scenario.group}</Text>
                ) : null}
                <Pressable
                  onPress={() => select(scenario.id)}
                  style={[styles.row, selected && styles.rowSelected]}
                  testID={`perps-announcement-scenario-${scenario.id}`}>
                  <Text style={styles.rowLabel}>
                    {selected ? '✓ ' : ''}
                    {scenario.label}
                  </Text>
                  <Text style={styles.rowExpect}>{scenario.expect}</Text>
                </Pressable>
              </React.Fragment>
            );
          })}
        </BottomSheetScrollView>
      </AppBottomSheetModal>
    </>
  );
}

function SheetAction({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { styles } = useTheme2024({ getStyle });
  return (
    <Pressable onPress={onPress} style={styles.action}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  switchSection: {
    gap: 8,
    width: '100%',
  },
  switchTitle: {
    color: colors2024['neutral-title-1'],
    fontSize: 20,
    fontWeight: '700',
  },
  switchRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  switchLabel: {
    color: colors2024['neutral-title-1'],
    flex: 1,
    fontSize: 14,
  },
  meta: {
    color: colors2024['neutral-foot'],
    fontSize: 12,
    lineHeight: 18,
  },
  tab: {
    backgroundColor: colors2024['brand-default'],
    borderBottomRightRadius: 8,
    borderTopRightRadius: 8,
    left: 0,
    maxWidth: 180,
    opacity: 0.85,
    paddingHorizontal: 8,
    paddingVertical: 6,
    position: 'absolute',
    top: '45%',
    zIndex: 100,
  },
  tabText: {
    color: colors2024['neutral-InvertHighlight'],
    fontSize: 11,
    fontWeight: '700',
  },
  sheet: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  sheetTitle: {
    color: colors2024['neutral-title-1'],
    fontSize: 18,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 4,
  },
  action: {
    backgroundColor: colors2024['brand-light-1'],
    borderRadius: 8,
    flex: 1,
    paddingVertical: 10,
  },
  actionText: {
    color: colors2024['brand-default'],
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  group: {
    color: colors2024['brand-default'],
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
    textTransform: 'uppercase',
  },
  row: {
    backgroundColor: colors2024['neutral-bg-2'],
    borderColor: colors2024['neutral-line'],
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
  rowSelected: {
    borderColor: colors2024['brand-default'],
  },
  rowLabel: {
    color: colors2024['neutral-title-1'],
    fontSize: 14,
    fontWeight: '700',
  },
  rowExpect: {
    color: colors2024['neutral-body'],
    fontSize: 12,
    lineHeight: 17,
  },
}));
