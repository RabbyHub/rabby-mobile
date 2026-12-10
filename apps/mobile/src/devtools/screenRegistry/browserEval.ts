type Listener = (code: string) => void;

const listeners = new Set<Listener>();

export function onBrowserEval(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
