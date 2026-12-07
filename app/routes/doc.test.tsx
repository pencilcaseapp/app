import {
  RouterContextProvider,
  type ShouldRevalidateFunctionArgs,
} from 'react-router';
import { userEvent } from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { documentInviteCopies } from '~/constants/document';
import {
  optionalUserSessionContext,
  userSessionContext,
} from '~/contexts/user-session';
import {
  InviteCollaboratorError,
  OpenDocumentError,
} from '~/services/document';
import { documentFixture } from '~/test/fixtures/document';
import { userFixture } from '~/test/fixtures/user';
import { renderRoute } from '~/utils/testing';
import { action, shouldRevalidate } from './doc';
import type { Route } from './+types/doc';

const redirectMock = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return {
    ...actual,
    redirect: (url: string, init?: number | ResponseInit) => {
      redirectMock(url);
      return actual.redirect(url, init);
    },
  };
});

const openDocumentMock = vi.fn();
const inviteCollaboratorMock = vi.fn();
const listInvitedCollaboratorsMock = vi.fn();
vi.mock('~/services/document', async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual as object,
    openDocument: (...args: unknown[]) => openDocumentMock(...args),
    inviteCollaborator: (...args: unknown[]) =>
      inviteCollaboratorMock(...args),
    listInvitedCollaborators: (...args: unknown[]) =>
      listInvitedCollaboratorsMock(...args),
  };
});

const documentUrl = `/doc/${documentFixture.id}`;

beforeEach(() => {
  vi.clearAllMocks();
  listInvitedCollaboratorsMock.mockResolvedValue([]);
});

function renderDoc(context: RouterContextProvider) {
  return renderRoute('/doc/:id', {
    params: { id: documentFixture.id },
    context,
  });
}

function openedDocument(overrides?: Partial<{
  isOwner: boolean;
  owners: { name: string | null; email: string }[];
  linkShared: boolean;
  deleted: boolean;
  readOnly: boolean;
  hasJoined: boolean;
}>) {
  const deleted = overrides?.deleted ?? false;

  return [null, {
    title: documentFixture.title,
    linkShared: false,
    linkAccess: 'view',
    isOwner: true,
    owners: [{ name: 'Ada Lovelace', email: 'ada@example.com' }],
    deleted,
    // A deleted document opens read-only, the way the service reports it.
    readOnly: deleted,
    hasJoined: false,
    ...overrides,
  }];
}

test('opens the document for the signed in viewer', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue(openedDocument());

  const { queryByText } = await renderDoc(context);

  expect(openDocumentMock)
    .toHaveBeenCalledWith(documentFixture.id, userFixture);
  expect(queryByText('Permission Denied')).not.toBeInTheDocument();
  expect(redirectMock).not.toHaveBeenCalled();
});

test('lists the invited people for the owner', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue(openedDocument());
  listInvitedCollaboratorsMock.mockResolvedValue([{
    id: 'a1b2c3d4-0000-4000-8000-000000000000',
    name: null,
    email: 'grace@example.com',
    access: 'edit',
    pending: true,
  }]);

  const { findByText } = await renderDoc(context);

  expect(listInvitedCollaboratorsMock)
    .toHaveBeenCalledWith(documentFixture.id);
  expect(await findByText('Share')).toBeInTheDocument();
});

test('shows a signed out visitor no Share', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, null);
  openDocumentMock.mockResolvedValue(
    openedDocument({ isOwner: false, linkShared: true }),
  );

  const { queryByRole } = await renderDoc(context);

  expect(queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
});

test('shows Share without its controls to a signed in viewer', async () => {
  const user = userEvent.setup();
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue(
    openedDocument({ isOwner: false, linkShared: true }),
  );

  const { findByRole } = await renderDoc(context);
  await user.click(await findByRole('button', { name: 'Share' }));

  // happy-dom hides the panel's popper once it settles.
  expect(await findByRole('switch', { hidden: true }))
    .toHaveAttribute('aria-disabled', 'true');
});

test('does not look the invited people up for a visitor through the link', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue(
    openedDocument({ isOwner: false, owners: [], linkShared: true }),
  );

  await renderDoc(context);

  expect(listInvitedCollaboratorsMock).not.toHaveBeenCalled();
});

test('lists the people with access for somebody invited', async () => {
  const user = userEvent.setup();
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue(
    openedDocument({ isOwner: false }),
  );

  const { findByRole, findByText } = await renderDoc(context);
  await user.click(await findByRole('button', { name: 'Share' }));

  expect(listInvitedCollaboratorsMock)
    .toHaveBeenCalledWith(documentFixture.id);
  expect(await findByText('Ada Lovelace')).toBeInTheDocument();
});

test('shows no Report in the top bar', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue(
    openedDocument({ isOwner: false, linkShared: true }),
  );

  const { queryByRole } = await renderDoc(context);

  expect(queryByRole('button', { name: 'Report' })).not.toBeInTheDocument();
});

test('offers Share to the owner', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue(openedDocument());

  const { findByRole } = await renderDoc(context);

  expect(await findByRole('button', { name: 'Share' })).toBeInTheDocument();
});

test('renders not found state', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue([OpenDocumentError.NotFound]);

  const { findByText } = await renderDoc(context);

  expect(await findByText('Not Found')).toBeInTheDocument();
});

test('renders permission denied state', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue([OpenDocumentError.PermissionDenied]);

  const { findByText } = await renderDoc(context);

  expect(await findByText('Permission Denied')).toBeInTheDocument();
});

test('opens settings over the permission denied state', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  context.set(userSessionContext, userFixture);
  openDocumentMock.mockResolvedValue([OpenDocumentError.PermissionDenied]);

  const { findByRole, findByText } = await renderRoute(
    '/doc/:id/settings',
    { params: { id: documentFixture.id }, context, parentRoute: '/doc/:id' },
  );

  expect(await findByText('Permission Denied')).toBeInTheDocument();
  expect(
    await findByRole('dialog', { name: 'Settings' }),
  ).toBeInTheDocument();
});

test('opens settings over the not found state', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  context.set(userSessionContext, userFixture);
  openDocumentMock.mockResolvedValue([OpenDocumentError.NotFound]);

  const { findByRole, findByText } = await renderRoute(
    '/doc/:id/settings',
    { params: { id: documentFixture.id }, context, parentRoute: '/doc/:id' },
  );

  expect(await findByText('Not Found')).toBeInTheDocument();
  expect(
    await findByRole('dialog', { name: 'Settings' }),
  ).toBeInTheDocument();
});

test('sends an anonymous visitor to sign in', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, null);
  openDocumentMock.mockResolvedValue([OpenDocumentError.PermissionDenied]);

  await renderDoc(context);

  await vi.waitFor(() => {
    expect(redirectMock)
      .toHaveBeenCalledWith(`/signin?returnUrl=${encodeURIComponent(documentUrl)}`);
  });
});

test('redirects an id in capitals to the document itself', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue(openedDocument());

  await renderRoute('/doc/:id', {
    params: { id: documentFixture.id.toUpperCase() },
    context,
  });

  await vi.waitFor(() => {
    expect(redirectMock).toHaveBeenCalledWith(documentUrl);
  });
});

test('redirects a visitor who just joined to refresh the nav', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock
    .mockResolvedValueOnce(
      openedDocument({ isOwner: false, linkShared: true, hasJoined: true }),
    )
    .mockResolvedValue(openedDocument({ isOwner: false, linkShared: true }));

  await renderDoc(context);

  await vi.waitFor(() => {
    expect(redirectMock).toHaveBeenCalledWith(documentUrl);
  });
});

test('lets an anonymous visitor read a shared document', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, null);
  openDocumentMock.mockResolvedValue(
    openedDocument({ isOwner: false, linkShared: true }),
  );

  const { queryByText } = await renderDoc(context);

  expect(openDocumentMock)
    .toHaveBeenCalledWith(documentFixture.id, undefined);
  expect(queryByText('Permission Denied')).not.toBeInTheDocument();
  expect(redirectMock).not.toHaveBeenCalled();
});

test('opens a deleted document read-only with a notice', async () => {
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, userFixture);
  openDocumentMock.mockResolvedValue(openedDocument({ deleted: true }));

  const { findByText, queryByRole, container } = await renderDoc(context);

  expect(await findByText('This document is deleted and will be removed for good in 30 days.'))
    .toBeInTheDocument();
  expect(queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
  await vi.waitFor(() => {
    expect(container.querySelector('[contenteditable="false"]'))
      .toBeInTheDocument();
  });
});

function callAction(
  fields: Record<string, string>,
  user: typeof userFixture | null = userFixture,
) {
  const formData = new FormData();
  formData.set('csrf', 'test-token');

  for (const [key, value] of Object.entries(fields)) {
    formData.set(key, value);
  }

  const request = new Request(`http://localhost${documentUrl}`, {
    method: 'POST',
    body: formData,
  });
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, user);

  return action({
    request,
    url: new URL(request.url),
    pattern: '/doc/:id',
    params: { id: documentFixture.id },
    context,
  } as Route.ActionArgs);
}

test('invites the address for the signed in user', async () => {
  inviteCollaboratorMock
    .mockResolvedValue([null, { email: 'grace@example.com' }]);

  const result = await callAction({
    email: 'grace@example.com',
    access: 'view',
  });

  expect(inviteCollaboratorMock).toHaveBeenCalledWith({
    documentId: documentFixture.id,
    user: userFixture,
    email: 'grace@example.com',
    access: 'view',
  });
  expect(result).toStrictEqual({
    ok: true,
    invited: { email: 'grace@example.com' },
  });
});

test('returns the form state for an address that is not one', async () => {
  const result = await callAction({ email: 'grace', access: 'view' });

  expect(result).toMatchObject({
    values: { email: 'grace', access: 'view' },
  });
  expect(inviteCollaboratorMock).not.toHaveBeenCalled();
});

test('puts a refused invite on the address field', async () => {
  inviteCollaboratorMock
    .mockResolvedValue([InviteCollaboratorError.AlreadyInvited]);

  const result = await callAction({
    email: 'grace@example.com',
    access: 'edit',
  });

  expect(result).toMatchObject({
    errorMap: {
      onServer: {
        fields: {
          email: { message: documentInviteCopies.alreadyInvited },
        },
      },
    },
  });
});

test('tells the owner when they sent too many invites', async () => {
  inviteCollaboratorMock
    .mockResolvedValue([InviteCollaboratorError.TooManyInvites]);

  const result = await callAction({
    email: 'grace@example.com',
    access: 'edit',
  });

  expect(result).toMatchObject({
    errorMap: {
      onServer: {
        fields: {
          email: { message: documentInviteCopies.tooManyInvites },
        },
      },
    },
  });
});

test('responds with 403 when the service denies the user', async () => {
  inviteCollaboratorMock
    .mockResolvedValue([InviteCollaboratorError.PermissionDenied]);

  await expect(callAction({ email: 'grace@example.com', access: 'edit' }))
    .rejects.toMatchObject({ init: { status: 403 } });
});

test('responds with 403 for an anonymous visitor', async () => {
  await expect(callAction({ email: 'grace@example.com', access: 'edit' }, null))
    .rejects.toMatchObject({ init: { status: 403 } });
  expect(inviteCollaboratorMock).not.toHaveBeenCalled();
});

function revalidates(formAction: string) {
  const url = new URL(`http://localhost/doc/${documentFixture.id}`);
  const params = { id: documentFixture.id };

  return shouldRevalidate({
    currentUrl: url,
    currentParams: params,
    nextUrl: url,
    nextParams: params,
    formAction,
    defaultShouldRevalidate: true,
  } as ShouldRevalidateFunctionArgs);
}

test('does not reload the document the viewer just left or deleted', () => {
  expect(revalidates(`/doc/${documentFixture.id}/leave`)).toBe(false);
  expect(revalidates(`/doc/${documentFixture.id}/delete`)).toBe(false);
});

test('revalidates after leaving or deleting another document', () => {
  expect(revalidates('/doc/22222222-2222-2222-2222-222222222222/leave'))
    .toBe(true);
  expect(revalidates('/doc/22222222-2222-2222-2222-222222222222/delete'))
    .toBe(true);
  expect(revalidates(`/doc/${documentFixture.id}/restore`)).toBe(true);
});
