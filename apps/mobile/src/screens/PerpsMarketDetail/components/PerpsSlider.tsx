import { PerpsGestureSlider } from '@/components/perps/PerpsGestureSlider';
import { useTheme2024 } from '@/hooks/theme';
import { usePerpsProSliderHaptics } from '@/screens/PerpsPro/components/common/usePerpsProSliderHaptics';
import { createGetStyles2024 } from '@/utils/styles';
import React, { useCallback } from 'react';
import { View } from 'react-native';
import { SIMPLE_ACCOUNT_COLORS } from './account/visual';

const THUMB_SIZE = 16;
const NODE_SIZE = 4;
const NODES = [0, 25, 50, 75, 100];

interface PerpsSliderProps {
  value: number;
  onValueChange: (value: number) => void;
  minValue?: number;
  maxValue?: number;
  step?: number;
  disabled?: boolean;
  /** Quarter marks; leverage has no meaningful quarters, so it hides them. */
  showNodes?: boolean;
}

/** Figma 91087:471323: the slider shared by every Perps Simple sheet. */
export const PerpsSlider: React.FC<PerpsSliderProps> = ({
  value,
  onValueChange,
  minValue = 0,
  maxValue = 100,
  step = 1,
  disabled = false,
  showNodes = false,
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const haptics = usePerpsProSliderHaptics({
    disabled,
    minimumValue: minValue,
    maximumValue: maxValue,
    // A 0.01 USDC step would pulse continuously; feel at most 100 steps.
    step: Math.max(step, (maxValue - minValue) / 100),
    value,
  });
  const { onValueChange: pulseOnStepChange } = haptics;

  const handleValueChange = useCallback(
    (next: number) => {
      if (disabled) {
        return;
      }
      pulseOnStepChange(next);
      onValueChange(next);
    },
    [disabled, onValueChange, pulseOnStepChange],
  );

  return (
    <View style={styles.container}>
      <PerpsGestureSlider
        allowTouchTrack={!disabled}
        disabled={disabled}
        maximumTrackTintColor={colors2024['neutral-line']}
        maximumValue={maxValue}
        minimumTrackTintColor={SIMPLE_ACCOUNT_COLORS.accent}
        minimumValue={minValue}
        onSlidingComplete={haptics.onSlidingComplete}
        onSlidingStart={haptics.onSlidingStart}
        onValueChange={handleValueChange}
        step={step}
        style={styles.container}
        thumbStyle={styles.thumb}
        trackMarks={
          showNodes && (
            <View
              pointerEvents="none"
              style={styles.nodes}
              testID="perps-slider-nodes">
              {NODES.map(node => (
                <View key={node} style={styles.node} />
              ))}
            </View>
          )
        }
        trackStyle={styles.track}
        value={value}
      />
    </View>
  );
};

const getStyle = createGetStyles2024(() => ({
  container: {
    width: '100%',
    height: 18,
    justifyContent: 'center',
  },
  track: {
    height: 8,
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    // Ringed in the progress color, as the other sliders are; plain white
    // disappears into a light sheet.
    borderWidth: 2,
    borderColor: SIMPLE_ACCOUNT_COLORS.accent,
    backgroundColor: '#FFFFFF',
  },
  // Node centers match the thumb centers at 0/25/50/75/100.
  nodes: {
    position: 'absolute',
    left: (THUMB_SIZE - NODE_SIZE) / 2,
    right: (THUMB_SIZE - NODE_SIZE) / 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  node: {
    width: NODE_SIZE,
    height: NODE_SIZE,
    borderRadius: NODE_SIZE / 2,
    backgroundColor: '#FFFFFF',
  },
}));
