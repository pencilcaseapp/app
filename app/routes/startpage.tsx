import { href, redirect, type MiddlewareFunction } from 'react-router';
import type { Route } from './+types/startpage';
import { userSessionContext } from '~/contexts/user-session';
import { getRecentDocument } from '~/services/document';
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
  const document = await getRecentDocument(user.id, folder);
  const { search } = new URL(request.url);

  if (document) {
    return redirect(href('/doc/:id', { id: document.id }) + search);
  }

  return redirect(href('/new'));
}
