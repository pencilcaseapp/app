import { data, type MiddlewareFunction } from 'react-router';
import { z } from 'zod';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { MoveDocumentError, moveDocument } from '~/services/document';
import { validateResourceForm } from '~/utils/form';
import type { Route } from './+types/doc-move';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

// An empty folder takes the document out of its folder.
const formSchema = z.object({
  folderId: z.string(),
});

/**
 * Files one of the user's documents in one of their folders, or takes it
 * out of its folder. Posted to
 * from the row menu in the sidebar, which moves the row optimistically
 * while this runs.
 */
export async function action({ request, params, context }: Route.ActionArgs) {
  const user = context.get(userSessionContext);
  const form = await validateResourceForm(request, formSchema);

  const [error] = await moveDocument(
    params.id,
    user,
    form.folderId || null,
  );

  // Answered rather than thrown: the sidebar takes the row back on its
  // own, where a thrown error would replace the page with the error page.
  if (error === MoveDocumentError.LimitReached) {
    return data({ ok: false as const }, { status: 403 });
  }

  if (error !== null) {
    return data({ ok: false as const }, { status: 404 });
  }

  return { ok: true as const };
}
