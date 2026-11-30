/**
 * A page's address without its search, which carries the tab's folder:
 * the address of the document itself, to share or open again.
 */
export function withoutSearch(url: string) {
  const { origin, pathname } = new URL(url);

  return `${origin}${pathname}`;
}
