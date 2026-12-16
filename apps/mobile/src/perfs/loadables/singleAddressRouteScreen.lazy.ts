import { registerAppScreen } from '@/perfs/apis';

export const SingleAddressRouteScreen = registerAppScreen<
  typeof import('@/screens/Home/SingleAddressRouteScreen').default
>({
  loader: () => import('@/screens/Home/SingleAddressRouteScreen'),
  name: 'SingleAddressRouteScreen',
});
