import { describe, expect, it } from 'vitest';
import { createTestFolder } from '~/test/data-factories/folder';
import { createTestUser } from '~/test/data-factories/user';
import {
  createFolder,
  deleteUserFolders,
  getUserFolder,
  getUserFolders,
  renameFolder,
} from './folder';

describe('createFolder', () => {
  it('creates a folder for the user', async () => {
    const user = await createTestUser();

    const folder = await createFolder({ userId: user.id, name: 'Work' });

    expect(folder).toMatchObject({ userId: user.id, name: 'Work' });
  });

  it('creates nothing for an invalid user id', async () => {
    expect(await createFolder({ userId: 'nope', name: 'Work' }))
      .toBeUndefined();
  });
});

describe('getUserFolder', () => {
  it('finds a folder of the user', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id, name: 'Work' });

    expect(await getUserFolder(user.id, folder.id))
      .toStrictEqual({ id: folder.id, name: 'Work' });
  });

  it('does not find the folder of somebody else', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });

    expect(await getUserFolder(user.id, folder.id)).toBeUndefined();
  });

  it('finds nothing for an invalid id', async () => {
    const user = await createTestUser();

    expect(await getUserFolder(user.id, 'all')).toBeUndefined();
  });
});

describe('renameFolder', () => {
  it('renames the user\'s folder', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id, name: 'Work' });

    const renamed = await renameFolder({
      id: folder.id,
      userId: user.id,
      name: 'Clients',
    });

    expect(renamed).toMatchObject({ id: folder.id, name: 'Clients' });
    expect(renamed!.updatedAt.getTime())
      .toBeGreaterThanOrEqual(folder.updatedAt.getTime());
  });

  it('leaves somebody else\'s folder alone', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id, name: 'Work' });

    expect(await renameFolder({
      id: folder.id,
      userId: user.id,
      name: 'Mine',
    })).toBeUndefined();
    expect(await getUserFolders(other.id)).toStrictEqual([
      { id: folder.id, name: 'Work' },
    ]);
  });

  it('renames nothing for an invalid id', async () => {
    const user = await createTestUser();

    expect(await renameFolder({ id: 'nope', userId: user.id, name: 'x' }))
      .toBeUndefined();
  });
});

describe('getUserFolders', () => {
  it('lists only the user\'s folders, alphabetically', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const igel = await createTestFolder({ userId: user.id, name: 'Igel' });
    const hase = await createTestFolder({ userId: user.id, name: 'hase' });
    const fuchs = await createTestFolder({ userId: user.id, name: 'Fuchs' });
    await createTestFolder({ userId: other.id });

    expect(await getUserFolders(user.id)).toStrictEqual([
      { id: fuchs.id, name: 'Fuchs' },
      { id: hase.id, name: 'hase' },
      { id: igel.id, name: 'Igel' },
    ]);
  });

  it('returns nothing for an invalid user id', async () => {
    expect(await getUserFolders('nope')).toStrictEqual([]);
  });
});

describe('deleteUserFolders', () => {
  it('deletes the user\'s folders and nobody else\'s', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    await createTestFolder({ userId: user.id });
    await createTestFolder({ userId: other.id });

    expect(await deleteUserFolders(user.id)).toBe(1);
    expect(await getUserFolders(user.id)).toStrictEqual([]);
    expect(await getUserFolders(other.id)).toHaveLength(1);
  });
});
