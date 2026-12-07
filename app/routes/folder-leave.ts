import { data, type MiddlewareFunction } from 'react-router';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { removeFolderMember } from '~/services/document';
import { emptyFormSchema, validateResourceForm } from '~/utils/form';
import type { Route } from './+types/folder-leave';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * Takes the user out of a folder others are in too, whose documents stay
 * for them. Posted to from the folder's menu in the sidebar's folder
 * switch, which switches to All Docs once the answer is back.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  await validateResourceForm(request, emptyFormSchema);

  const left = await removeFolderMember(user, params.id, user.id);

  if (!left) {
    throw data('Not Found', { status: 404 });
  }

  return {
    ok: true as const,
    id: params.id,
    documentIds: left.documentIds,
  };
}
