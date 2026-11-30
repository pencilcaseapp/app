import { describe, expect, it } from 'vitest';
import { createTestFolder } from '~/test/data-factories/folder';
import { createTestUser } from '~/test/data-factories/user';
import { createFolder, deleteUserFolders, getUserFolders } from './folder';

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

describe('getUserFolders', () => {
  it('lists only the user\'s folders, oldest first', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const newer = await createTestFolder({
      userId: user.id,
      name: 'Newer',
      createdAt: new Date(Date.now() - 1000),
    });
    const older = await createTestFolder({
      userId: user.id,
      name: 'Older',
      createdAt: new Date(Date.now() - 60_000),
    });
    await createTestFolder({ userId: other.id });

    expect(await getUserFolders(user.id)).toStrictEqual([
      { id: older.id, name: 'Older' },
      { id: newer.id, name: 'Newer' },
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
