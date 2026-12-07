// @vitest-environment node

import { RouterContextProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { userSessionContext } from '~/contexts/user-session';
import { userFixture } from '~/test/fixtures/user';
import { action } from './folder-leave';
import type { Route } from './+types/folder-leave';

const removeFolderMemberMock = vi.fn();
vi.mock('~/services/document', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/services/document')>();
  return {
    ...actual,
    removeFolderMember: (...args: unknown[]) =>
      removeFolderMemberMock(...args),
  };
});

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';

beforeEach(() => {
  vi.clearAllMocks();
});

function callAction() {
  const formData = new FormData();
  formData.set('csrf', 'test-token');

  const request = new Request(`http://localhost/folders/${folderId}/leave`, {
    method: 'POST',
    body: formData,
  });
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);

  return action({
    request,
    url: new URL(request.url),
    pattern: '/folders/:id/leave',
    params: { id: folderId },
    context,
  } as Route.ActionArgs);
}

test('takes the user out of the folder and answers with its documents', async () => {
  const documentId = '5c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
  removeFolderMemberMock.mockResolvedValue({ documentIds: [documentId] });

  expect(await callAction()).toStrictEqual({
    ok: true,
    id: folderId,
    documentIds: [documentId],
  });
  expect(removeFolderMemberMock)
    .toHaveBeenCalledWith(userFixture, folderId, userFixture.id);
});

test('responds with 404 to a folder the user cannot leave', async () => {
  removeFolderMemberMock.mockResolvedValue(undefined);

  await expect(callAction()).rejects.toMatchObject({
    init: { status: 404 },
  });
});
