import { data, type MiddlewareFunction } from 'react-router';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { deleteFolder } from '~/services/document';
import { emptyFormSchema, validateResourceForm } from '~/utils/form';
import type { Route } from './+types/folder-delete';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * Deletes a folder of the user's own and moves its documents to Deleted.
 * Posted to from the folder's menu in the sidebar's folder switch, which
 * switches to All Docs once the answer is back.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  await validateResourceForm(request, emptyFormSchema);

  const deleted = await deleteFolder(user, params.id);

  if (!deleted) {
    throw data('Not Found', { status: 404 });
  }

  return {
    ok: true as const,
    id: params.id,
    documentIds: deleted.documentIds,
  };
}
