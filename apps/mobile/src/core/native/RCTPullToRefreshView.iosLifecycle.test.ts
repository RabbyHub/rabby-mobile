import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';

// Source-contract coverage for the installed Yarn patch, not UIKit execution.
// UIKit starts refreshing before onRefresh. The controlled JS true prop must
// acknowledge that native state without reserving the indicator's space twice.
const packageRoot = dirname(require.resolve('react-native/package.json'));
const source = readFileSync(
  resolve(
    packageRoot,
    'React/Fabric/Mounting/ComponentViews/ScrollView/RCTPullToRefreshViewComponentView.mm',
  ),
  'utf8',
);

function methodBody(signature: string) {
  const methodStart = source.indexOf(signature);
  if (methodStart < 0) {
    throw new Error(`Missing native refresh method: ${signature}`);
  }
  const bodyStart = source.indexOf('{', methodStart);
  let depth = 1;
  let index = bodyStart + 1;
  for (; index < source.length && depth > 0; index++) {
    if (source[index] === '{') {
      depth++;
    }
    if (source[index] === '}') {
      depth--;
    }
  }
  if (depth !== 0) {
    throw new Error(`Unbalanced native refresh method: ${signature}`);
  }
  return source.slice(bodyStart + 1, index - 1);
}

describe('Fabric iOS refresh lifecycle source contract', () => {
  it('compares deferred initial props against the supplied old props', () => {
    const update = methodBody('- (void)updateProps:');
    // On initial layout, _props already contains the new values. Comparing
    // against that member silently drops the initial offset, tint and title.
    const normalizedUpdate = update.replace(/\s+/g, ' ');
    expect(normalizedUpdate).toContain(
      'const auto &oldConcreteProps = static_cast<const PullToRefreshViewProps &>(oldProps ? *oldProps : *_props);',
    );
    expect(normalizedUpdate).not.toContain(
      'const auto &oldConcreteProps = static_cast<const PullToRefreshViewProps &>(*_props);',
    );
    // React Native 0.82 no longer replays updateProps from layoutSubviews; the
    // initial-layout refresh now starts directly from the stored props.
    const layoutSubviews = methodBody('- (void)layoutSubviews');
    expect(layoutSubviews).toContain(
      'concreteProps.refreshing',
    );
    expect(update.indexOf('[self _updateProgressViewOffset:')).toBeLessThan(
      update.indexOf('[self beginRefreshingProgrammatically]'),
    );
  });

  it('retains the last snapshot when Fabric reinserts a laid-out view', () => {
    // Insert can supply null oldProps without prepareForRecycle. Such a view
    // has passed initial layout already, so unconditional *oldProps crashes.
    const mountingSource = readFileSync(
      resolve(packageRoot, 'React/Fabric/Mounting/RCTMountingManager.mm'),
      'utf8',
    );
    expect(mountingSource).toContain('oldProps:nullptr');
    expect(methodBody('- (void)updateProps:')).toContain(
      'oldProps ? *oldProps : *_props',
    );
  });

  it('ignores active or detached refreshes before moving the list', () => {
    const body = methodBody('- (void)beginRefreshingProgrammatically');
    const guard = body.match(
      /if \(!_scrollViewComponentView \|\| _refreshControl\.isRefreshing\)\s*\{\s*return;\s*\}/,
    );
    expect(guard).not.toBeNull();
    expect(guard!.index).toBeLessThan(body.indexOf('CGPoint offset'));
    expect(guard!.index).toBeLessThan(
      body.indexOf('[scrollView setContentOffset:offset]'),
    );
    expect(guard!.index).toBeLessThan(
      body.indexOf('[_refreshControl beginRefreshing]'),
    );
  });

  it('still reserves indicator space when starting an inactive programmatic refresh', () => {
    const body = methodBody('- (void)beginRefreshingProgrammatically');
    expect(body).toContain(
      'scrollView.contentOffset.y - _refreshControl.frame.size.height',
    );
    expect(body.split('[scrollView setContentOffset:offset]')).toHaveLength(2);
    expect(body.split('[_refreshControl beginRefreshing]')).toHaveLength(2);
    expect(body.indexOf('[scrollView setContentOffset:offset]')).toBeLessThan(
      body.indexOf('[_refreshControl beginRefreshing]'),
    );
  });

  it('routes prop and command starts through the same guard while preserving completion', () => {
    for (const selector of [
      '- (void)updateProps:',
      '- (void)setNativeRefreshing:',
    ]) {
      const body = methodBody(selector);
      expect(body).toContain('[self beginRefreshingProgrammatically]');
      expect(body).toContain('[_refreshControl endRefreshing]');
    }
    expect(methodBody('- (void)setRefreshing:')).toContain(
      '[self setNativeRefreshing:refreshing]',
    );
    expect(methodBody('- (void)handleUIControlEventValueChanged')).toContain(
      '.onRefresh({})',
    );
  });
});
