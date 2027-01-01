import React from 'react';

type RenderFreezeProps = {
  freeze: boolean;
  children: React.ReactNode;
};

/**
 * Stops re-rendering `children` while frozen and leaves their native views
 * alone.
 *
 * `react-freeze` can't do this for a WebView: it suspends, React hides
 * suspended content with `display: 'none'`, and Fabric on iOS deletes
 * `display: 'none'` views. That destroys the WebView, so the page reloads when
 * it is shown again.
 *
 * The render that turns `freeze` on still goes through, so children receive
 * their frozen-state props.
 */
export const RenderFreeze = React.memo(
  function RenderFreeze({ children }: RenderFreezeProps) {
    return <>{children}</>;
  },
  (prev, next) => prev.freeze && next.freeze,
);
