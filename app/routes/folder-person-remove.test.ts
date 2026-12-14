// @vitest-environment node

import { RouterContextProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { userSessionContext } from '~/contexts/user-session';
import { userFixture } from '~/test/fixtures/user';
import { action } from './folder-person-remove';
import type { Route } from './+types/folder-person-remove';

const removeFolderPersonMock = vi.fn();
vi.mock('~/services/document', () => ({
  removeFolderPerson: (...args: unknown[]) => removeFolderPersonMock(...args),
}));

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';
const personId = '5c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

beforeEach(() => {
  vi.clearAllMocks();
});

function callAction() {
  const formData = new FormData();
  formData.set('csrf', 'test-token');

  const request = new Request(
    `http://localhost/folders/${folderId}/people/${personId}/remove`,
    { method: 'POST', body: formData },
  );
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);

  return action({
    request,
    url: new URL(request.url),
    pattern: '/folders/:id/people/:personId/remove',
    params: { id: folderId, personId },
    context,
  } as Route.ActionArgs);
}

test('takes the person out of the folder', async () => {
  removeFolderPersonMock.mockResolvedValue(true);

  expect(await callAction()).toStrictEqual({ ok: true });
  expect(removeFolderPersonMock)
    .toHaveBeenCalledWith(userFixture, folderId, personId);
});

test('responds with 404 when nobody was removed', async () => {
  removeFolderPersonMock.mockResolvedValue(false);

  await expect(callAction()).rejects.toMatchObject({
    init: { status: 404 },
  });
});
