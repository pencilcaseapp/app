// @vitest-environment node

import { RouterContextProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { folderCopies } from '~/constants/document';
import { userSessionContext } from '~/contexts/user-session';
import { CreateFolderError } from '~/services/document';
import { userFixture } from '~/test/fixtures/user';
import { action } from './folders';
import type { Route } from './+types/folders';

const createFolderMock = vi.fn();
vi.mock('~/services/document', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/services/document')>();
  return {
    ...actual,
    createFolder: (...args: unknown[]) => createFolderMock(...args),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

function callAction(name: string) {
  const formData = new FormData();
  formData.set('csrf', 'test-token');
  formData.set('name', name);

  const request = new Request('http://localhost/folders', {
    method: 'POST',
    body: formData,
  });
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);

  return action({
    request,
    url: new URL(request.url),
    pattern: '/folders',
    params: {},
    context,
  } as Route.ActionArgs);
}

test('creates the folder and answers with it', async () => {
  const folder = { id: '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c', name: 'Work' };
  createFolderMock.mockResolvedValue([null, folder]);

  const result = await callAction('Work');

  expect(createFolderMock).toHaveBeenCalledWith(userFixture, 'Work');
  expect(result).toStrictEqual({ ok: true, folder });
});

test('responds with 403 and the limit at the free folder limit', async () => {
  createFolderMock.mockResolvedValue([CreateFolderError.LimitReached]);

  const result = await callAction('Work');

  expect(result).toMatchObject({
    data: { ok: false, error: folderCopies.limitReached },
    init: { status: 403 },
  });
});

test('responds with 400 to an empty name', async () => {
  await expect(callAction('   ')).rejects.toMatchObject({
    init: { status: 400 },
  });
  expect(createFolderMock).not.toHaveBeenCalled();
});
