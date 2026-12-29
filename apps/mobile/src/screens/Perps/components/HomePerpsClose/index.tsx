import React from 'react';

import { useHomePerpsCloseTarget } from './closeTargetStore';

// Trading code the Home does not need until a position is being closed.
const LazyHomePerpsCloseSheet = React.lazy(() =>
  import('./HomePerpsCloseSheet').then(module => ({
    default: module.HomePerpsCloseSheet,
  })),
);

export function HomePerpsCloseHost() {
  const target = useHomePerpsCloseTarget();

  if (!target) {
    return null;
  }

  return (
    <React.Suspense fallback={null}>
      <LazyHomePerpsCloseSheet target={target} />
    </React.Suspense>
  );
}
