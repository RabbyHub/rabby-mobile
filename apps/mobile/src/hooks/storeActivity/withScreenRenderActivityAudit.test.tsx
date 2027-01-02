import React from 'react';
import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { getLatestRenderActivityAuditScopeDiagnostics } from '@/core/state/renderActivityAudit';
import { withScreenRenderActivityAudit } from './withScreenRenderActivityAudit';

let mockIsFocused = true;

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockIsFocused,
}));

describe('withScreenRenderActivityAudit', () => {
  beforeEach(() => {
    mockIsFocused = true;
  });

  it('reports a focus change to the audit without re-rendering the screen', () => {
    let renderCount = 0;
    function Screen({ title }: { title: string }) {
      renderCount += 1;
      return <Text>{title}</Text>;
    }
    const Audited = withScreenRenderActivityAudit(Screen, 'memo-focus-scope');
    const view = render(<Audited title="home" />);
    expect(renderCount).toBe(1);

    mockIsFocused = false;
    view.rerender(<Audited title="home" />);

    expect(renderCount).toBe(1);
    expect(
      getLatestRenderActivityAuditScopeDiagnostics('memo-focus-scope'),
    ).toEqual(
      expect.objectContaining({
        active: false,
        deactivationCount: 1,
        inactiveSubtreeCommitCount: 0,
      }),
    );

    mockIsFocused = true;
    view.rerender(<Audited title="home" />);

    expect(renderCount).toBe(1);
    expect(
      getLatestRenderActivityAuditScopeDiagnostics('memo-focus-scope'),
    ).toEqual(expect.objectContaining({ active: true, activationCount: 1 }));
  });

  it('still re-renders the screen when its props change', () => {
    let renderCount = 0;
    function Screen({ title }: { title: string }) {
      renderCount += 1;
      return <Text>{title}</Text>;
    }
    const Audited = withScreenRenderActivityAudit(Screen, 'memo-props-scope');
    const view = render(<Audited title="home" />);

    view.rerender(<Audited title="settings" />);

    expect(renderCount).toBe(2);
    expect(view.getByText('settings')).toBeTruthy();
  });
});
