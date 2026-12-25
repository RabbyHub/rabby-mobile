import { RcInfo } from '@/assets/icons/settings';
import { Tip } from '@/components/Tip';
import { Text } from '@/components/Typography';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { AppSwitch2024 } from '@/components/customized/Switch2024';
import { FooterButtonGroup } from '@/components2024/FooterButtonGroup';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { toast } from '@/components2024/Toast';
import { useTheme2024 } from '@/hooks/theme';
import {
  getNetworkProxyConfig,
  saveNetworkProxyConfig,
} from '@/store/networkProxy';
import {
  NETWORK_PROXY_LINK_TYPES,
  cloneNetworkProxyConfig,
  createNetworkProxyRule,
  validateNetworkProxyConfig,
  type NetworkProxyConfig,
  type NetworkProxyLinkType,
  type NetworkProxyProtocol,
} from '@/store/networkProxyConfig';
import { createGetStyles2024 } from '@/utils/styles';
import {
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import { useMemoizedFn } from 'ahooks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type DraftConfig = Omit<NetworkProxyConfig, 'port'> & {
  port: string;
};

const PROTOCOL_OPTIONS: {
  key: NetworkProxyProtocol;
  label: string;
}[] = [
  { key: 'http', label: 'HTTP' },
  { key: 'socks5', label: 'SOCKS5' },
];

const PROXY_INFO =
  'Applies to React Native HTTP/WebSocket requests and Android OkHttp clients. Not covered: WebView, Firebase/push, RNFS/native downloaders, and third-party SDKs with their own network stack. IPv6 and proxy authentication are not supported in this version.';

function toDraft(config: NetworkProxyConfig): DraftConfig {
  return {
    ...cloneNetworkProxyConfig(config),
    port: String(config.port),
  };
}

function TogglePill({
  label,
  selected,
  onPress,
  style,
  selectedStyle,
  textStyle,
  selectedTextStyle,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  selectedStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  selectedTextStyle?: StyleProp<TextStyle>;
  testID?: string;
}) {
  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      activeOpacity={0.75}
      onPress={onPress}
      style={[
        stylesStatic.pill,
        style,
        selected && [stylesStatic.pillSelected, selectedStyle],
      ]}>
      <Text
        numberOfLines={1}
        style={[
          stylesStatic.pillText,
          textStyle,
          selected && [stylesStatic.pillTextSelected, selectedTextStyle],
        ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const stylesStatic = {
  pill: {
    flex: 1,
    minHeight: 34,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderCurve: 'continuous' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  pillSelected: {},
  pillText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '600' as const,
  },
  pillTextSelected: {},
};

export function NetworkProxyRulesContent({
  onDone,
  onCancel,
  showHeader = false,
}: {
  onDone?: () => void;
  onCancel?: () => void;
  showHeader?: boolean;
} = {}) {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<DraftConfig>(() =>
    toDraft(getNetworkProxyConfig()),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(toDraft(getNetworkProxyConfig()));
    setError(null);
  }, []);

  const footerStyle = useMemo(
    () => [styles.footer, { paddingBottom: Math.max(20, insets.bottom + 8) }],
    [insets.bottom, styles.footer],
  );

  const updateDraft = useMemoizedFn(
    (updater: (prev: DraftConfig) => DraftConfig) => {
      setDraft(prev => updater(prev));
    },
  );

  const handleAddRule = useMemoizedFn(() => {
    setError(null);
    updateDraft(prev => ({
      ...prev,
      rules: [...prev.rules, createNetworkProxyRule()],
    }));
  });

  const handleRemoveRule = useMemoizedFn((ruleId: string) => {
    setError(null);
    updateDraft(prev => ({
      ...prev,
      rules: prev.rules.filter(rule => rule.id !== ruleId),
    }));
  });

  const handleRuleChange = useMemoizedFn(
    (
      ruleId: string,
      updater: (
        rule: DraftConfig['rules'][number],
      ) => DraftConfig['rules'][number],
    ) => {
      updateDraft(prev => ({
        ...prev,
        rules: prev.rules.map(rule =>
          rule.id === ruleId ? updater(rule) : rule,
        ),
      }));
    },
  );

  const handleToggleLinkType = useMemoizedFn(
    (ruleId: string, linkType: NetworkProxyLinkType) => {
      handleRuleChange(ruleId, rule => {
        const selected = new Set(rule.linkTypes);
        if (selected.has(linkType)) {
          selected.delete(linkType);
        } else {
          selected.add(linkType);
        }
        return {
          ...rule,
          linkTypes: NETWORK_PROXY_LINK_TYPES.filter(type =>
            selected.has(type),
          ),
        };
      });
    },
  );

  const handleSave = useMemoizedFn(async () => {
    if (saving) {
      return;
    }
    setError(null);

    const validation = validateNetworkProxyConfig({
      ...draft,
      port: draft.port.trim(),
    });
    if (!validation.valid || !validation.config) {
      setError(validation.errors.join('\n'));
      return;
    }

    setSaving(true);
    Keyboard.dismiss();
    const result = await saveNetworkProxyConfig(validation.config);
    setSaving(false);

    if (!result.ok) {
      setError(result.errors.join('\n'));
      return;
    }

    if (result.closedWebSockets > 0) {
      toast.info(
        `Proxy settings applied. Closed ${
          result.closedWebSockets
        } active WebSocket connection${
          result.closedWebSockets === 1 ? '' : 's'
        }.`,
        { duration: 4000 },
      );
    } else if (!result.applied) {
      toast.error('Saved, but native proxy rules could not be applied.');
    } else {
      toast.success('Saved');
    }
    onDone?.();
  });

  const handleClose = useMemoizedFn(() => {
    Keyboard.dismiss();
    onCancel?.();
  });

  return (
    <View style={styles.container}>
      {showHeader ? (
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Network Proxy Rules</Text>
            <Tip
              placement="bottom"
              content={PROXY_INFO}
              contentTextStyle={styles.tipText}>
              <View style={styles.infoButton}>
                <RcInfo width={18} height={18} />
              </View>
            </Tip>
          </View>
          <Text style={styles.subtitle}>
            Non-production only. Saved rules apply immediately.
          </Text>
        </View>
      ) : null}

      <BottomSheetScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}>
        {showHeader ? null : (
          <View style={styles.inlineIntro}>
            <Text style={styles.inlineIntroText}>
              Non-production only. Saved rules apply immediately.
            </Text>
            <Tip
              placement="bottom"
              content={PROXY_INFO}
              contentTextStyle={styles.tipText}>
              <View style={styles.infoButton}>
                <RcInfo width={18} height={18} />
              </View>
            </Tip>
          </View>
        )}
        <View style={styles.sectionCard}>
          <View style={styles.rowBetween}>
            <View style={styles.flex1}>
              <Text style={styles.sectionTitle}>Enable proxy rules</Text>
              <Text style={styles.helper}>
                When off, all requests keep the app&apos;s existing network
                behavior.
              </Text>
            </View>
            <AppSwitch2024
              value={draft.enabled}
              onValueChange={enabled => {
                setError(null);
                updateDraft(prev => ({ ...prev, enabled }));
              }}
            />
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Proxy endpoint</Text>
          <Text style={styles.helper}>
            Used for all requests routed through the proxy.
          </Text>

          <Text style={styles.fieldLabel}>Protocol</Text>
          <View style={styles.pillRow}>
            {PROTOCOL_OPTIONS.map(option => (
              <TogglePill
                key={option.key}
                label={option.label}
                selected={draft.protocol === option.key}
                onPress={() => {
                  setError(null);
                  updateDraft(prev => ({
                    ...prev,
                    protocol: option.key,
                  }));
                }}
                style={styles.pill}
                selectedStyle={styles.pillSelected}
                textStyle={styles.pillText}
                selectedTextStyle={styles.pillTextSelected}
                testID={`network-proxy-protocol-${option.key}`}
              />
            ))}
          </View>

          <Text style={styles.fieldLabel}>Host / Port</Text>
          <View style={styles.endpointRow}>
            <BottomSheetTextInput
              testID="network-proxy-host-input"
              style={[styles.input, styles.hostInput]}
              value={draft.host}
              onChangeText={host => {
                setError(null);
                updateDraft(prev => ({ ...prev, host }));
              }}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="127.0.0.1"
              placeholderTextColor={colors2024['neutral-foot']}
            />
            <BottomSheetTextInput
              testID="network-proxy-port-input"
              style={[styles.input, styles.portInput]}
              value={draft.port}
              onChangeText={port => {
                setError(null);
                updateDraft(prev => ({ ...prev, port }));
              }}
              keyboardType="number-pad"
              maxLength={5}
              placeholder="7890"
              placeholderTextColor={colors2024['neutral-foot']}
            />
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Unmatched domains</Text>
          <Text style={styles.helper}>
            Applies to requests that do not match any rule, including newly seen
            domains.
          </Text>
          <View style={[styles.pillRow, styles.defaultRouteRow]}>
            <TogglePill
              label="Use proxy"
              selected={draft.defaultUseProxy}
              onPress={() => {
                setError(null);
                updateDraft(prev => ({
                  ...prev,
                  defaultUseProxy: true,
                }));
              }}
              style={styles.pill}
              selectedStyle={styles.pillSelected}
              textStyle={styles.pillText}
              selectedTextStyle={styles.pillTextSelected}
              testID="network-proxy-default-proxy"
            />
            <TogglePill
              label="Direct"
              selected={!draft.defaultUseProxy}
              onPress={() => {
                setError(null);
                updateDraft(prev => ({
                  ...prev,
                  defaultUseProxy: false,
                }));
              }}
              style={styles.pill}
              selectedStyle={styles.pillSelected}
              textStyle={styles.pillText}
              selectedTextStyle={styles.pillTextSelected}
              testID="network-proxy-default-direct"
            />
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.rowBetween}>
            <View style={styles.flex1}>
              <Text style={styles.sectionTitle}>
                Rules{draft.rules.length ? ` (${draft.rules.length})` : ''}
              </Text>
              <Text style={styles.helper}>
                First matching rule wins. Use exact domains or wildcards like
                *.example.com.
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.75}
              onPress={handleAddRule}
              style={styles.addButton}>
              <Text style={styles.addButtonText}>+ Add rule</Text>
            </TouchableOpacity>
          </View>

          {draft.rules.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>
                No rules yet. Requests follow the unmatched-domain route above.
              </Text>
            </View>
          ) : (
            draft.rules.map((rule, index) => (
              <View key={rule.id} style={styles.ruleCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.ruleTitle}>Rule {index + 1}</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Delete rule ${index + 1}`}
                    activeOpacity={0.75}
                    onPress={() => handleRemoveRule(rule.id)}>
                    <Text style={styles.deleteText}>Delete</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.fieldLabel}>Domain</Text>
                <BottomSheetTextInput
                  testID={`network-proxy-rule-${index}-domain`}
                  style={styles.input}
                  value={rule.domain}
                  onChangeText={domain => {
                    setError(null);
                    handleRuleChange(rule.id, current => ({
                      ...current,
                      domain,
                    }));
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="api.example.com or *.example.com"
                  placeholderTextColor={colors2024['neutral-foot']}
                />

                <Text style={styles.fieldLabel}>Link types</Text>
                <View style={styles.pillRow}>
                  {NETWORK_PROXY_LINK_TYPES.map(linkType => (
                    <TogglePill
                      key={linkType}
                      label={linkType.toUpperCase()}
                      selected={rule.linkTypes.includes(linkType)}
                      onPress={() => handleToggleLinkType(rule.id, linkType)}
                      style={styles.pill}
                      selectedStyle={styles.pillSelected}
                      textStyle={styles.pillText}
                      selectedTextStyle={styles.pillTextSelected}
                      testID={`network-proxy-rule-${index}-${linkType}`}
                    />
                  ))}
                </View>

                <View style={[styles.rowBetween, styles.ruleRouteRow]}>
                  <View style={styles.flex1}>
                    <Text style={styles.ruleRouteLabel}>Use proxy</Text>
                    <Text style={styles.helper}>
                      {rule.useProxy
                        ? 'Matching requests go through the proxy.'
                        : 'Matching requests are forced to connect directly.'}
                    </Text>
                  </View>
                  <AppSwitch2024
                    value={rule.useProxy}
                    onValueChange={useProxy => {
                      setError(null);
                      handleRuleChange(rule.id, current => ({
                        ...current,
                        useProxy,
                      }));
                    }}
                  />
                </View>
              </View>
            ))
          )}
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
      </BottomSheetScrollView>

      <FooterButtonGroup
        style={footerStyle}
        cancelText="Cancel"
        confirmText="Save"
        loading={saving}
        onCancel={handleClose}
        onConfirm={handleSave}
      />
    </View>
  );
}

export const NetworkProxyRulesPopup: React.FC<{
  visible?: boolean;
  onClose?(): void;
}> = ({ visible, onClose }) => {
  const { colors2024 } = useTheme2024({ getStyle });
  const modalRef = useRef<AppBottomSheetModal>(null);
  const { height } = useWindowDimensions();

  const sheetHeight = useMemo(
    () => Math.min(height - 48, Math.max(480, height * 0.88)),
    [height],
  );

  useEffect(() => {
    if (!visible) {
      modalRef.current?.close();
      return;
    }
    modalRef.current?.present();
  }, [visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      index={0}
      snapPoints={[sheetHeight]}
      {...makeBottomSheetProps({
        linearGradientType: 'bg1',
        colors: colors2024,
      })}
      onDismiss={onClose}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      enableContentPanningGesture={false}>
      <NetworkProxyRulesContent
        showHeader
        onDone={onClose}
        onCancel={onClose}
      />
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  content: {
    flex: 1,
  },
  inlineIntro: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginBottom: 8,
  },
  inlineIntroText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: colors2024['neutral-foot'],
  },
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  title: {
    fontSize: 20,
    lineHeight: 24,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  infoButton: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipText: {
    fontSize: 12,
    lineHeight: 17,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 16,
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    textAlign: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 12,
  },
  sectionCard: {
    backgroundColor: colors2024['neutral-bg-2'],
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 14,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  flex1: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 15,
    lineHeight: 19,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  helper: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 16,
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  fieldLabel: {
    marginTop: 12,
    marginBottom: 6,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '600',
    color: colors2024['neutral-body'],
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors2024['neutral-line'],
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 3,
  },
  defaultRouteRow: {
    marginTop: 10,
  },
  pill: {
    backgroundColor: 'transparent',
  },
  pillSelected: {
    backgroundColor: colors2024['neutral-bg-1'],
  },
  pillText: {
    color: colors2024['neutral-secondary'],
  },
  pillTextSelected: {
    color: colors2024['neutral-title-1'],
  },
  endpointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    height: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-gray'],
    paddingHorizontal: 12,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-title-1'],
  },
  hostInput: {
    flex: 1,
  },
  portInput: {
    width: 84,
  },
  addButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-gray'],
  },
  addButtonText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['brand-default'],
  },
  emptyState: {
    marginTop: 12,
    padding: 14,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-gray'],
  },
  emptyText: {
    fontSize: 12,
    lineHeight: 16,
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  ruleCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-1'],
    gap: 0,
  },
  ruleTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  deleteText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '600',
    color: colors2024['red-default'],
  },
  ruleRouteRow: {
    marginTop: 12,
  },
  ruleRouteLabel: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '600',
    color: colors2024['neutral-title-1'],
  },
  errorBox: {
    borderRadius: 10,
    borderCurve: 'continuous',
    padding: 12,
    backgroundColor: colors2024['red-light-1'],
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors2024['red-default'],
    fontFamily: 'SF Pro Rounded',
  },
  footer: {
    paddingTop: 8,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
}));
