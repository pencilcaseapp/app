import { createCookie, RouterContextProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  optionalUserSessionContext,
  sessionCookieHeaderContext,
} from '~/contexts/user-session';
import { userFixture } from '~/test/fixtures/user';
import { keepFolderMiddleware, openFolderMiddleware } from './folder';

// happy-dom drops `set-cookie` from a response, so the test reads what
// the redirect was handed.
const redirectMock = vi.fn();
vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();

  return {
    ...actual,
    redirect: (url: string, init?: ResponseInit) => {
      redirectMock(url, init);
      return actual.redirect(url, init);
    },
  };
});

function navigate(from: string, to: string, method = 'GET') {
  window.history.replaceState(null, '', from);
  const request = new Request(`http://localhost${to}`, { method });

  return () => keepFolderMiddleware(
    { request } as never,
    undefined as never,
  );
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('keepFolderMiddleware', () => {
  it('takes the folder of the tab along to the next page', () => {
    const middleware = navigate(
      '/doc/a?folder=shared',
      '/doc/b/settings/account?tab=1',
    );

    let response: unknown;
    try {
      middleware();
    }
    catch (error) {
      response = error;
    }

    expect(response).toBeInstanceOf(Response);
    expect((response as Response).headers.get('location'))
      .toBe('/doc/b/settings/account?tab=1&folder=shared');
  });

  it('leaves a page that names a folder alone', () => {
    expect(navigate('/doc/a?folder=shared', '/doc/a?folder=all')())
      .toBeUndefined();
  });

  it('leaves the page alone when the tab names no folder', () => {
    expect(navigate('/doc/a', '/doc/b')()).toBeUndefined();
    expect(navigate('/doc/a?folder=nope', '/doc/b')()).toBeUndefined();
  });

  it('leaves submissions alone', () => {
    expect(navigate('/doc/a?folder=deleted', '/doc/a', 'POST')())
      .toBeUndefined();
  });
});

async function open(
  path: string,
  options: {
    method?: string;
    signedIn?: boolean;
    folderCookie?: string;
    sessionCookie?: string;
  } = {},
) {
  const {
    method = 'GET',
    signedIn = true,
    folderCookie,
    sessionCookie,
  } = options;
  const request = new Request(`http://localhost${path}`, { method });
  if (folderCookie) {
    // happy-dom drops `cookie` when it is passed to the constructor.
    request.headers.set(
      'cookie',
      await createCookie('user-prefs').serialize({ folder: folderCookie }),
    );
  }
  const context = new RouterContextProvider();
  context.set(optionalUserSessionContext, signedIn ? userFixture : null);
  context.set(sessionCookieHeaderContext, sessionCookie ?? null);

  try {
    return await openFolderMiddleware(
      {
        request,
        url: new URL(request.url),
        context,
      } as never,
      undefined as never,
    );
  }
  catch (error) {
    return error;
  }
}

describe('openFolderMiddleware', () => {
  it('writes the folder last picked into the page\'s URL', async () => {
    const response = await open('/doc/a?toastSuccess=hi', {
      folderCookie: 'shared',
    });

    expect(response).toBeInstanceOf(Response);
    expect((response as Response).headers.get('location'))
      .toBe('/doc/a?toastSuccess=hi&folder=shared');
  });

  it('opens all documents without a folder last picked', async () => {
    const response = await open('/new') as Response;

    expect(response.headers.get('location')).toBe('/new?folder=all');
  });

  it('keeps the refreshed session on the redirect', async () => {
    await open('/doc/a', { sessionCookie: 'session=refreshed' });

    expect(redirectMock).toHaveBeenCalledWith('/doc/a?folder=all', {
      headers: { 'set-cookie': 'session=refreshed' },
    });
  });

  it('leaves a page that names a folder alone', async () => {
    expect(await open('/doc/a?folder=all', { folderCookie: 'deleted' }))
      .toBeUndefined();
  });

  it('leaves signed out visitors and submissions alone', async () => {
    expect(await open('/doc/a', { signedIn: false })).toBeUndefined();
    expect(await open('/doc/a', { method: 'POST' })).toBeUndefined();
  });
});
