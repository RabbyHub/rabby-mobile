import { openapi } from '@/core/request';

import { fetchPerpsEvents } from './perpsEvents';

jest.mock('@/core/request', () => ({
  openapi: { request: { get: jest.fn() } },
}));

const mockGet = openapi.request.get as jest.Mock;

describe('fetchPerpsEvents', () => {
  it('rejects a non-list body instead of reporting no events', async () => {
    mockGet.mockResolvedValueOnce({ data: { error: 'bad gateway' } });
    await expect(fetchPerpsEvents('en-US')).rejects.toThrow();
  });

  it('drops unusable items and fills the fields a response may omit', async () => {
    mockGet.mockResolvedValueOnce({
      data: [
        { id: 'a', type: 'maintenance', title: '{time}', start_at: 1 },
        { id: 'b', type: 'listing', title: null },
        null,
      ],
    });
    await expect(fetchPerpsEvents('en-US')).resolves.toEqual([
      {
        content: '',
        end_at: null,
        id: 'a',
        source_url: '',
        start_at: 1,
        symbols: [],
        title: '{time}',
        type: 'maintenance',
        type_label: '',
      },
    ]);
  });
});
