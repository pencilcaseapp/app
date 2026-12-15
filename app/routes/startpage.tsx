import { href, redirect, type MiddlewareFunction } from 'react-router';
import type { Route } from './+types/startpage';
import { SearchParamNavigation } from '~/constants/search-params';
import { userSessionContext } from '~/contexts/user-session';
import {
  getFolderSwitchDocumentId,
  getRecentDocument,
} from '~/services/document';
import { authMiddleware } from '~/middleware/auth';
import { getFolderSearchParam } from '~/utils/document-folder';
import { readUserPrefs } from '~/utils/user-prefs-cookie';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

// The search params ride along, so a toast handed to the start page shows
// on the document it opens.
export async function loader({ request, context }: Route.LoaderArgs) {
  const user = context.get(userSessionContext);
  const prefs = await readUserPrefs(request);
  const folder = getFolderSearchParam(request.url) ?? prefs.folder;
  const url = new URL(request.url);
  // The sidebar switching to another folder names the document it has
  // open, which stays open if it belongs there.
  const openDocumentId
    = url.searchParams.get(SearchParamNavigation.OpenDocument);
  url.searchParams.delete(SearchParamNavigation.OpenDocument);

  if (openDocumentId) {
    const documentId
      = await getFolderSwitchDocumentId(user.id, folder, openDocumentId);
    return redirect(href('/doc/:id', { id: documentId }) + url.search);
  }

  const document = await getRecentDocument(user.id, folder);

  if (document) {
    return redirect(href('/doc/:id', { id: document.id }) + url.search);
  }

  return redirect(href('/new'));
}
