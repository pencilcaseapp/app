import { data, type MiddlewareFunction } from 'react-router';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { deleteDocument } from '~/services/document';
import { emptyFormSchema, validateResourceForm } from '~/utils/form';
import type { Route } from './+types/doc-delete';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * Soft deletes the document for its owner. Posted to from the sidebar's
 * delete dialog; the fetcher revalidates the navigation afterwards.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  await validateResourceForm(request, emptyFormSchema);

  const [error, result] = await deleteDocument(params.id, user.id);

  if (error !== null) {
    throw data('Forbidden', { status: 403 });
  }

  return { ok: true as const, id: result.id };
}
