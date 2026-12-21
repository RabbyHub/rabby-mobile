jest.mock('./protocol', () => ({
  parseBizMockAction: jest.fn(),
}));
jest.mock('./bizMockSession', () => ({
  validateBizMockLinkCapability: jest.fn(),
}));

import { validateBizMockLinkCapability } from './bizMockSession';
import { parseBizMockAction } from './protocol';
import { handleBizMockLink } from './useBizMockDeeplink';

const mockParse = parseBizMockAction as jest.Mock;
const mockValidate = validateBizMockLinkCapability as jest.Mock;

describe('biz-mock deeplink ownership', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not consume a nonce for a legacy URL owned by universalLink', async () => {
    mockParse.mockReturnValue({ matched: false });

    await handleBizMockLink(
      'rabbygo-debug://go.rabby.io/mobile-debug/?_cmd=debug-cloud-availability',
    );

    expect(mockValidate).not.toHaveBeenCalled();
  });

  it('validates only after the independent mock protocol matches', async () => {
    mockParse.mockReturnValue({
      matched: true,
      action: { action: 'state.dump' },
      meta: {},
    });
    mockValidate.mockResolvedValue({ ok: false, reason: 'replayed-nonce' });

    await handleBizMockLink(
      'rabbymock-debug://go.rabby.io/mobile-mock/?_cmd=state.dump',
    );

    expect(mockValidate).toHaveBeenCalledTimes(1);
  });
});
