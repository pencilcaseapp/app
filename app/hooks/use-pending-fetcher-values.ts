import { useFetchers } from 'react-router';

/**
 * What the fetchers still on their way are posting in `field`, by the
 * rest of their key after `prefix`, so a list can show a change ahead of
 * the action and the reload it sets off.
 */
export function usePendingFetcherValues(prefix: string, field: string) {
  const fetchers = useFetchers();
  const values = new Map<string, string>();

  for (const fetcher of fetchers) {
    const value = fetcher.formData?.get(field);

    if (fetcher.key.startsWith(prefix) && typeof value === 'string') {
      values.set(fetcher.key.slice(prefix.length), value);
    }
  }

  return values;
}
