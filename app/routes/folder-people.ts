import {
  data,
  href,
  type MiddlewareFunction,
  type ShouldRevalidateFunctionArgs,
} from 'react-router';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { listFolderPeople } from '~/services/document';
import type { Route } from './+types/folder-people';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * The members of a folder and the addresses invited to it, with the
 * link that opens the folder. The folder menu loads them when it opens,
 * ahead of the share folder dialog, so the sidebar does not carry the
 * people of every folder along.
 */
export async function loader({
  request,
  params,
  context,
}: Route.LoaderArgs) {
  const user = context.get(userSessionContext);
  const people = await listFolderPeople(user, params.id);

  if (!people) {
    throw data('Not Found', { status: 404 });
  }

  const folderUrl = href('/folder/:id', { id: params.id });

  return {
    people,
    shareUrl: new URL(folderUrl, request.url).toString(),
  };
}

/**
 * The folder menu keeps the people it loaded for as long as the folder
 * is open, so they only load again after an action on a folder, such as
 * an invite, and not after every action in the app.
 */
export function shouldRevalidate({
  formAction,
}: ShouldRevalidateFunctionArgs) {
  return formAction?.startsWith('/folders/') ?? false;
}
