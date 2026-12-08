import { validateStrictGas } from './strictGas';
const tx = { gas: '0x64', to: 'router', data: '0x1234', value: '0x0' };
const pass = { strict_gas_applied: true, pre_exec: { success: true } };
const fail = { strict_gas_applied: true, pre_exec: { success: false } };
describe('strict gas validation', () => {
  it.each([{}, { pre_exec: { success: true } }, { strict_gas_applied: false }])(
    'keeps old server behavior without acknowledgment: %j',
    async result => {
      const estimate = jest.fn();
      expect(await validateStrictGas(tx, async () => result, estimate)).toBe(
        tx,
      );
      expect(estimate).not.toHaveBeenCalled();
    },
  );
  it('does not re-estimate successful transactions', async () => {
    const estimate = jest.fn();
    expect(await validateStrictGas(tx, async () => pass, estimate)).toBe(tx);
    expect(estimate).not.toHaveBeenCalled();
  });
  it('degrades on unavailable capability before a known failure', async () => {
    expect(
      await validateStrictGas(
        tx,
        async () => {
          throw Error('offline');
        },
        jest.fn(),
      ),
    ).toBe(tx);
  });
  it('re-estimates even an existing provider limit and strictly checks the replacement', async () => {
    const check = jest
      .fn()
      .mockResolvedValueOnce(fail)
      .mockResolvedValueOnce(pass);
    const estimate = jest.fn().mockResolvedValue('0xc8');
    expect(await validateStrictGas(tx, check, estimate)).toEqual({
      ...tx,
      gas: '0x104',
    });
    expect(estimate).toHaveBeenCalledWith({
      to: 'router',
      data: '0x1234',
      value: '0x0',
    });
    expect(check.mock.calls[1][0]).toEqual({ ...tx, gas: '0x104' });
    expect(tx.gas).toBe('0x64');
  });
  it.each([fail, {}, { strict_gas_applied: true }])(
    'blocks an unsuccessful retry: %j',
    async retry => {
      const check = jest
        .fn()
        .mockResolvedValueOnce(fail)
        .mockResolvedValueOnce(retry);
      await expect(
        validateStrictGas(tx, check, async () => '0xc8'),
      ).rejects.toThrow();
      expect(check).toHaveBeenCalledTimes(2);
    },
  );
  it('does not downgrade after an acknowledged failure', async () => {
    const check = jest
      .fn()
      .mockResolvedValueOnce(fail)
      .mockRejectedValueOnce(Error('offline'));
    await expect(
      validateStrictGas(tx, check, async () => '0xc8'),
    ).rejects.toThrow();
  });
  it('blocks failed or invalid RPC estimation', async () => {
    for (const value of ['0x0', 'garbage', '-1']) {
      await expect(
        validateStrictGas(
          tx,
          async () => fail,
          async () => value,
        ),
      ).rejects.toThrow();
    }
    await expect(
      validateStrictGas(
        tx,
        async () => fail,
        async () => {
          throw Error('revert');
        },
      ),
    ).rejects.toThrow();
  });
});


describe('strict request schema errors', () => {
  it.each([400, 422])('does not downgrade HTTP %s into a successful send', async status => {
    const error = { response: { status } };
    const estimate = jest.fn();
    await expect(validateStrictGas(tx, async () => { throw error; }, estimate)).rejects.toBe(error);
    expect(estimate).not.toHaveBeenCalled();
  });
});
