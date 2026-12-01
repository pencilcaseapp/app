import { data, type MiddlewareFunction } from 'react-router';
import { folderFormSchema } from '~/components/create-folder-dialog/create-folder-dialog';
import { folderCopies } from '~/constants/document';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { createFolder } from '~/services/document';
import { validateResourceForm } from '~/utils/form';
import type { Route } from './+types/folders';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * Creates a folder of the user's own. Posted to from the create folder
 * dialog of the sidebar's folder switch, which opens the folder once
 * the answer is back. The sidebar opens the upgrade dialog instead once
 * a free account has all its folders, so the limit only answers here
 * when the sidebar did not know yet.
 */
export async function action({ request, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  const form = await validateResourceForm(request, folderFormSchema);

  const [error, folder] = await createFolder(user, form.name);

  if (error !== null) {
    return data(
      { ok: false as const, error: folderCopies.limitReached },
      { status: 403 },
    );
  }

  return { ok: true as const, folder };
}
