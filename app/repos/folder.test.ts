import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, transaction } from '~/db';
import { documents, folderMembers, folders } from '~/db/schema';
import { createDocumentInFolder } from '~/test/data-factories/document';
import {
  createTestFolder,
  createTestFolderInvite,
  createTestFolderMember,
} from '~/test/data-factories/folder';
import { createTestUser } from '~/test/data-factories/user';
import {
  acceptFolderInvite,
  countOwnFolders,
  createFolder,
  deleteFolder,
  deleteFolderInvite,
  deleteFolderInvitesTo,
  deleteUserFolders,
  getFolderMemberIds,
  getFolderPeople,
  getFolderPerson,
  getUserFolder,
  getUserFolders,
  insertFolderInvite,
  reassignCreatedFolders,
  removeFolderMember,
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
      { id: folder.id, name: 'Clients', isShared: true, hasInvites: false },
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
      { id: folder.id, name: 'Work', isShared: false, hasInvites: false },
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

describe('countOwnFolders', () => {
  it('counts only the user\'s folders', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    await createTestFolder({ userId: user.id });
    await createTestFolder({ userId: user.id });
    await createTestFolder({ userId: other.id });

    expect(await countOwnFolders(user.id)).toBe(2);
  });

  it('leaves out a folder others are in too', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    await createTestFolder({ userId: user.id });
    const shared = await createTestFolder({ userId: user.id });
    await createTestFolderMember({ folderId: shared.id, userId: other.id });

    expect(await countOwnFolders(user.id)).toBe(1);
    expect(await countOwnFolders(other.id)).toBe(0);
  });

  it('counts nothing for an invalid user id', async () => {
    expect(await countOwnFolders('nope')).toBe(0);
  });
});

describe('getFolderMemberIds', () => {
  it('lists who is in the folder, longest in it first', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderMember({
      folderId: folder.id,
      userId: other.id,
      createdAt: new Date(Date.now() - 60_000),
    });

    expect(await getFolderMemberIds(folder.id))
      .toStrictEqual([other.id, user.id]);
  });

  it('leaves out an invite nobody accepted yet', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderInvite({ folderId: folder.id });

    expect(await getFolderMemberIds(folder.id)).toStrictEqual([user.id]);
  });

  it('counts an invited member from the day they accepted', async () => {
    const user = await createTestUser();
    const invited = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderMember({
      folderId: folder.id,
      userId: invited.id,
      email: invited.email,
      createdAt: new Date(Date.now() - 60_000),
      acceptedAt: new Date(Date.now() + 60_000),
    });

    expect(await getFolderMemberIds(folder.id))
      .toStrictEqual([user.id, invited.id]);
  });

  it('lists nobody for an invalid id', async () => {
    expect(await getFolderMemberIds('nope')).toStrictEqual([]);
  });
});

describe('getFolderPeople', () => {
  it('lists the members first, then the invites', async () => {
    const user = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const invite = await createTestFolderInvite({
      folderId: folder.id,
      email: 'invited@example.com',
      createdAt: new Date(Date.now() - 60_000),
    });
    await createTestFolderMember({
      folderId: folder.id,
      userId: member.id,
      createdAt: new Date(Date.now() + 1000),
    });

    const people = await getFolderPeople(folder.id);

    expect(people.map(person => person.userId))
      .toStrictEqual([user.id, member.id, null]);
    expect(people[2])
      .toMatchObject({ id: invite.id, email: 'invited@example.com' });
  });

  it('lists nobody for an invalid id', async () => {
    expect(await getFolderPeople('nope')).toStrictEqual([]);
  });
});

describe('getFolderPerson', () => {
  it('finds a member by the id of their row', async () => {
    const user = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const row = await createTestFolderMember({
      folderId: folder.id,
      userId: member.id,
    });

    expect(await getFolderPerson(folder.id, row.id))
      .toStrictEqual({ id: row.id, userId: member.id });
  });

  it('finds nobody of another folder', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const other = await createTestFolder({ userId: user.id });
    const invite = await createTestFolderInvite({ folderId: other.id });

    expect(await getFolderPerson(folder.id, invite.id)).toBeUndefined();
  });

  it('finds nobody for an invalid id', async () => {
    expect(await getFolderPerson('nope', 'nope')).toBeUndefined();
  });
});

describe('insertFolderInvite', () => {
  it('invites an address without making it a member', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });

    const invite = await insertFolderInvite({
      folderId: folder.id,
      email: 'invited@example.com',
    });

    const [stored] = await db.select().from(folderMembers)
      .where(eq(folderMembers.id, invite!.id));
    expect(stored).toMatchObject({
      folderId: folder.id,
      email: 'invited@example.com',
      userId: null,
      acceptedAt: null,
    });
    expect(await getUserFolder(user.id, folder.id))
      .toMatchObject({ isShared: false });
  });

  it('does not invite an address twice', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderInvite({
      folderId: folder.id,
      email: 'invited@example.com',
    });

    const invite = await insertFolderInvite({
      folderId: folder.id,
      email: 'invited@example.com',
    });

    expect(invite).toBeUndefined();
  });

  it('invites nobody for an invalid id', async () => {
    expect(await insertFolderInvite({
      folderId: 'nope',
      email: 'invited@example.com',
    })).toBeUndefined();
  });
});

describe('acceptFolderInvite', () => {
  it('makes the invited address a member', async () => {
    const user = await createTestUser();
    const invited = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const invite = await createTestFolderInvite({
      folderId: folder.id,
      email: invited.email,
    });

    const member = await acceptFolderInvite({
      folderId: folder.id,
      email: invited.email,
      userId: invited.id,
    });

    expect(member).toStrictEqual({ id: invite.id });
    expect(await getUserFolder(invited.id, folder.id))
      .toMatchObject({ isShared: true });
    const [stored] = await db.select().from(folderMembers)
      .where(eq(folderMembers.id, invite.id));
    expect(stored.acceptedAt).toBeInstanceOf(Date);
  });

  it('accepts nothing for an address that is not invited', async () => {
    const user = await createTestUser();
    const stranger = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderInvite({ folderId: folder.id });

    const member = await acceptFolderInvite({
      folderId: folder.id,
      email: stranger.email,
      userId: stranger.id,
    });

    expect(member).toBeUndefined();
    expect(await getUserFolder(stranger.id, folder.id)).toBeUndefined();
  });

  it('accepts nothing for an invalid id', async () => {
    expect(await acceptFolderInvite({
      folderId: 'nope',
      email: 'invited@example.com',
      userId: 'nope',
    })).toBeUndefined();
  });
});

describe('deleteFolderInvite', () => {
  it('takes back an invite nobody accepted yet', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const invite = await createTestFolderInvite({ folderId: folder.id });

    const deleted = await deleteFolderInvite({
      folderId: folder.id,
      id: invite.id,
    });

    expect(deleted).toStrictEqual({ id: invite.id });
    expect(await getFolderPeople(folder.id)).toHaveLength(1);
  });

  it('leaves a member in the folder', async () => {
    const user = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const row = await createTestFolderMember({
      folderId: folder.id,
      userId: member.id,
    });

    const deleted = await deleteFolderInvite({
      folderId: folder.id,
      id: row.id,
    });

    expect(deleted).toBeUndefined();
    expect(await getUserFolder(member.id, folder.id)).toBeDefined();
  });

  it('deletes nothing for an invalid id', async () => {
    expect(await deleteFolderInvite({ folderId: 'nope', id: 'nope' }))
      .toBeUndefined();
  });
});

describe('deleteFolderInvitesTo', () => {
  it('takes back the invites to the address in every folder', async () => {
    const user = await createTestUser();
    const first = await createTestFolder({ userId: user.id });
    const second = await createTestFolder({ userId: user.id });
    await createTestFolderInvite({ folderId: first.id, email: 'a@b.test' });
    await createTestFolderInvite({ folderId: second.id, email: 'a@b.test' });
    const other = await createTestFolderInvite({ folderId: first.id });

    await deleteFolderInvitesTo('a@b.test');

    const people = await getFolderPeople(first.id);
    expect(people.map(person => person.email))
      .toStrictEqual([null, other.email]);
    expect(await getFolderPeople(second.id)).toHaveLength(1);
  });

  it('leaves a member who came in through an invite', async () => {
    const user = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderMember({
      folderId: folder.id,
      userId: member.id,
      email: member.email,
      acceptedAt: new Date(),
    });

    await deleteFolderInvitesTo(member.email);

    expect(await getUserFolder(member.id, folder.id)).toBeDefined();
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
      { id: fuchs.id, name: 'Fuchs', isShared: false, hasInvites: false },
      { id: hase.id, name: 'hase', isShared: false, hasInvites: false },
      { id: igel.id, name: 'Igel', isShared: false, hasInvites: false },
    ]);
  });

  it('marks the folders somebody else is a member of too', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const own = await createTestFolder({ userId: user.id, name: 'Own' });
    const team = await createTestFolder({ userId: user.id, name: 'Team' });
    await createTestFolderMember({ folderId: team.id, userId: other.id });

    expect(await getUserFolders(user.id)).toStrictEqual([
      { id: own.id, name: 'Own', isShared: false, hasInvites: false },
      { id: team.id, name: 'Team', isShared: true, hasInvites: false },
    ]);
  });

  it('marks the folders somebody is invited to', async () => {
    const user = await createTestUser();
    const own = await createTestFolder({ userId: user.id, name: 'Own' });
    const team = await createTestFolder({ userId: user.id, name: 'Team' });
    await createTestFolderInvite({ folderId: team.id });

    expect(await getUserFolders(user.id)).toStrictEqual([
      { id: own.id, name: 'Own', isShared: false, hasInvites: false },
      { id: team.id, name: 'Team', isShared: false, hasInvites: true },
    ]);
  });

  it('returns nothing for an invalid user id', async () => {
    expect(await getUserFolders('nope')).toStrictEqual([]);
  });
});

describe('removeFolderMember', () => {
  it('takes the member out and names who has been in it longest', async () => {
    const creator = await createTestUser();
    const early = await createTestUser();
    const late = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({
      folderId: folder.id,
      userId: late.id,
      createdAt: new Date(Date.now() + 2000),
    });
    await createTestFolderMember({
      folderId: folder.id,
      userId: early.id,
      createdAt: new Date(Date.now() + 1000),
    });

    const removed = await transaction(tx => removeFolderMember(
      { folderId: folder.id, userId: creator.id },
      tx,
    ));

    expect(removed).toStrictEqual({ longestMemberId: early.id });
    expect(await getUserFolder(creator.id, folder.id)).toBeUndefined();
    expect(await getUserFolder(early.id, folder.id)).toBeDefined();
    expect(await getUserFolder(late.id, folder.id)).toBeDefined();
  });

  it('does not hand the folder to an invite nobody accepted', async () => {
    const user = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderInvite({
      folderId: folder.id,
      createdAt: new Date(Date.now() - 60_000),
    });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });

    const removed = await transaction(tx => removeFolderMember(
      { folderId: folder.id, userId: user.id },
      tx,
    ));

    expect(removed).toStrictEqual({ longestMemberId: member.id });
  });

  it('leaves the only member of a folder in it', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderInvite({ folderId: folder.id });

    const removed = await transaction(tx => removeFolderMember(
      { folderId: folder.id, userId: user.id },
      tx,
    ));

    expect(removed).toBeUndefined();
    expect(await getUserFolder(user.id, folder.id)).toBeDefined();
  });

  it('removes nobody who is not a member', async () => {
    const user = await createTestUser();
    const member = await createTestUser();
    const stranger = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });

    const removed = await transaction(tx => removeFolderMember(
      { folderId: folder.id, userId: stranger.id },
      tx,
    ));

    expect(removed).toBeUndefined();
    expect(await getUserFolder(member.id, folder.id)).toBeDefined();
  });

  it('removes nobody for an invalid id', async () => {
    const user = await createTestUser();

    expect(await removeFolderMember({ folderId: 'nope', userId: user.id }, db))
      .toBeUndefined();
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

  it('keeps a folder others are in too', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const shared = await createTestFolder({ userId: user.id });
    await createTestFolderMember({ folderId: shared.id, userId: other.id });

    expect(await deleteUserFolders(user.id)).toBe(0);
    expect(await getUserFolder(user.id, shared.id)).toBeDefined();
    expect(await getUserFolder(other.id, shared.id)).toBeDefined();
  });
});

describe('reassignCreatedFolders', () => {
  it('passes a folder the user created on to its longest member', async () => {
    const creator = await createTestUser();
    const early = await createTestUser();
    const late = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({
      folderId: folder.id,
      userId: late.id,
      createdAt: new Date(Date.now() + 2000),
    });
    await createTestFolderMember({
      folderId: folder.id,
      userId: early.id,
      createdAt: new Date(Date.now() + 1000),
    });
    await transaction(tx => removeFolderMember(
      { folderId: folder.id, userId: creator.id },
      tx,
    ));

    await reassignCreatedFolders(creator.id);

    const [stored] = await db.select().from(folders)
      .where(eq(folders.id, folder.id));
    expect(stored.userId).toBe(early.id);
  });

  it('leaves the folders others created alone', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });
    await createTestFolderMember({ folderId: folder.id, userId: user.id });

    await reassignCreatedFolders(user.id);

    const [stored] = await db.select().from(folders)
      .where(eq(folders.id, folder.id));
    expect(stored.userId).toBe(other.id);
  });
});
