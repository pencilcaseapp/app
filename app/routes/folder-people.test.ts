// @vitest-environment node

import {
  RouterContextProvider,
  type ShouldRevalidateFunctionArgs,
} from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { userSessionContext } from '~/contexts/user-session';
import { userFixture } from '~/test/fixtures/user';
import { loader, shouldRevalidate } from './folder-people';
import type { Route } from './+types/folder-people';

const listFolderPeopleMock = vi.fn();
vi.mock('~/services/document', () => ({
  listFolderPeople: (...args: unknown[]) => listFolderPeopleMock(...args),
}));

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';

beforeEach(() => {
  vi.clearAllMocks();
});

function callLoader() {
  const request = new Request(
    `https://app.pencilcase.test/folders/${folderId}/people`,
  );
  const context = new RouterContextProvider();
  context.set(userSessionContext, userFixture);

  return loader({
    request,
    url: new URL(request.url),
    pattern: '/folders/:id/people',
    params: { id: folderId },
    context,
  } as Route.LoaderArgs);
}

test('answers with the people of the folder and its link', async () => {
  const people = [{
    id: '5c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f',
    name: 'Ada',
    email: 'ada@example.com',
    pending: false,
    isSelf: true,
  }];
  listFolderPeopleMock.mockResolvedValue(people);

  expect(await callLoader()).toStrictEqual({
    people,
    shareUrl: `https://app.pencilcase.test/folder/${folderId}`,
  });
  expect(listFolderPeopleMock).toHaveBeenCalledWith(userFixture, folderId);
});

test('answers 404 without throwing for a folder the user is not in', async () => {
  listFolderPeopleMock.mockResolvedValue(undefined);

  expect(await callLoader()).toMatchObject({
    data: null,
    init: { status: 404 },
  });
});

function revalidates(formAction?: string) {
  return shouldRevalidate({ formAction } as ShouldRevalidateFunctionArgs);
}

test('loads the people again after an invite or a removal', () => {
  expect(revalidates(`/folders/${folderId}/invite`)).toBe(true);
  expect(revalidates(
    `/folders/${folderId}/people/5c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f/remove`,
  )).toBe(true);
});

test('does not load the people of a folder that was left or deleted', () => {
  expect(revalidates(`/folders/${folderId}/leave`)).toBe(false);
  expect(revalidates(`/folders/${folderId}/delete`)).toBe(false);
});

test('keeps the people it has after an action on something else', () => {
  expect(revalidates(`/folders/${folderId}/rename`)).toBe(false);
  expect(revalidates('/doc/22222222-2222-2222-2222-222222222222/pin'))
    .toBe(false);
  expect(revalidates()).toBe(false);
});
