import { href, redirect, type MiddlewareFunction } from 'react-router';
import { authMiddleware } from '~/middleware/auth';
import { userSessionContext } from '~/contexts/user-session';
import { createDocument } from '~/services/document';
import { SearchParamNavigation } from '~/constants/search-params';
import { getFolderSearchParam } from '~/utils/document-folder';
import type { Route } from './+types/new';
import { withSearchParams } from '~/utils/url';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * The sidebar opens the upgrade dialog instead of linking here once the
 * free limit is reached, so a free account only lands in the upgrade
 * settings when it comes here some other way. The new document is filed
 * in the folder the tab shows, which the document then opens in.
 */
export async function loader({ request, context }: Route.LoaderArgs) {
  const user = context.get(userSessionContext);
  const folder = getFolderSearchParam(request.url);
  const [error, document] = await createDocument(user, folder);

  if (error !== null) {
    return redirect(href('/upgrade'));
  }

  const documentUrl = href('/doc/:id', { id: document.id });

  if (!folder) {
    return redirect(documentUrl);
  }

  return redirect(withSearchParams(documentUrl, {
    [SearchParamNavigation.Folder]: folder,
  }));
}
