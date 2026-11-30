import { data, type MiddlewareFunction } from 'react-router';
import { folderFormSchema } from '~/components/create-folder-dialog/create-folder-dialog';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { renameFolder } from '~/services/document';
import { validateForm } from '~/utils/form';
import type { Route } from './+types/folder-rename';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * Renames a folder of the user's own. Posted to from the folder's menu
 * in the sidebar's folder switch, which shows the new name while this
 * runs.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  const form = await validateForm(request, folderFormSchema);

  if (!form.ok) {
    throw data('Bad Request', { status: 400 });
  }

  const folder = await renameFolder(user, params.id, form.data.name);

  if (!folder) {
    throw data('Not Found', { status: 404 });
  }

  return { ok: true as const, folder };
}
