// @vitest-environment node

import { RouterContextProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { userSessionContext } from '~/contexts/user-session';
import { userFixture } from '~/test/fixtures/user';
import { action } from './folder-delete';
import type { Route } from './+types/folder-delete';

const deleteFolderMock = vi.fn();
vi.mock('~/services/document', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/services/document')>();
  return {
    ...actual,
    deleteFolder: (...args: unknown[]) => deleteFolderMock(...args),
  };
});

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';

beforeEach(() => {
  vi.clearAllMocks();
});

function callAction() {
  const formData = new FormData();
  formData.set('csrf', 'test-token');

  const request = new Request(`http://localhost/folders/${folderId}/delete`, {
    method: 'POST',
    body: formData,
  });
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);

  return action({
    request,
    url: new URL(request.url),
    pattern: '/folders/:id/delete',
    params: { id: folderId },
    context,
  } as Route.ActionArgs);
}

test('deletes the folder', async () => {
  deleteFolderMock.mockResolvedValue(true);

  expect(await callAction()).toStrictEqual({ ok: true, id: folderId });
  expect(deleteFolderMock).toHaveBeenCalledWith(userFixture, folderId);
});

test('responds with 404 to a folder that is not the user\'s', async () => {
  deleteFolderMock.mockResolvedValue(false);

  await expect(callAction()).rejects.toMatchObject({
    init: { status: 404 },
  });
});
