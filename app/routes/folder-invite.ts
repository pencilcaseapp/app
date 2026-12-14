import { data, type MiddlewareFunction } from 'react-router';
import { folderInviteFormSchema } from '~/components/share-folder-dialog/folder-invite-form';
import { documentInviteCopies, folderCopies } from '~/constants/document';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { InviteError, inviteToFolder } from '~/services/document';
import { validateResourceForm } from '~/utils/form';
import type { Route } from './+types/folder-invite';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

const inviteErrorMessages = {
  [InviteError.SubscriptionRequired]:
    documentInviteCopies.subscriptionRequired,
  [InviteError.Owner]: documentInviteCopies.owner,
  [InviteError.TooManyInvites]: documentInviteCopies.tooManyInvites,
  [InviteError.AlreadyInvited]: folderCopies.alreadyInvited,
};

/**
 * Invites an address to a folder the user is in. Posted to from the
 * share folder dialog, which shows the reason when no invite went out.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  const form = await validateResourceForm(request, folderInviteFormSchema);

  const [error, result] = await inviteToFolder({
    folderId: params.id,
    user,
    email: form.email,
  });

  if (error === InviteError.PermissionDenied) {
    throw data('Not Found', { status: 404 });
  }

  if (error !== null) {
    return data(
      { ok: false as const, error: inviteErrorMessages[error] },
      { status: 400 },
    );
  }

  return { ok: true as const, invited: { email: result.email } };
}
