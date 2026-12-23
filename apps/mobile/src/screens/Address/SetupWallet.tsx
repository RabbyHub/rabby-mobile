import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { createGetStyles2024 } from '@/utils/styles';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  Easing,
  withDelay,
  withRepeat,
  interpolate,
  cancelAnimation,
  runOnJS,
} from 'react-native-reanimated';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { PasswordForm } from '@/components2024/PasswordForm';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamsList } from '@/navigation-type';
import {
  useSetupWallet,
  useNewUserWalletCreationStore,
} from '@/hooks/address/useSetupWallet';
import {
  WalletSuccessCard,
  DEFAULT_ANIMATION_CONFIG,
} from '@/components2024/WalletSuccessCard';
import { useTheme2024 } from '@/hooks/theme';
import { toast } from '@/components2024/Toast';
import { AnimatedDots } from '@/components2024/AnimatedDots';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { Text } from '@/components';
import LinearGradient from 'react-native-linear-gradient';

type ScreenProps = NativeStackScreenProps<RootStackParamsList, 'SetupWallet'>;

const customEase = Easing.bezier(0.42, 0, 0.58, 1);

// Form animation starts after WalletSuccessCard finishes its address animation
const FORM_DELAY =
  DEFAULT_ANIMATION_CONFIG.INITIAL_DELAY +
  DEFAULT_ANIMATION_CONFIG.DURATION +
  DEFAULT_ANIMATION_CONFIG.DELAY_AFTER_TEXT +
  DEFAULT_ANIMATION_CONFIG.DURATION +
  350; // delay after address animation

// Create flow: use a shorter success-card entrance so the skeleton can
// cross-fade directly into the real address card.
const CREATE_CARD_FADE_MS = 250;
const CREATE_CARD_HEADER_FADE_MS = 200;
const CREATE_SUCCESS_ANIMATION_CONFIG = {
  INITIAL_DELAY: 0,
  DURATION: CREATE_CARD_FADE_MS,
  DELAY_AFTER_TEXT: 0,
};
const CREATE_ADDRESS_CROSSFADE_START_MS =
  CREATE_SUCCESS_ANIMATION_CONFIG.INITIAL_DELAY +
  CREATE_SUCCESS_ANIMATION_CONFIG.DURATION +
  CREATE_SUCCESS_ANIMATION_CONFIG.DELAY_AFTER_TEXT;

function PendingSkeleton({
  circle,
  width,
  height,
  style,
}: {
  circle?: boolean;
  width: number;
  height: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { styles, isLight } = useTheme2024({ getStyle });
  const progress = useSharedValue(0);

  React.useLayoutEffect(() => {
    progress.value = 0;
    progress.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.linear }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(progress);
    };
  }, [progress]);

  const highlightAnimatedStyle = useAnimatedStyle(() => {
    'worklet';
    return {
      transform: [
        {
          translateX: interpolate(progress.value, [0, 1], [-width, width]),
        },
      ],
    };
  });
  const borderRadius = circle ? height / 2 : 8;

  return (
    <View
      style={[
        styles.pendingSkeletonBlock,
        { width, height, borderRadius },
        style,
      ]}>
      <Animated.View
        style={[
          styles.pendingSkeletonHighlight,
          { width: width * 0.85 },
          highlightAnimatedStyle,
        ]}>
        <LinearGradient
          style={StyleSheet.absoluteFill}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          colors={
            isLight
              ? [
                  'rgba(255,255,255,0)',
                  'rgba(255,255,255,0.95)',
                  'rgba(255,255,255,0)',
                ]
              : [
                  'rgba(255,255,255,0)',
                  'rgba(255,255,255,0.32)',
                  'rgba(255,255,255,0)',
                ]
          }
        />
      </Animated.View>
    </View>
  );
}

function WalletSuccessCardPending({
  headerStyle,
  addressStyle,
}: {
  headerStyle?: StyleProp<ViewStyle>;
  addressStyle?: StyleProp<ViewStyle>;
} = {}) {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const pendingLabel = React.useMemo(
    () => t('page.newAddress.generatingWallets').replace(/[.…]+$/, ''),
    [t],
  );

  return (
    <View style={styles.pendingCardContainer}>
      <Animated.View style={[styles.pendingHeader, headerStyle]}>
        <View style={styles.pendingLottieContainer}>
          <ActivityIndicator
            size="large"
            color={colors2024['neutral-secondary']}
          />
        </View>
        <View style={styles.pendingTitleContainer}>
          {/* Reserve the exact line box of the ready title so the address card
              and form do not shift when the pending card is replaced. */}
          <Text
            style={styles.pendingTitleSpacer}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            {t('page.newUserOnboarding.walletReady')}
          </Text>
          <View style={styles.pendingTitleOverlay}>
            <View style={styles.pendingTitleRow}>
              <Text
                style={styles.pendingTitleText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}>
                {pendingLabel}
              </Text>
              <AnimatedDots
                fontSize={20}
                lineHeight={24}
                color={colors2024['neutral-secondary']}
                containerStyle={styles.pendingDots}
              />
            </View>
          </View>
        </View>
      </Animated.View>
      <Animated.View style={[styles.pendingAddressWrapper, addressStyle]}>
        <View style={styles.pendingAddressCard}>
          <PendingSkeleton circle width={36} height={36} />
          <PendingSkeleton
            width={140}
            height={16}
            style={styles.pendingAddressBar}
          />
        </View>
      </Animated.View>
    </View>
  );
}

export default function SetupWallet({ route }: ScreenProps) {
  const { styles } = useTheme2024({ getStyle });
  const { top, bottom } = useSafeAreaInsets();
  const { t } = useTranslation();

  const rawParams = route.params;
  const params =
    rawParams && 'seedPhraseVaultId' in rawParams
      ? { seedPhraseVaultId: rawParams.seedPhraseVaultId }
      : rawParams && 'privateKeyVaultId' in rawParams
      ? { privateKeyVaultId: rawParams.privateKeyVaultId }
      : undefined;

  const { address, isLoading, isSubmitting, handleSubmit, mode } =
    useSetupWallet(params);
  const createStatus = useNewUserWalletCreationStore(state => state.status);
  const createError = useNewUserWalletCreationStore(state => state.error);
  const isCreatePreparing =
    mode === 'create' &&
    (createStatus === 'preparing' || createStatus === 'idle');

  const isImportMode = mode !== 'create';
  // In the create flow the password form stays hidden until the wallet data
  // is ready; import modes keep the original visible-by-default behavior.
  const formProgress = useSharedValue(mode === 'create' ? 0 : 1);
  const [pendingMounted, setPendingMounted] = React.useState(isCreatePreparing);
  const pendingHeaderOpacity = useSharedValue(1);
  const pendingAddressOpacity = useSharedValue(1);

  useFocusEffect(
    useCallback(() => {
      // The create flow renders the page immediately with a pending success
      // card, so only import modes keep the staged form entrance.
      if (mode === 'create') {
        return;
      }
      // Use withSequence so the animation starts atomically:
      // If it fails to start, formProgress stays at 1 (visible).
      formProgress.value = withSequence(
        withTiming(0, { duration: 0 }),
        withDelay(
          FORM_DELAY,
          withTiming(1, {
            duration: DEFAULT_ANIMATION_CONFIG.DURATION,
            easing: customEase,
          }),
        ),
      );

      return () => {
        cancelAnimation(formProgress);
        formProgress.value = 1;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode]),
  );

  const createFormReady =
    mode === 'create' && (!!address || createStatus === 'error');

  React.useEffect(() => {
    if (mode !== 'create') {
      return;
    }
    if (!createFormReady) {
      formProgress.value = 0;
      return;
    }
    formProgress.value = withDelay(
      DEFAULT_ANIMATION_CONFIG.INITIAL_DELAY,
      withTiming(1, {
        duration: DEFAULT_ANIMATION_CONFIG.DURATION,
        easing: customEase,
      }),
    );
  }, [mode, createFormReady, formProgress]);

  React.useEffect(() => {
    if (mode === 'create' && createStatus === 'error' && createError) {
      toast.show(t('page.newUserOnboarding.createWalletError'));
    }
  }, [mode, createStatus, createError, t]);

  React.useEffect(() => {
    if (isCreatePreparing) {
      pendingHeaderOpacity.value = 1;
      pendingAddressOpacity.value = 1;
      setPendingMounted(true);
      return;
    }
    if (!pendingMounted) {
      return;
    }
    if (!address) {
      setPendingMounted(false);
      return;
    }
    pendingHeaderOpacity.value = withTiming(0, {
      duration: CREATE_CARD_HEADER_FADE_MS,
    });
    pendingAddressOpacity.value = withDelay(
      CREATE_ADDRESS_CROSSFADE_START_MS,
      withTiming(0, { duration: CREATE_CARD_FADE_MS }, finished => {
        if (finished) {
          runOnJS(setPendingMounted)(false);
        }
      }),
    );
  }, [
    address,
    isCreatePreparing,
    pendingMounted,
    pendingAddressOpacity,
    pendingHeaderOpacity,
  ]);

  const pendingHeaderAnimatedStyle = useAnimatedStyle(() => {
    'worklet';
    return { opacity: pendingHeaderOpacity.value };
  });

  const pendingAddressAnimatedStyle = useAnimatedStyle(() => {
    'worklet';
    return { opacity: pendingAddressOpacity.value };
  });

  const formAnimatedStyle = useAnimatedStyle(() => {
    'worklet';
    return {
      opacity: formProgress.value,
      transform: [
        {
          translateY: interpolate(formProgress.value, [0, 1], [20, 0]),
        },
      ],
    };
  });

  // The footer fades in with the form but keeps its place: sliding it would
  // briefly uncover the content scrolled underneath.
  const footerAnimatedStyle = useAnimatedStyle(() => {
    'worklet';
    return { opacity: formProgress.value };
  });

  return (
    <PasswordForm
      onSubmit={handleSubmit}
      topTip={t('page.newUserOnboarding.setPasswordTip')}
      loading={isSubmitting || isLoading}>
      {({ content, footer }) => (
        <View style={styles.screen}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.keyboardAvoidingView}>
            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={[
                styles.scrollContent,
                { paddingTop: top },
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              <View style={styles.successCardSlot}>
                {address ? (
                  <WalletSuccessCard
                    title={t('page.newUserOnboarding.walletReady')}
                    animationConfig={
                      mode === 'create'
                        ? CREATE_SUCCESS_ANIMATION_CONFIG
                        : undefined
                    }
                    addresses={[
                      {
                        address,
                        brandName: KEYRING_CLASS.MNEMONIC,
                        showBalance: isImportMode,
                      },
                    ]}
                  />
                ) : isCreatePreparing ? (
                  <WalletSuccessCardPending />
                ) : null}
                {address && pendingMounted ? (
                  <Animated.View
                    pointerEvents="none"
                    style={styles.pendingOverlay}>
                    <WalletSuccessCardPending
                      headerStyle={pendingHeaderAnimatedStyle}
                      addressStyle={pendingAddressAnimatedStyle}
                    />
                  </Animated.View>
                ) : null}
              </View>

              <Animated.View style={[styles.formContainer, formAnimatedStyle]}>
                {content}
              </Animated.View>
            </ScrollView>
          </KeyboardAvoidingView>

          {/* Outside the keyboard-avoiding area: the keyboard covers the
              footer instead of squeezing the fields between the two. */}
          <Animated.View
            style={[
              styles.footer,
              { paddingBottom: getBottomButtonBottomOffset(bottom) },
              footerAnimatedStyle,
            ]}>
            {footer}
          </Animated.View>
        </View>
      )}
    </PasswordForm>
  );
}

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  screen: {
    flex: 1,
    backgroundColor: colors2024['neutral-bg-1'],
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
    backgroundColor: colors2024['neutral-bg-1'],
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    backgroundColor: colors2024['neutral-bg-1'],
  },
  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: 24,
    flexGrow: 1,
  },
  formContainer: {
    marginTop: 42,
    width: '100%',
    flexGrow: 1,
  },
  successCardSlot: {
    width: '100%',
  },
  pendingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  pendingCardContainer: {
    alignItems: 'center',
    width: '100%',
  },
  pendingHeader: {
    alignItems: 'center',
    width: '100%',
  },
  pendingLottieContainer: {
    width: 210,
    height: 190,
    marginBottom: -32,
    marginTop: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingTitleContainer: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingTitleSpacer: {
    ...RoundedFontStyles.heavy,
    fontSize: 20,
    color: colors2024['neutral-title-1'],
    textAlign: 'center',
    opacity: 0,
  },
  pendingTitleOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  pendingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  pendingTitleText: {
    ...RoundedFontStyles.medium,
    fontSize: 16,
    color: colors2024['neutral-secondary'],
    textAlign: 'center',
    flexShrink: 1,
  },
  pendingDots: {
    marginLeft: 2,
  },
  pendingAddressWrapper: {
    marginTop: 24,
    width: '100%',
    flex: 1,
  },
  pendingAddressCard: {
    width: '100%',
    minHeight: 70,
    borderRadius: 20,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 8,
  },
  pendingAddressBar: {
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  pendingSkeletonBlock: {
    overflow: 'hidden',
    backgroundColor: isLight
      ? 'rgba(23, 23, 30, 0.08)'
      : 'rgba(255, 255, 255, 0.12)',
  },
  pendingSkeletonHighlight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
}));
