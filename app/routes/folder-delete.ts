import { data, type MiddlewareFunction } from 'react-router';
import { z } from 'zod';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { deleteFolder } from '~/services/document';
import { validateForm } from '~/utils/form';
import type { Route } from './+types/folder-delete';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

const formSchema = z.object({});

/**
 * Deletes a folder of the user's own, not the documents in it. Posted to
 * from the folder's menu in the sidebar's folder switch, which switches
 * to All Docs once the answer is back.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  const form = await validateForm(request, formSchema);

  if (!form.ok) {
    throw data('Bad Request', { status: 400 });
  }

  if (!await deleteFolder(user, params.id)) {
    throw data('Not Found', { status: 404 });
  }

  return { ok: true as const, id: params.id };
}
