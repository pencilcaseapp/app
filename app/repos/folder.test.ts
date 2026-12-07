import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '~/db';
import { documents } from '~/db/schema';
import { createDocumentInFolder } from '~/test/data-factories/document';
import {
  createTestFolder,
  createTestFolderMember,
} from '~/test/data-factories/folder';
import { createTestUser } from '~/test/data-factories/user';
import {
  countUserFolders,
  createFolder,
  deleteFolder,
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

  it('makes the user a member of the folder', async () => {
    const user = await createTestUser();

    const folder = await createFolder({ userId: user.id, name: 'Work' });

    expect(await getUserFolder(user.id, folder!.id))
      .toStrictEqual({ id: folder!.id, name: 'Work', isShared: false });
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
      .toStrictEqual({ id: folder.id, name: 'Work', isShared: false });
  });

  it('finds a folder somebody else created for a member', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id, name: 'Work' });
    await createTestFolderMember({ folderId: folder.id, userId: user.id });

    expect(await getUserFolder(user.id, folder.id))
      .toStrictEqual({ id: folder.id, name: 'Work', isShared: true });
    expect(await getUserFolder(other.id, folder.id))
      .toMatchObject({ isShared: true });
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

  it('renames a folder somebody else created for a member', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id, name: 'Work' });
    await createTestFolderMember({ folderId: folder.id, userId: user.id });

    await renameFolder({ id: folder.id, userId: user.id, name: 'Clients' });

    expect(await getUserFolders(other.id)).toStrictEqual([
      { id: folder.id, name: 'Clients', isShared: true },
    ]);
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
      { id: folder.id, name: 'Work', isShared: false },
    ]);
  });

  it('renames nothing for an invalid id', async () => {
    const user = await createTestUser();

    expect(await renameFolder({ id: 'nope', userId: user.id, name: 'x' }))
      .toBeUndefined();
  });
});

describe('deleteFolder', () => {
  it('deletes the folder and keeps its documents in no folder', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const document = await createDocumentInFolder(user.id, folder.id);
    const deleted = await createDocumentInFolder(
      user.id,
      folder.id,
      new Date(),
    );

    expect(await deleteFolder({ id: folder.id, userId: user.id }))
      .toStrictEqual({ id: folder.id });
    expect(await getUserFolders(user.id)).toStrictEqual([]);

    const rows = await db
      .select({ id: documents.id, folderId: documents.folderId })
      .from(documents)
      .where(eq(documents.userId, user.id));

    expect(rows).toHaveLength(2);
    expect(rows).toEqual(expect.arrayContaining([
      { id: document.id, folderId: null },
      { id: deleted.id, folderId: null },
    ]));
  });

  it('does not delete the folder of somebody else', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });

    expect(await deleteFolder({ id: folder.id, userId: user.id }))
      .toBeUndefined();
    expect(await getUserFolders(other.id)).toHaveLength(1);
  });

  it('deletes nothing for an invalid id', async () => {
    const user = await createTestUser();

    expect(await deleteFolder({ id: 'nope', userId: user.id }))
      .toBeUndefined();
  });
});

describe('countUserFolders', () => {
  it('counts only the user\'s folders', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    await createTestFolder({ userId: user.id });
    await createTestFolder({ userId: user.id });
    await createTestFolder({ userId: other.id });

    expect(await countUserFolders(user.id)).toBe(2);
  });

  it('counts nothing for an invalid user id', async () => {
    expect(await countUserFolders('nope')).toBe(0);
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
      { id: fuchs.id, name: 'Fuchs', isShared: false },
      { id: hase.id, name: 'hase', isShared: false },
      { id: igel.id, name: 'Igel', isShared: false },
    ]);
  });

  it('marks the folders somebody else is a member of too', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const own = await createTestFolder({ userId: user.id, name: 'Own' });
    const team = await createTestFolder({ userId: user.id, name: 'Team' });
    await createTestFolderMember({ folderId: team.id, userId: other.id });

    expect(await getUserFolders(user.id)).toStrictEqual([
      { id: own.id, name: 'Own', isShared: false },
      { id: team.id, name: 'Team', isShared: true },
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
