import { href, redirect, type MiddlewareFunction } from 'react-router';
import { folderCopies } from '~/constants/document';
import {
  SearchParamNavigation,
  SearchParamToast,
} from '~/constants/search-params';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import {
  acceptFolderInvite,
  getFolderDocumentId,
} from '~/services/document';
import { withSearchParams } from '~/utils/url';
import type { Route } from './+types/folder';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * The address of a folder, which the invite e-mail and the share
 * dialog's link point at. Whoever is invited to the folder becomes a
 * member by opening it, after signing in if need be, and lands on a
 * document with the folder open. Everybody else is told it is not
 * theirs.
 */
export async function loader({ params, context }: Route.LoaderArgs) {
  const user = context.get(userSessionContext);
  const isMember = await acceptFolderInvite(user, params.id);
  const documentId = await getFolderDocumentId(user, params.id);
  const documentUrl = href('/doc/:id', { id: documentId });

  if (!isMember) {
    return redirect(withSearchParams(documentUrl, {
      [SearchParamToast.ToastDanger]: folderCopies.notInvited,
    }));
  }

  return redirect(withSearchParams(documentUrl, {
    [SearchParamNavigation.Folder]: params.id,
  }));
}
