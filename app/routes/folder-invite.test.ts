// @vitest-environment node

import { RouterContextProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { documentInviteCopies, folderCopies } from '~/constants/document';
import { userSessionContext } from '~/contexts/user-session';
import { InviteError } from '~/services/document';
import { userFixture } from '~/test/fixtures/user';
import { action } from './folder-invite';
import type { Route } from './+types/folder-invite';

const inviteToFolderMock = vi.fn();
vi.mock('~/services/document', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/services/document')>();
  return {
    ...actual,
    inviteToFolder: (...args: unknown[]) => inviteToFolderMock(...args),
  };
});

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';

beforeEach(() => {
  vi.clearAllMocks();
});

function callAction(email: string) {
  const formData = new FormData();
  formData.set('csrf', 'test-token');
  formData.set('email', email);

  const request = new Request(`http://localhost/folders/${folderId}/invite`, {
    method: 'POST',
    body: formData,
  });
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);

  return action({
    request,
    url: new URL(request.url),
    pattern: '/folders/:id/invite',
    params: { id: folderId },
    context,
  } as Route.ActionArgs);
}

test('invites the address and answers with it', async () => {
  inviteToFolderMock.mockResolvedValue([null, { email: 'grace@example.com' }]);

  expect(await callAction('grace@example.com')).toStrictEqual({
    ok: true,
    invited: { email: 'grace@example.com' },
  });
  expect(inviteToFolderMock).toHaveBeenCalledWith({
    folderId,
    user: userFixture,
    email: 'grace@example.com',
  });
});

test.each([
  [InviteError.SubscriptionRequired, documentInviteCopies.subscriptionRequired],
  [InviteError.Owner, documentInviteCopies.owner],
  [InviteError.TooManyInvites, documentInviteCopies.tooManyInvites],
  [InviteError.AlreadyInvited, folderCopies.alreadyInvited],
])('answers with the reason no invite went out (%s)', async (error, copy) => {
  inviteToFolderMock.mockResolvedValue([error]);

  expect(await callAction('grace@example.com')).toMatchObject({
    data: { ok: false, error: copy },
    init: { status: 400 },
  });
});

test('responds with 404 to a folder the user is not in', async () => {
  inviteToFolderMock.mockResolvedValue([InviteError.PermissionDenied]);

  await expect(callAction('grace@example.com')).rejects.toMatchObject({
    init: { status: 404 },
  });
});

test('responds with 400 to something that is no address', async () => {
  await expect(callAction('nope')).rejects.toMatchObject({
    init: { status: 400 },
  });
  expect(inviteToFolderMock).not.toHaveBeenCalled();
});
