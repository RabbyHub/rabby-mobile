type TrezorResponseLike = {
  payload?: unknown;
  error?: unknown;
};

const readErrorText = (value: unknown, depth = 0): string | undefined => {
  if (!value || depth > 2) {
    return undefined;
  }
  if (typeof value === 'string') {
    return value;
  }
  if (value instanceof Error) {
    return value.message || undefined;
  }
  if (typeof value !== 'object') {
    return undefined;
  }

  const { message, error, code } = value as Record<string, unknown>;
  const text =
    readErrorText(message, depth + 1) ?? readErrorText(error, depth + 1);
  if (typeof code !== 'string' || !code) {
    return text;
  }
  if (!text) {
    return code;
  }
  return text.includes(code) ? text : `${text} (${code})`;
};

/**
 * Reads the error text of a failed Trezor Connect response.
 *
 * Connect 10 answers `{ success: false, error: { message, code } }`, while
 * Connect 9 shaped Suite answers and connect-mobile's own failures (cancel,
 * a callback without `id`) put the error under `payload`.
 *
 * @param response - The failed Trezor Connect response.
 * @returns The error text, with the Trezor error code when there is one.
 */
export function getTrezorResponseError(response: unknown): string {
  const { error, payload } = (response ?? {}) as TrezorResponseLike;
  return readErrorText(error) ?? readErrorText(payload) ?? 'Unknown error';
}
