import { data, type MiddlewareFunction } from 'react-router';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { removeFolderPerson } from '~/services/document';
import { emptyFormSchema, validateResourceForm } from '~/utils/form';
import type { Route } from './+types/folder-person-remove';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * Takes a member out of a folder, or takes back an invite to it. Posted
 * to from the people list of the share folder dialog by any member, on
 * any plan.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  await validateResourceForm(request, emptyFormSchema);

  const removed = await removeFolderPerson(user, params.id, params.personId);

  if (!removed) {
    throw data('Not Found', { status: 404 });
  }

  return { ok: true as const };
}
