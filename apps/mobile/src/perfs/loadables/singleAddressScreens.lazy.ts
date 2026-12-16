import React from 'react';

import { RootNames } from '@/constant/layout';
import { registerAppScreen } from '@/perfs/apis';
import { SingleAddressLoadingScreen } from './SingleAddressLoadingScreen';

export const SingleAddressHomeScreen = registerAppScreen<
  typeof import('@/screens/Home/Home').default
>({
  loader: () => import('@/screens/Home/Home'),
  name: RootNames.SingleAddressHome,
  placeholder: React.createElement(SingleAddressLoadingScreen),
});
