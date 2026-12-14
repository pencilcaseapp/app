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
 * people of every folder along. A folder the user is not in answers
 * 404 instead of throwing it: the load runs in the background, and an
 * error would take the whole page down.
 */
export async function loader({
  request,
  params,
  context,
}: Route.LoaderArgs) {
  const user = context.get(userSessionContext);
  const people = await listFolderPeople(user, params.id);

  if (!people) {
    return data(null, { status: 404 });
  }

  const folderUrl = href('/folder/:id', { id: params.id });

  return {
    people,
    shareUrl: new URL(folderUrl, request.url).toString(),
  };
}

const CHANGES_PEOPLE = /^\/folders\/[^/]+\/(invite$|people\/)/;

/**
 * The folder menu keeps the people it loaded for as long as the folder
 * is open, so they only load again after an invite or a removal, and
 * not after every action in the app. Leaving or deleting the folder in
 * particular must not load them again: the folder is gone by then.
 */
export function shouldRevalidate({
  formAction,
}: ShouldRevalidateFunctionArgs) {
  return formAction !== undefined && CHANGES_PEOPLE.test(formAction);
}
