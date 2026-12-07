// @vitest-environment node

import { RouterContextProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { folderCopies } from '~/constants/document';
import { userSessionContext } from '~/contexts/user-session';
import { userFixture } from '~/test/fixtures/user';
import { loader } from './folder';
import type { Route } from './+types/folder';

const acceptFolderInviteMock = vi.fn();
const getFolderDocumentIdMock = vi.fn();
vi.mock('~/services/document', () => ({
  acceptFolderInvite: (...args: unknown[]) => acceptFolderInviteMock(...args),
  getFolderDocumentId: (...args: unknown[]) =>
    getFolderDocumentIdMock(...args),
}));

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';
const documentId = '11111111-2222-4333-8444-555555555555';

beforeEach(() => {
  vi.clearAllMocks();
  getFolderDocumentIdMock.mockResolvedValue(documentId);
});

function callLoader() {
  const request = new Request(`http://localhost/folder/${folderId}`);
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);

  return loader({
    request,
    url: new URL(request.url),
    pattern: '/folder/:id',
    params: { id: folderId },
    context,
  } as Route.LoaderArgs);
}

test('accepts the invite and opens the folder', async () => {
  acceptFolderInviteMock.mockResolvedValue(true);

  const response = await callLoader();

  expect(acceptFolderInviteMock).toHaveBeenCalledWith(userFixture, folderId);
  expect(getFolderDocumentIdMock).toHaveBeenCalledWith(userFixture, folderId);
  expect(response.headers.get('Location'))
    .toBe(`/doc/${documentId}?folder=${folderId}`);
});

test('tells whoever is not invited that the folder is not theirs', async () => {
  acceptFolderInviteMock.mockResolvedValue(false);

  const response = await callLoader();
  const location = new URL(
    response.headers.get('Location') ?? '',
    'http://localhost',
  );

  expect(location.pathname).toBe(`/doc/${documentId}`);
  expect(location.searchParams.get('toastDanger'))
    .toBe(folderCopies.notInvited);
  expect(location.searchParams.has('folder')).toBe(false);
});
