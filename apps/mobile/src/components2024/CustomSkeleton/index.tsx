import Skeleton, { type SkeletonProps } from '@rneui/themed/dist/Skeleton';
import { Animated } from 'react-native';
import { useSkeletonPulse } from './useSkeletonPulse';

interface CustomSkeletonProps extends SkeletonProps {
  speed?: number;
}

export const CustomSkeleton = ({ speed, ...props }: CustomSkeletonProps) => {
  const opacity = useSkeletonPulse(speed);

  return (
    <Animated.View style={{ opacity }}>
      <Skeleton {...props} />
    </Animated.View>
  );
};
