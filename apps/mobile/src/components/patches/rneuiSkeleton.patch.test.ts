import fs from 'fs';

// Jest does not transform `@rneui/*` (suites mock it), so this checks the
// installed source instead of rendering it. It guards the
// `dist/Skeleton/Skeleton.js` section of the `@rneui/base` Yarn patch: a
// loading list mounts dozens of Skeletons at once, so whatever each one does
// while mounting is multiplied. If this fails after an upgrade, re-derive the
// section against the new source instead of deleting the test.
describe('@rneui/base Skeleton patch', () => {
  const source = fs.readFileSync(
    require.resolve('@rneui/base/dist/Skeleton/Skeleton.js'),
    'utf8',
  );

  it('does not set the animated value while mounting', () => {
    // `setValue` on a JS-driven value pushes a synchronous setNativeProps
    // commit; the value is already created at 0.
    expect(source).not.toMatch(/animationRef\.current\.setValue\(/);
  });

  it('measures its width only for the wave animation', () => {
    expect(source).toMatch(/onLayout: animation === 'wave'/);
  });

  it('does not recompute the darkened color on every render', () => {
    expect(source.match(/\bColor\(/g)).toHaveLength(1);
  });
});
