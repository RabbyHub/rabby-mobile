import BigNumber from 'bignumber.js';

export type StrictGasResult = {
  strict_gas_applied?: boolean;
  pre_exec?: { success?: boolean };
};

/** Only a confirmed strict failure can trigger a new estimate. */
export async function validateStrictGas<
  T extends { gas?: string; gasLimit?: string },
>(
  tx: T,
  check: (tx: T) => Promise<StrictGasResult>,
  estimate: (tx: Omit<T, 'gas' | 'gasLimit'>) => Promise<string>,
): Promise<T> {
  let result: StrictGasResult;
  try {
    result = await check(tx);
  } catch (error) {
    // Invalid requests must not silently disable strict validation.
    const status = (error as { response?: { status?: number } })?.response
      ?.status;
    if (status === 400 || status === 422) throw error;
    // Older servers / unavailable strict capability retain existing behavior.
    return tx;
  }
  if (result.strict_gas_applied !== true) return tx;
  if (result.pre_exec?.success === true) return tx;
  if (result.pre_exec?.success !== false) {
    throw new Error('Strict gas validation returned no execution result');
  }

  // Remove the provider limit: sending it to estimateGas caps the new estimate.
  const { gas: originalGas, gasLimit: originalGasLimit, ...withoutGas } = tx;
  const estimated = new BigNumber(await estimate(withoutGas));
  if (!estimated.isInteger() || !estimated.isPositive()) {
    throw new Error('Gas estimation failed');
  }
  const gas = BigNumber.maximum(
    new BigNumber(originalGas || originalGasLimit || '0x0'),
    estimated.times(1.3).integerValue(BigNumber.ROUND_CEIL),
  );
  const candidate = { ...tx, gas: `0x${gas.toString(16)}` };
  delete candidate.gasLimit;
  // Once failure is known, an outage / missing acknowledgment cannot erase it.
  const retry = await check(candidate);
  if (retry.strict_gas_applied !== true || retry.pre_exec?.success !== true) {
    throw new Error('Transaction still fails after gas re-estimation');
  }
  return candidate;
}
