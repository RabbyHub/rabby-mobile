import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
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
import { Button } from '@/components2024/Button';
import { AnimatedDots } from '@/components2024/AnimatedDots';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { Text } from '@/components';
import Svg, { Circle } from 'react-native-svg';

type ScreenProps = NativeStackScreenProps<RootStackParamsList, 'SetupWallet'>;

const customEase = Easing.bezier(0.42, 0, 0.58, 1);

type CreateWalletRevealStrategy = 'staged' | 'addressThenForm' | 'allAtOnce';

// Create-wallet reveal choreography after the address is ready:
// - staged: title -> address card -> form, three distinct beats
// - addressThenForm: title + address card first, then the form follows
// - allAtOnce: title + address card + form rise together as one block
const CREATE_WALLET_REVEAL_STRATEGY: CreateWalletRevealStrategy = 'staged';

const CREATE_WALLET_REVEAL_TIMINGS = {
  // First play: keep the online title/address start points (100ms -> 600ms ->
  // 800ms), then use our compressed address duration and post-address cadence.
  staged: {
    card: {
      INITIAL_DELAY: 100,
      DURATION: 500,
      DELAY_AFTER_TEXT: 200,
      ADDRESS_DURATION: 260,
    },
    form: {
      delay: 1060,
      duration: 260,
    },
  },
  addressThenForm: {
    card: {
      INITIAL_DELAY: 0,
      DURATION: 300,
      DELAY_AFTER_TEXT: 0,
      ADDRESS_DELAY: 0,
    },
    form: {
      delay: 300,
      duration: 300,
    },
  },
  allAtOnce: {
    card: {
      INITIAL_DELAY: 0,
      DURATION: 300,
      DELAY_AFTER_TEXT: 0,
      ADDRESS_DELAY: 0,
    },
    form: {
      delay: 0,
      duration: 300,
    },
  },
} as const;

const CREATE_WALLET_REVEAL_TIMING =
  CREATE_WALLET_REVEAL_TIMINGS[CREATE_WALLET_REVEAL_STRATEGY];

// Import mode keeps the pre-existing staged form entrance.
const IMPORT_FORM_DELAY =
  DEFAULT_ANIMATION_CONFIG.INITIAL_DELAY +
  DEFAULT_ANIMATION_CONFIG.DURATION +
  DEFAULT_ANIMATION_CONFIG.DELAY_AFTER_TEXT +
  DEFAULT_ANIMATION_CONFIG.DURATION +
  350; // delay after address animation

// The pending header cross-fades out while the success card enters.
const CREATE_CARD_HEADER_FADE_MS = 200;

const PENDING_SPINNER_SIZE = 36;
const PENDING_SPINNER_STROKE_WIDTH = 3.5;
const PENDING_SPINNER_ARC_RATIO = 0.72;
const PENDING_SPINNER_DURATION = 900;

function PendingSpinner({ color }: { color: string }) {
  const rotation = useSharedValue(0);

  React.useLayoutEffect(() => {
    rotation.value = 0;
    rotation.value = withRepeat(
      withTiming(360, {
        duration: PENDING_SPINNER_DURATION,
        easing: Easing.linear,
      }),
      -1,
      false,
    );
    return () => cancelAnimation(rotation);
  }, [rotation]);

  const animatedStyle = useAnimatedStyle(() => {
    'worklet';
    return {
      transform: [{ rotate: `${rotation.value}deg` }],
    };
  });

  const radius = (PENDING_SPINNER_SIZE - PENDING_SPINNER_STROKE_WIDTH) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <Animated.View
      style={[
        { width: PENDING_SPINNER_SIZE, height: PENDING_SPINNER_SIZE },
        animatedStyle,
      ]}>
      <Svg width={PENDING_SPINNER_SIZE} height={PENDING_SPINNER_SIZE}>
        <Circle
          cx={PENDING_SPINNER_SIZE / 2}
          cy={PENDING_SPINNER_SIZE / 2}
          r={radius}
          stroke={color}
          strokeWidth={PENDING_SPINNER_STROKE_WIDTH}
          strokeLinecap="round"
          strokeDasharray={`${
            circumference * PENDING_SPINNER_ARC_RATIO
          } ${circumference}`}
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}

function WalletSuccessCardPending({
  headerStyle,
}: {
  headerStyle?: StyleProp<ViewStyle>;
}) {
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
          <PendingSpinner color={colors2024['brand-light-4']} />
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
  const prepareCreateWallet = useNewUserWalletCreationStore(
    state => state.prepare,
  );
  const isCreatePreparing =
    mode === 'create' &&
    (createStatus === 'preparing' || createStatus === 'idle');
  const createFailed = mode === 'create' && createStatus === 'error';
  const handleRetryCreate = React.useCallback(() => {
    void prepareCreateWallet();
  }, [prepareCreateWallet]);

  const isImportMode = mode !== 'create';
  // In the create flow the password form stays hidden until the wallet data
  // is ready; import modes keep the original visible-by-default behavior.
  const formProgress = useSharedValue(mode === 'create' ? 0 : 1);
  const [pendingMounted, setPendingMounted] = React.useState(isCreatePreparing);
  const pendingExitDoneRef = React.useRef(false);
  const pendingHeaderOpacity = useSharedValue(1);

  const finishPendingExit = React.useCallback(() => {
    if (pendingExitDoneRef.current) {
      return;
    }
    pendingExitDoneRef.current = true;
    setPendingMounted(false);
  }, []);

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
          IMPORT_FORM_DELAY,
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

  // Only reveal the password form once a valid preview exists; a failed
  // preparation renders the retry state instead of an inert form.
  const createFormReady = mode === 'create' && !!address;

  React.useEffect(() => {
    if (mode !== 'create') {
      return;
    }
    if (!createFormReady) {
      formProgress.value = 0;
      return;
    }
    formProgress.value = withDelay(
      CREATE_WALLET_REVEAL_TIMING.form.delay,
      withTiming(1, {
        duration: CREATE_WALLET_REVEAL_TIMING.form.duration,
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
      pendingExitDoneRef.current = false;
      setPendingMounted(true);
      return;
    }
    if (!pendingMounted) {
      return;
    }
    if (!address) {
      pendingExitDoneRef.current = true;
      setPendingMounted(false);
      return;
    }
    if (pendingExitDoneRef.current) {
      return;
    }
    pendingHeaderOpacity.value = withTiming(
      0,
      { duration: CREATE_CARD_HEADER_FADE_MS },
      finished => {
        'worklet';
        if (finished) {
          runOnJS(finishPendingExit)();
        }
      },
    );
    // Fallback: if the Reanimated finish callback is not dispatched, still
    // proceed to the success phase instead of leaving the screen stuck.
    const fallbackTimer = setTimeout(
      () => finishPendingExit(),
      CREATE_CARD_HEADER_FADE_MS + 150,
    );
    return () => {
      clearTimeout(fallbackTimer);
    };
  }, [
    address,
    finishPendingExit,
    isCreatePreparing,
    pendingHeaderOpacity,
    pendingMounted,
  ]);

  const pendingHeaderAnimatedStyle = useAnimatedStyle(() => {
    'worklet';
    return { opacity: pendingHeaderOpacity.value };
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
      loading={isSubmitting || isLoading}
      disabled={mode === 'create' && !address}>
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
                    addresses={[
                      {
                        address,
                        brandName: KEYRING_CLASS.MNEMONIC,
                        showBalance: isImportMode,
                      },
                    ]}
                    animationConfig={
                      mode === 'create'
                        ? CREATE_WALLET_REVEAL_TIMING.card
                        : DEFAULT_ANIMATION_CONFIG
                    }
                  />
                ) : null}
                {pendingMounted && (address || isCreatePreparing) ? (
                  <Animated.View
                    pointerEvents="none"
                    style={
                      address ? styles.pendingOverlay : styles.pendingInFlow
                    }>
                    <WalletSuccessCardPending
                      headerStyle={pendingHeaderAnimatedStyle}
                    />
                  </Animated.View>
                ) : null}
              </View>

              {createFailed ? (
                <View style={styles.createErrorState}>
                  <Text style={styles.createErrorTitle}>
                    {t('page.newUserOnboarding.createWalletError')}
                  </Text>
                  <Button
                    type="primary"
                    title={t('page.newUserOnboarding.createWalletRetry')}
                    onPress={handleRetryCreate}
                    containerStyle={styles.createRetryButton}
                  />
                </View>
              ) : (
                <Animated.View
                  style={[styles.formContainer, formAnimatedStyle]}>
                  {content}
                </Animated.View>
              )}
            </ScrollView>
          </KeyboardAvoidingView>

          {/* Outside the keyboard-avoiding area: the keyboard covers the
              footer instead of squeezing the fields between the two. */}
          {!createFailed ? (
            <Animated.View
              style={[
                styles.footer,
                { paddingBottom: getBottomButtonBottomOffset(bottom) },
                footerAnimatedStyle,
              ]}>
              {footer}
            </Animated.View>
          ) : null}
        </View>
      )}
    </PasswordForm>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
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
  createErrorState: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 24,
    paddingHorizontal: 8,
  },
  createErrorTitle: {
    ...RoundedFontStyles.bold,
    fontSize: 18,
    lineHeight: 24,
    color: colors2024['neutral-title-1'],
    textAlign: 'center',
    marginBottom: 20,
  },
  createRetryButton: {
    width: '100%',
  },
  pendingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  pendingInFlow: {
    width: '100%',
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
}));
