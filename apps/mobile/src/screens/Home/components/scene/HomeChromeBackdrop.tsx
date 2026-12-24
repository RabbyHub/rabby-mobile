import React from 'react';
import { StyleSheet, View } from 'react-native';

export type HomeChromeBackdropProps = {
  /** Matches the Home screen container's flat background. */
  backgroundColor: string;
};

/**
 * Opaque replica of the Home screen backdrop, clipped to the chrome band.
 *
 * The scene keeps list rows scrolling underneath the header and tab strip, so
 * that band has to paint something opaque while the pager pages move.
 */
export function HomeChromeBackdrop({
  backgroundColor,
}: HomeChromeBackdropProps) {
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor }]}
    />
  );
}
