import { renderHook } from '@testing-library/react';
import { useFetchers } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { usePendingFetcherValues } from './use-pending-fetcher-values';

vi.mock('react-router', () => ({ useFetchers: vi.fn() }));

type Fetchers = ReturnType<typeof useFetchers>;

function mockFetchers(fetchers: { key: string; fields?: object }[]) {
  vi.mocked(useFetchers).mockReturnValue(fetchers.map(fetcher => ({
    key: fetcher.key,
    formData: fetcher.fields && toFormData(fetcher.fields),
  })) as Fetchers);
}

function toFormData(fields: object) {
  const formData = new FormData();

  for (const [name, value] of Object.entries(fields)) {
    formData.set(name, value);
  }

  return formData;
}

describe('usePendingFetcherValues', () => {
  it('maps what follows the prefix to the posted value', () => {
    mockFetchers([
      { key: 'move:1', fields: { folderId: 'a' } },
      { key: 'move:2', fields: { folderId: '' } },
    ]);

    const { result } = renderHook(
      () => usePendingFetcherValues('move:', 'folderId'),
    );

    expect([...result.current]).toStrictEqual([['1', 'a'], ['2', '']]);
  });

  it('leaves out the fetchers of another prefix', () => {
    mockFetchers([{ key: 'pin:1', fields: { folderId: 'a' } }]);

    const { result } = renderHook(
      () => usePendingFetcherValues('move:', 'folderId'),
    );

    expect(result.current.size).toBe(0);
  });

  it('leaves out a fetcher that posts nothing in the field', () => {
    mockFetchers([
      { key: 'move:1' },
      { key: 'move:2', fields: { name: 'a' } },
    ]);

    const { result } = renderHook(
      () => usePendingFetcherValues('move:', 'folderId'),
    );

    expect(result.current.size).toBe(0);
  });
});
