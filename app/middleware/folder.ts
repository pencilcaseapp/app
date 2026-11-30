import {
  redirect,
  type DataStrategyResult,
  type MiddlewareFunction,
} from 'react-router';
import { SearchParamNavigation } from '~/constants/search-params';
import {
  optionalUserSessionContext,
  sessionCookieHeaderContext,
} from '~/contexts/user-session';
import { getFolderSearchParam } from '~/utils/document-folder';
import { readUserPrefs } from '~/utils/user-prefs-cookie';

/**
 * A page opened without a folder, a new tab say, takes the one last
 * picked in any tab into its URL before anything loads. From then on the
 * tab keeps its own folder, so "Create Doc" files the new document in the
 * folder this tab shows, whatever another tab switched to since.
 */
export const openFolderMiddleware: MiddlewareFunction<Response> = async ({
  request,
  url: requestUrl,
  context,
}) => {
  // The page's own address, without the `.data` of a client navigation.
  const url = new URL(requestUrl);

  if (
    request.method !== 'GET'
    || !context.get(optionalUserSessionContext)
    || url.searchParams.has(SearchParamNavigation.Folder)
  ) {
    return;
  }

  const { folder } = await readUserPrefs(request);
  const cookieHeader = context.get(sessionCookieHeaderContext);
  url.searchParams.set(SearchParamNavigation.Folder, folder);

  throw redirect(`${url.pathname}${url.search}`, {
    headers: cookieHeader ? { 'set-cookie': cookieHeader } : undefined,
  });
};

/**
 * Each tab keeps its folder in its URL, so it lists the same one after a
 * reload whatever another tab picked since. A link inside the editor
 * names no folder, so a navigation that leaves it out takes along the
 * one the tab is on. Only page loads: a redirect would cut a submission
 * short.
 */
export const keepFolderMiddleware: MiddlewareFunction<
  Record<string, DataStrategyResult>
> = ({ request }) => {
  const url = new URL(request.url);
  const folder = getFolderSearchParam(window.location.href);

  if (
    request.method !== 'GET'
    || !folder
    || url.searchParams.has(SearchParamNavigation.Folder)
  ) {
    return;
  }

  url.searchParams.set(SearchParamNavigation.Folder, folder);
  throw redirect(`${url.pathname}${url.search}`);
};
