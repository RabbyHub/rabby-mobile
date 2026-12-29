import { useRef } from 'react';

/**
 * Defers mounting a modal/sheet subtree until `visible` becomes true for the
 * first time, then keeps it mounted across subsequent closes without extra
 * state or effects.
 */
export function useLazyMounted(visible: boolean): boolean {
  const mountedRef = useRef(visible);
  if (visible) {
    mountedRef.current = true;
  }
  return mountedRef.current;
}
