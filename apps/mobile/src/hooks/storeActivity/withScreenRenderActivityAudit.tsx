import { useIsFocused } from '@react-navigation/native';
import React, { type ComponentType } from 'react';

import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { RenderActivityAuditBoundary } from './RenderActivityAuditBoundary';

export function withScreenRenderActivityAudit<Props extends object>(
  Screen: ComponentType<Props>,
  label: string,
) {
  if (!isNonProductionDiagnosticsEnabled) {
    return Screen;
  }

  // The wrapper re-renders on every focus change to report it to the audit.
  // The memo keeps that render out of the screen, so a non-production build
  // renders the screen as often as a production build, which gets it unwrapped.
  const MemoizedScreen = React.memo(Screen) as unknown as ComponentType<Props>;

  function ScreenWithRenderActivityAudit(props: Props) {
    const active = useIsFocused();

    return (
      <RenderActivityAuditBoundary active={active} label={label}>
        <MemoizedScreen {...props} />
      </RenderActivityAuditBoundary>
    );
  }

  ScreenWithRenderActivityAudit.displayName = `withScreenRenderActivityAudit(${
    Screen.displayName || Screen.name || 'Screen'
  })`;

  return ScreenWithRenderActivityAudit;
}
