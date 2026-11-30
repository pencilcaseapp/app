// @vitest-environment node

import { RouterContextProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { userSessionContext } from '~/contexts/user-session';
import { userFixture } from '~/test/fixtures/user';
import { action } from './folder-rename';
import type { Route } from './+types/folder-rename';

const renameFolderMock = vi.fn();
vi.mock('~/services/document', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/services/document')>();
  return {
    ...actual,
    renameFolder: (...args: unknown[]) => renameFolderMock(...args),
  };
});

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';

beforeEach(() => {
  vi.clearAllMocks();
});

function callAction(name: string) {
  const formData = new FormData();
  formData.set('csrf', 'test-token');
  formData.set('name', name);

  const request = new Request(`http://localhost/folders/${folderId}/rename`, {
    method: 'POST',
    body: formData,
  });
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);

  return action({
    request,
    url: new URL(request.url),
    pattern: '/folders/:id/rename',
    params: { id: folderId },
    context,
  } as Route.ActionArgs);
}

test('renames the folder and answers with it', async () => {
  const folder = { id: folderId, name: 'Clients' };
  renameFolderMock.mockResolvedValue(folder);

  const result = await callAction('Clients');

  expect(renameFolderMock)
    .toHaveBeenCalledWith(userFixture, folderId, 'Clients');
  expect(result).toStrictEqual({ ok: true, folder });
});

test('responds with 400 to an empty name', async () => {
  await expect(callAction('   ')).rejects.toMatchObject({
    init: { status: 400 },
  });
  expect(renameFolderMock).not.toHaveBeenCalled();
});

test('responds with 404 to a folder that is not the user\'s', async () => {
  renameFolderMock.mockResolvedValue(undefined);

  await expect(callAction('Clients')).rejects.toMatchObject({
    init: { status: 404 },
  });
});
