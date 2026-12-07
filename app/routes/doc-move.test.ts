// @vitest-environment node

import { randomUUID } from 'node:crypto';
import { RouterContextProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { userSessionContext } from '~/contexts/user-session';
import { MoveDocumentError } from '~/services/document';
import { documentFixture } from '~/test/fixtures/document';
import { userFixture } from '~/test/fixtures/user';
import { action } from './doc-move';
import type { Route } from './+types/doc-move';

const moveDocumentMock = vi.fn();
vi.mock('~/services/document', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/services/document')>();
  return {
    ...actual,
    moveDocument: (...args: unknown[]) => moveDocumentMock(...args),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

function callAction(fields: Record<string, string>) {
  const formData = new FormData();
  formData.set('csrf', 'test-token');
  Object.entries(fields).forEach(([key, value]) => formData.set(key, value));

  const request = new Request(
    `http://localhost/doc/${documentFixture.id}/move`,
    { method: 'POST', body: formData },
  );
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);

  return action({
    request,
    url: new URL(request.url),
    pattern: '/doc/:id/move',
    params: { id: documentFixture.id },
    context,
  } as Route.ActionArgs);
}

test('moves the document into the folder for the signed in user', async () => {
  const folderId = randomUUID();
  moveDocumentMock.mockResolvedValue([null]);

  const result = await callAction({ folderId });

  expect(moveDocumentMock)
    .toHaveBeenCalledWith(documentFixture.id, userFixture, folderId);
  expect(result).toStrictEqual({ ok: true });
});

test('takes the document out of its folder without one', async () => {
  moveDocumentMock.mockResolvedValue([null]);

  const result = await callAction({ folderId: '' });

  expect(moveDocumentMock)
    .toHaveBeenCalledWith(documentFixture.id, userFixture, null);
  expect(result).toStrictEqual({ ok: true });
});

test('responds with 404 when the document cannot move there', async () => {
  moveDocumentMock.mockResolvedValue([MoveDocumentError.NotFound]);

  const result = await callAction({ folderId: randomUUID() });

  expect(result).toMatchObject({ data: { ok: false }, init: { status: 404 } });
});

test('responds with 403 when the free plan has no room for it', async () => {
  moveDocumentMock.mockResolvedValue([MoveDocumentError.LimitReached]);

  const result = await callAction({ folderId: '' });

  expect(result).toMatchObject({ data: { ok: false }, init: { status: 403 } });
});

test('responds with 400 without a folder', async () => {
  await expect(callAction({})).rejects.toMatchObject({
    init: { status: 400 },
  });
  expect(moveDocumentMock).not.toHaveBeenCalled();
});
