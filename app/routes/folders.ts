import { data, type MiddlewareFunction } from 'react-router';
import { folderFormSchema } from '~/components/create-folder-dialog/create-folder-dialog';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { createFolder } from '~/services/document';
import { validateForm } from '~/utils/form';
import type { Route } from './+types/folders';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * Creates a folder of the user's own. Posted to from the create folder
 * dialog of the sidebar's folder switch, which opens the folder once
 * the answer is back.
 */
export async function action({ request, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  const form = await validateForm(request, folderFormSchema);

  if (!form.ok) {
    throw data('Bad Request', { status: 400 });
  }

  const folder = await createFolder(user, form.data.name);

  return { ok: true as const, folder };
}
