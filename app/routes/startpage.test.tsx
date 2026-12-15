import { href, RouterContextProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { userSessionContext } from '~/contexts/user-session';
import { documentFixture } from '~/test/fixtures/document';
import { userFixture } from '~/test/fixtures/user';
import { renderRoute } from '~/utils/testing';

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

const getRecentDocumentMock = vi.fn();
const getFolderSwitchDocumentIdMock = vi.fn();
vi.mock('~/services/document', async () => ({
  getRecentDocument: (userId: string, folder: string) =>
    getRecentDocumentMock(userId, folder),
  getFolderSwitchDocumentId: (...args: unknown[]) =>
    getFolderSwitchDocumentIdMock(...args),
}));

const readUserPrefsMock = vi.fn();
vi.mock('~/utils/user-prefs-cookie', async () => ({
  readUserPrefs: () => readUserPrefsMock(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  readUserPrefsMock.mockResolvedValue({ sidebarOpen: true, folder: 'all' });
});

test('redirects to new doc if user session exists but no documents', async () => {
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);
  getRecentDocumentMock.mockResolvedValue(undefined);

  await renderRoute('/', {
    params: {},
    context,
  });

  expect(redirectMock).toHaveBeenCalledWith('/new');
});

test('redirects to the recent doc of the folder last opened', async () => {
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);
  const folder = '9b2f0a4e-3c1d-4f5e-8a7b-6c5d4e3f2a1b';
  readUserPrefsMock.mockResolvedValue({ sidebarOpen: true, folder });
  getRecentDocumentMock.mockResolvedValue({ ...documentFixture, id: 'doc-1' });

  await renderRoute('/', {
    params: {},
    context,
  });

  expect(getRecentDocumentMock).toHaveBeenCalledWith(userFixture.id, folder);
  expect(redirectMock).toHaveBeenCalledWith(
    href('/doc/:id', { id: 'doc-1' }),
  );
});

test('prefers the folder its URL names over the cookie', async () => {
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);
  getRecentDocumentMock.mockResolvedValue({ ...documentFixture, id: 'doc-1' });

  await renderRoute('/', {
    params: {},
    context,
    searchParams: { folder: 'shared' },
  });

  expect(getRecentDocumentMock)
    .toHaveBeenCalledWith(userFixture.id, 'shared');
  expect(redirectMock).toHaveBeenCalledWith('/doc/doc-1?folder=shared');
});

test('hands its search params on to the document it opens', async () => {
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);
  getRecentDocumentMock.mockResolvedValue({ ...documentFixture, id: 'doc-1' });

  await renderRoute('/', {
    params: {},
    context,
    searchParams: { toastSuccess: 'Welcome back' },
  });

  expect(redirectMock).toHaveBeenCalledWith('/doc/doc-1?toastSuccess=Welcome+back');
});

test('opens the document a folder switch picks for the open one', async () => {
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);
  getFolderSwitchDocumentIdMock.mockResolvedValue('doc-2');

  await renderRoute('/', {
    params: {},
    context,
    searchParams: { folder: 'shared', openDocument: 'doc-1' },
  });

  expect(getFolderSwitchDocumentIdMock)
    .toHaveBeenCalledWith(userFixture.id, 'shared', 'doc-1');
  expect(getRecentDocumentMock).not.toHaveBeenCalled();
  expect(redirectMock).toHaveBeenCalledWith('/doc/doc-2?folder=shared');
});
