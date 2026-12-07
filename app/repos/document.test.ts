import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  acceptInvite,
  connectCollaborator,
  countDocuments,
  countFolderDocuments,
  countOwnedDocuments,
  createDocument,
  createDocumentAsset,
  deleteDocumentPins,
  deleteFolderPins,
  deleteUserCollaborators,
  deleteUserPins,
  detachUserAssets,
  getCollaboratingDocumentIds,
  getDeletedDocumentList,
  getDocument,
  getFolderDocumentIds,
  getOwnedDocument,
  getDocumentAsset,
  getDocumentAssets,
  getDocumentForViewer,
  getDocumentList,
  getInvitedCollaborators,
  getOwnedDocumentIds,
  getSharedDocumentList,
  inviteCollaborator,
  getDocumentIdsDeletedBefore,
  pinDocument,
  reassignFolderDocuments,
  unpinDocument,
  hardDeleteDocuments,
  removeCollaborator,
  removeLinkCollaborators,
  removeViewerCollaborators,
  restoreDocument,
  setCollaboratorAccess,
  setDocumentFolder,
  setDocumentLinkAccess,
  setDocumentLinkShared,
  softDeleteDocument,
  softDeleteFolderDocuments,
  updateDocument,
} from './document';
import { eq } from 'drizzle-orm';
import { db } from '~/db';
import { documents, folders } from '~/db/schema';
import {
  connectDocumentCollaborator,
  createDeletedDocument,
  createDocumentInFolder,
  createDocumentWithTitle,
  createEmptyDocument,
  createSharedDocument,
  inviteDocumentCollaborator,
  pinTestDocument,
} from '~/test/data-factories/document';
import { createTestAsset } from '~/test/data-factories/document-asset';
import {
  createTestFolder,
  createTestFolderMember,
} from '~/test/data-factories/folder';
import { createTestUser } from '~/test/data-factories/user';

async function getPins(userId: string) {
  const pins = await db.query.documentPins.findMany({ where: { userId } });

  return pins.map(pin => pin.documentId);
}

function viewerOf(user: { id: string; email: string }) {
  return { id: user.id, email: user.email };
}

describe('createDocument', () => {
  it('creates an empty document', async () => {
    const user = await createTestUser();
    const document = await createDocument({
      userId: user.id,
    });
    const dbDocument = await db.query.documents.findFirst({
      where: {
        id: document.id,
      },
    });

    expect(dbDocument).toStrictEqual({
      id: document.id,
      title: null,
      content: null,
      linkShared: false,
      linkAccess: 'view',
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
      deletedAt: null,
      userId: user.id,
      folderId: null,
    });
  });
});

describe('getDocument', () => {
  it('returns a document by id', async () => {
    const user = await createTestUser();
    const fixture = await createEmptyDocument(user.id);
    const document = await getDocument(fixture.id);

    expect(document).toStrictEqual(fixture);
  });
});

describe('updateDocument', () => {
  it('updates a document', async () => {
    const user = await createTestUser();
    const fixture = await createEmptyDocument(user.id);

    await updateDocument(fixture.id, {
      title: 'Test Document',
      content: Buffer.from('Hello, World!'),
    });

    expect(await getDocument(fixture.id)).toStrictEqual({
      id: fixture.id,
      title: 'Test Document',
      content: Buffer.from('Hello, World!'),
      linkShared: false,
      linkAccess: 'view',
      createdAt: fixture.createdAt,
      updatedAt: expect.any(Date),
      deletedAt: null,
      userId: user.id,
      folderId: null,
    });
  });
});

describe('setDocumentLinkShared', () => {
  it('turns the link on and off for the owner', async () => {
    const user = await createTestUser();
    const fixture = await createEmptyDocument(user.id);

    const shared = await setDocumentLinkShared({
      documentId: fixture.id,
      ownerId: user.id,
      linkShared: true,
    });
    expect(shared?.linkShared).toBe(true);

    const unshared = await setDocumentLinkShared({
      documentId: fixture.id,
      ownerId: user.id,
      linkShared: false,
    });
    expect(unshared?.linkShared).toBe(false);
  });

  it('turns the link on for a member of the document\'s folder', async () => {
    const creator = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const fixture = await createDocumentInFolder(creator.id, folder.id);

    const shared = await setDocumentLinkShared({
      documentId: fixture.id,
      ownerId: member.id,
      linkShared: true,
    });

    expect(shared?.linkShared).toBe(true);
  });

  it('does not count as an edit', async () => {
    const user = await createTestUser();
    const fixture = await createDocumentWithTitle(user.id);

    await setDocumentLinkShared({
      documentId: fixture.id,
      ownerId: user.id,
      linkShared: true,
    });

    const document = await getDocument(fixture.id);
    expect(document?.updatedAt).toStrictEqual(fixture.updatedAt);
  });

  it('keeps the document in its place in the navigation', async () => {
    const user = await createTestUser();
    const older = await createDocumentWithTitle(user.id);
    const newer = await createDocumentWithTitle(user.id);

    await setDocumentLinkShared({
      documentId: older.id,
      ownerId: user.id,
      linkShared: true,
    });

    const list = await getDocumentList(user.id);
    expect(list.map(item => item.id)).toStrictEqual([newer.id, older.id]);
  });

  it('returns undefined for somebody who is not the owner', async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const fixture = await createEmptyDocument(owner.id);

    expect(await setDocumentLinkShared({
      documentId: fixture.id,
      ownerId: other.id,
      linkShared: true,
    })).toBeUndefined();

    const document = await getDocument(fixture.id);
    expect(document?.linkShared).toBe(false);
  });

  it('returns undefined for a deleted document', async () => {
    const user = await createTestUser();
    const fixture = await createDeletedDocument(user.id);

    expect(await setDocumentLinkShared({
      documentId: fixture.id,
      ownerId: user.id,
      linkShared: true,
    })).toBeUndefined();

    const document = await getDocument(fixture.id);
    expect(document?.linkShared).toBe(false);
  });

  it('returns undefined for an invalid id', async () => {
    expect(await setDocumentLinkShared({
      documentId: 'not-a-uuid',
      ownerId: 'not-a-uuid',
      linkShared: true,
    })).toBeUndefined();
  });

  it('puts the link access back to viewing on the next share', async () => {
    const user = await createTestUser();
    const fixture = await createSharedDocument(user.id);
    await setDocumentLinkAccess({
      documentId: fixture.id,
      ownerId: user.id,
      linkAccess: 'edit',
    });

    await setDocumentLinkShared({
      documentId: fixture.id,
      ownerId: user.id,
      linkShared: false,
    });
    const shared = await setDocumentLinkShared({
      documentId: fixture.id,
      ownerId: user.id,
      linkShared: true,
    });

    expect(shared?.linkAccess).toBe('view');
  });
});

describe('setDocumentLinkAccess', () => {
  it('changes what the link allows for the owner', async () => {
    const user = await createTestUser();
    const fixture = await createSharedDocument(user.id);

    const document = await setDocumentLinkAccess({
      documentId: fixture.id,
      ownerId: user.id,
      linkAccess: 'edit',
    });

    expect(document?.linkAccess).toBe('edit');
    const stored = await getDocument(fixture.id);
    expect(stored?.linkAccess).toBe('edit');
  });

  it('changes it for a member of the document\'s folder', async () => {
    const creator = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const fixture = await createDocumentInFolder(creator.id, folder.id);
    await setDocumentLinkShared({
      documentId: fixture.id,
      ownerId: creator.id,
      linkShared: true,
    });

    const document = await setDocumentLinkAccess({
      documentId: fixture.id,
      ownerId: member.id,
      linkAccess: 'edit',
    });

    expect(document?.linkAccess).toBe('edit');
  });

  it('does not count as an edit', async () => {
    const user = await createTestUser();
    const fixture = await createSharedDocument(user.id);

    await setDocumentLinkAccess({
      documentId: fixture.id,
      ownerId: user.id,
      linkAccess: 'edit',
    });

    const document = await getDocument(fixture.id);
    expect(document?.updatedAt).toStrictEqual(fixture.updatedAt);
  });

  it('returns undefined for a document that is not shared', async () => {
    const user = await createTestUser();
    const fixture = await createEmptyDocument(user.id);

    expect(await setDocumentLinkAccess({
      documentId: fixture.id,
      ownerId: user.id,
      linkAccess: 'edit',
    })).toBeUndefined();

    const stored = await getDocument(fixture.id);
    expect(stored?.linkAccess).toBe('view');
  });

  it('returns undefined for somebody who is not the owner', async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const fixture = await createSharedDocument(owner.id);

    expect(await setDocumentLinkAccess({
      documentId: fixture.id,
      ownerId: other.id,
      linkAccess: 'edit',
    })).toBeUndefined();

    const stored = await getDocument(fixture.id);
    expect(stored?.linkAccess).toBe('view');
  });

  it('returns undefined for an invalid id', async () => {
    expect(await setDocumentLinkAccess({
      documentId: 'not-a-uuid',
      ownerId: 'not-a-uuid',
      linkAccess: 'edit',
    })).toBeUndefined();
  });
});

describe('getDocumentList', () => {
  it('returns a list of documents', async () => {
    const user = await createTestUser();
    const document1 = await createDocumentWithTitle(user.id);
    const document2 = await createDocumentWithTitle(user.id);

    const documents = await getDocumentList(user.id);

    expect(documents).toStrictEqual([
      {
        id: document2.id,
        title: document2.title,
        linkShared: false,
        inviteShared: false,
        userId: user.id,
        isOwner: true,
        folderId: null,
        pinnedAt: null,
      },
      {
        id: document1.id,
        title: document1.title,
        linkShared: false,
        inviteShared: false,
        userId: user.id,
        isOwner: true,
        folderId: null,
        pinnedAt: null,
      },
    ]);
  });

  it('includes documents shared with the user as a collaborator', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    const ownDocument = await createDocumentWithTitle(collaborator.id);
    const sharedDocument = await createSharedDocument(owner.id);
    await connectDocumentCollaborator(sharedDocument.id, collaborator.id);

    const documents = await getDocumentList(collaborator.id);

    expect(documents).toContainEqual({
      id: ownDocument.id,
      title: ownDocument.title,
      linkShared: false,
      inviteShared: false,
      userId: collaborator.id,
      isOwner: true,
      folderId: null,
      pinnedAt: null,
    });
    expect(documents).toContainEqual({
      id: sharedDocument.id,
      title: sharedDocument.title,
      linkShared: true,
      inviteShared: false,
      userId: owner.id,
      isOwner: false,
      folderId: null,
      pinnedAt: null,
    });
  });

  it('lists what others filed in a folder of the user\'s as their own', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });
    await createTestFolderMember({ folderId: folder.id, userId: user.id });
    const document = await createDocumentInFolder(other.id, folder.id);

    expect(await getDocumentList(user.id)).toMatchObject([
      { id: document.id, userId: other.id, isOwner: true },
    ]);
    expect(await getDocumentList(user.id, folder.id)).toMatchObject([
      { id: document.id },
    ]);
  });

  it('does not duplicate a document that is both owned and connected', async () => {
    const user = await createTestUser();
    const document = await createSharedDocument(user.id);
    await connectDocumentCollaborator(document.id, user.id);

    const documents = await getDocumentList(user.id);

    expect(documents.filter(item => item.id === document.id)).toHaveLength(1);
  });

  it('leaves deleted documents out', async () => {
    const user = await createTestUser();
    const document = await createDocumentWithTitle(user.id);
    const deleted = await createDeletedDocument(user.id);

    const documents = await getDocumentList(user.id);

    expect(documents).toStrictEqual([
      {
        id: document.id,
        title: document.title,
        linkShared: false,
        inviteShared: false,
        userId: user.id,
        isOwner: true,
        folderId: null,
        pinnedAt: null,
      },
    ]);
    expect(documents).not.toContainEqual(
      expect.objectContaining({ id: deleted.id }),
    );
  });

  it('reports a document somebody was invited to', async () => {
    const user = await createTestUser();
    const document = await createDocumentWithTitle(user.id);
    await inviteDocumentCollaborator(document.id, 'invited@example.com');

    const [item] = await getDocumentList(user.id);

    expect(item).toMatchObject({
      id: document.id,
      linkShared: false,
      inviteShared: true,
    });
  });

  it('reports a document that is both linked and invited to', async () => {
    const user = await createTestUser();
    const document = await createSharedDocument(user.id);
    await inviteDocumentCollaborator(document.id, 'invited@example.com');

    const [item] = await getDocumentList(user.id);

    expect(item).toMatchObject({
      id: document.id,
      linkShared: true,
      inviteShared: true,
    });
  });

  it('does not count somebody who came in through the link', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const document = await createSharedDocument(user.id);
    await connectDocumentCollaborator(document.id, other.id);

    const [item] = await getDocumentList(user.id);

    expect(item).toMatchObject({
      id: document.id,
      inviteShared: false,
    });
  });

  it('reports when the user pinned a document', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const pinned = await createSharedDocument(user.id);
    const unpinned = await createDocumentWithTitle(user.id);
    await connectDocumentCollaborator(pinned.id, other.id);
    const pin = await pinTestDocument(pinned.id, user.id);
    await pinTestDocument(unpinned.id, other.id);

    const documents = await getDocumentList(user.id);
    const byId = new Map(documents.map(item => [item.id, item.pinnedAt]));

    expect(documents).toHaveLength(2);
    expect(byId.get(pinned.id)).toStrictEqual(pin.pinnedAt);
    expect(byId.get(unpinned.id)).toBeNull();
  });

  it('reports the invites of one document only', async () => {
    const user = await createTestUser();
    const invited = await createDocumentWithTitle(user.id);
    const untouched = await createDocumentWithTitle(user.id);
    await inviteDocumentCollaborator(invited.id, 'invited@example.com');

    const documents = await getDocumentList(user.id);
    const byId = new Map(documents.map(item => [item.id, item.inviteShared]));

    expect(byId.get(invited.id)).toBe(true);
    expect(byId.get(untouched.id)).toBe(false);
  });
});

describe('getDeletedDocumentList', () => {
  it('returns only the deleted documents the user owns', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    await createDocumentWithTitle(user.id);
    const deleted = await createDeletedDocument(user.id);
    await createDeletedDocument(other.id);

    const documents = await getDeletedDocumentList(user.id);

    expect(documents).toStrictEqual([
      { id: deleted.id, title: deleted.title, userId: user.id },
    ]);
  });

  it('lists what somebody else deleted in a folder of the user\'s', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });
    await createTestFolderMember({ folderId: folder.id, userId: user.id });
    const deleted = await createDocumentInFolder(
      other.id,
      folder.id,
      new Date(),
    );

    expect(await getDeletedDocumentList(user.id)).toStrictEqual([
      { id: deleted.id, title: deleted.title, userId: other.id },
    ]);
  });

  it('returns an empty list for an invalid id', async () => {
    expect(await getDeletedDocumentList('not-a-uuid')).toStrictEqual([]);
  });
});

describe('getSharedDocumentList', () => {
  it('leaves out a document filed in a folder of the user\'s', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });
    await createTestFolderMember({ folderId: folder.id, userId: user.id });
    const document = await createDocumentInFolder(other.id, folder.id);
    await connectDocumentCollaborator(document.id, user.id);

    expect(await getSharedDocumentList(user.id)).toStrictEqual([]);
  });

  it('returns the documents of others shared with the user', async () => {
    const owner = await createTestUser();
    const user = await createTestUser();
    await createDocumentWithTitle(user.id);
    const linked = await createSharedDocument(owner.id);
    const invited = await createDocumentWithTitle(owner.id);
    await connectDocumentCollaborator(linked.id, user.id);
    await inviteDocumentCollaborator(invited.id, user.email, {
      userId: user.id,
    });

    const documents = await getSharedDocumentList(user.id);

    expect(documents).toHaveLength(2);
    expect(documents).toContainEqual({
      id: linked.id,
      title: linked.title,
      linkShared: true,
      inviteShared: false,
      userId: owner.id,
      pinnedAt: null,
    });
    expect(documents).toContainEqual({
      id: invited.id,
      title: invited.title,
      linkShared: false,
      inviteShared: true,
      userId: owner.id,
      pinnedAt: null,
    });
  });

  it('reports the user\'s pins and nobody else\'s', async () => {
    const owner = await createTestUser();
    const user = await createTestUser();
    const pinned = await createSharedDocument(owner.id);
    const pinnedByOwner = await createSharedDocument(owner.id);
    await connectDocumentCollaborator(pinned.id, user.id);
    await connectDocumentCollaborator(pinnedByOwner.id, user.id);
    const pin = await pinTestDocument(pinned.id, user.id);
    await pinTestDocument(pinnedByOwner.id, owner.id);

    const documents = await getSharedDocumentList(user.id);
    const byId = new Map(documents.map(item => [item.id, item.pinnedAt]));

    expect(byId.get(pinned.id)).toStrictEqual(pin.pinnedAt);
    expect(byId.get(pinnedByOwner.id)).toBeNull();
  });

  it('leaves out the user\'s own and deleted documents', async () => {
    const owner = await createTestUser();
    const user = await createTestUser();
    const own = await createSharedDocument(user.id);
    await connectDocumentCollaborator(own.id, user.id);
    const deleted = await createDeletedDocument(owner.id);
    await connectDocumentCollaborator(deleted.id, user.id);

    expect(await getSharedDocumentList(user.id)).toStrictEqual([]);
  });

  it('returns an empty list for an invalid id', async () => {
    expect(await getSharedDocumentList('not-a-uuid')).toStrictEqual([]);
  });
});

describe('createDocument in a folder', () => {
  it('files the document in the folder', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });

    const document = await createDocument({
      userId: user.id,
      folderId: folder.id,
    });

    expect(document.folderId).toBe(folder.id);
  });

  it('keeps the document when its folder is deleted', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const document = await createDocumentInFolder(user.id, folder.id);

    await db.delete(folders).where(eq(folders.id, folder.id));

    expect(await getDocument(document.id))
      .toMatchObject({ id: document.id, folderId: null });
  });
});

describe('getDocumentList in a folder', () => {
  it('lists only the documents filed in the folder', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const other = await createTestFolder({ userId: user.id });
    const filed = await createDocumentInFolder(user.id, folder.id);
    await createDocumentInFolder(user.id, other.id);
    await createDocumentInFolder(user.id, folder.id, new Date());
    await createDocumentWithTitle(user.id);

    const list = await getDocumentList(user.id, folder.id);

    expect(list.map(({ id }) => id)).toStrictEqual([filed.id]);
  });

  it('still lists the filed documents among all of them', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const filed = await createDocumentInFolder(user.id, folder.id);
    const loose = await createDocumentWithTitle(user.id);

    const list = await getDocumentList(user.id);

    expect(list.map(({ id }) => id).sort())
      .toStrictEqual([filed.id, loose.id].sort());
  });

  it('lists nothing for an invalid folder id', async () => {
    const user = await createTestUser();
    await createDocumentWithTitle(user.id);

    expect(await getDocumentList(user.id, 'nope')).toStrictEqual([]);
  });
});

describe('getOwnedDocument', () => {
  it('finds the document the user created', async () => {
    const user = await createTestUser();
    const document = await createDocumentWithTitle(user.id);

    expect(await getOwnedDocument(document.id, user.id)).toStrictEqual({
      id: document.id,
      userId: user.id,
      folderId: null,
    });
  });

  it('finds a document of the user\'s folder somebody else created', async () => {
    const creator = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const document = await createDocumentInFolder(creator.id, folder.id);

    expect(await getOwnedDocument(document.id, member.id)).toStrictEqual({
      id: document.id,
      userId: creator.id,
      folderId: folder.id,
    });
  });

  it('finds neither somebody else\'s document nor a deleted one', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const theirs = await createDocumentWithTitle(other.id);
    const deleted = await createDeletedDocument(user.id);

    expect(await getOwnedDocument(theirs.id, user.id)).toBeUndefined();
    expect(await getOwnedDocument(deleted.id, user.id)).toBeUndefined();
    expect(await getOwnedDocument('nope', user.id)).toBeUndefined();
  });
});

describe('setDocumentFolder', () => {
  it('files the user\'s document in a folder', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const document = await createDocumentWithTitle(user.id);

    const moved = await setDocumentFolder({
      documentId: document.id,
      userId: user.id,
      folderId: folder.id,
    });

    expect(moved).toStrictEqual({ id: document.id, folderId: folder.id });
    expect(await getDocument(document.id)).toMatchObject({
      folderId: folder.id,
      updatedAt: document.updatedAt,
    });
  });

  it('takes the document out of its folder', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const document = await createDocumentInFolder(user.id, folder.id);

    const moved = await setDocumentFolder({
      documentId: document.id,
      userId: user.id,
      folderId: null,
    });

    expect(moved).toStrictEqual({ id: document.id, folderId: null });
  });

  it('makes the member who takes a document out the one behind it', async () => {
    const creator = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const document = await createDocumentInFolder(creator.id, folder.id);

    const moved = await setDocumentFolder({
      documentId: document.id,
      userId: member.id,
      folderId: null,
    });

    expect(moved).toStrictEqual({ id: document.id, folderId: null });
    expect(await getDocument(document.id)).toMatchObject({
      userId: member.id,
      folderId: null,
    });
  });

  it('leaves the document of somebody else alone', async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });
    const document = await createDocumentWithTitle(owner.id);

    const moved = await setDocumentFolder({
      documentId: document.id,
      userId: other.id,
      folderId: folder.id,
    });

    expect(moved).toBeUndefined();
    expect(await getDocument(document.id)).toMatchObject({ folderId: null });
  });

  it('leaves a deleted document alone', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const document = await createDeletedDocument(user.id);

    expect(await setDocumentFolder({
      documentId: document.id,
      userId: user.id,
      folderId: folder.id,
    })).toBeUndefined();
  });

  it('returns undefined for invalid ids', async () => {
    const user = await createTestUser();

    expect(await setDocumentFolder({
      documentId: 'nope',
      userId: user.id,
      folderId: null,
    })).toBeUndefined();
    expect(await setDocumentFolder({
      documentId: randomUUID(),
      userId: user.id,
      folderId: 'nope',
    })).toBeUndefined();
  });
});

describe('reassignFolderDocuments', () => {
  it('passes the folder\'s documents of one account to another', async () => {
    const leaver = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: leaver.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const filed = await createDocumentInFolder(leaver.id, folder.id);
    const deleted
      = await createDocumentInFolder(leaver.id, folder.id, new Date());
    const loose = await createDocumentWithTitle(leaver.id);

    const reassigned = await reassignFolderDocuments({
      folderId: folder.id,
      fromUserId: leaver.id,
      toUserId: member.id,
    });

    expect(reassigned).toBe(2);
    expect(await getDocument(filed.id)).toMatchObject({ userId: member.id });
    expect(await getDocument(deleted.id)).toMatchObject({ userId: member.id });
    expect(await getDocument(loose.id)).toMatchObject({ userId: leaver.id });
  });

  it('leaves the documents of the other members alone', async () => {
    const leaver = await createTestUser();
    const member = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: leaver.id });
    const theirs = await createDocumentInFolder(other.id, folder.id);

    const reassigned = await reassignFolderDocuments({
      folderId: folder.id,
      fromUserId: leaver.id,
      toUserId: member.id,
    });

    expect(reassigned).toBe(0);
    expect(await getDocument(theirs.id)).toMatchObject({ userId: other.id });
  });
});

describe('getFolderDocumentIds', () => {
  it('lists every document of the folder, deleted or not', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const filed = await createDocumentInFolder(user.id, folder.id);
    const deleted
      = await createDocumentInFolder(user.id, folder.id, new Date());
    await createDocumentWithTitle(user.id);

    const ids = await getFolderDocumentIds(folder.id);

    expect(ids.sort()).toStrictEqual([filed.id, deleted.id].sort());
    expect(await getFolderDocumentIds('nope')).toStrictEqual([]);
  });
});

describe('countFolderDocuments', () => {
  it('counts the user\'s documents in use per folder', async () => {
    const user = await createTestUser();
    const work = await createTestFolder({ userId: user.id });
    const home = await createTestFolder({ userId: user.id });
    await createTestFolder({ userId: user.id });
    await createDocumentInFolder(user.id, work.id);
    await createDocumentInFolder(user.id, work.id);
    await createDocumentInFolder(user.id, work.id, new Date());
    await createDocumentInFolder(user.id, home.id);
    await createDocumentWithTitle(user.id);

    expect(await countFolderDocuments(user.id)).toStrictEqual(new Map([
      [work.id, 2],
      [home.id, 1],
    ]));
  });

  it('counts what others filed in a folder of the user\'s', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });
    await createTestFolderMember({ folderId: folder.id, userId: user.id });
    await createDocumentInFolder(other.id, folder.id);
    await createDocumentInFolder(user.id, folder.id);

    expect(await countFolderDocuments(user.id))
      .toStrictEqual(new Map([[folder.id, 2]]));
  });

  it('leaves out the folders the user is not a member of', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });
    await createDocumentInFolder(other.id, folder.id);

    expect(await countFolderDocuments(user.id)).toStrictEqual(new Map());
  });

  it('counts nothing for an invalid id', async () => {
    expect(await countFolderDocuments('nope')).toStrictEqual(new Map());
  });
});

describe('countDocuments', () => {
  it('counts the user\'s documents in use and deleted', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    await createDocumentWithTitle(user.id);
    await createDocumentWithTitle(user.id);
    await createDeletedDocument(user.id);
    await createDocumentWithTitle(other.id);

    expect(await countDocuments(user.id))
      .toStrictEqual({ total: 2, owned: 2, deleted: 1 });
  });

  it('counts the deleted documents of the user\'s folders as well', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: other.id });
    await createTestFolderMember({ folderId: folder.id, userId: user.id });
    await createDocumentWithTitle(user.id);
    await createDocumentInFolder(other.id, folder.id);
    await createDocumentInFolder(other.id, folder.id, new Date());

    expect(await countDocuments(user.id))
      .toStrictEqual({ total: 2, owned: 1, deleted: 1 });
  });

  it('keeps the documents of a shared folder off the allowance', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const shared = await createTestFolder({ userId: user.id });
    await createTestFolderMember({ folderId: shared.id, userId: other.id });
    const own = await createTestFolder({ userId: user.id });
    await createDocumentInFolder(user.id, shared.id);
    await createDocumentInFolder(other.id, shared.id);
    await createDocumentInFolder(user.id, own.id);

    expect(await countDocuments(user.id))
      .toStrictEqual({ total: 3, owned: 1, deleted: 0 });
  });

  it('counts nothing for an invalid id', async () => {
    expect(await countDocuments('not-a-uuid'))
      .toStrictEqual({ total: 0, owned: 0, deleted: 0 });
  });
});

describe('countOwnedDocuments', () => {
  it('counts the documents the user created', async () => {
    const user = await createTestUser();
    await createDocumentWithTitle(user.id);
    await createDocumentWithTitle(user.id);

    expect(await countOwnedDocuments(user.id)).toBe(2);
  });

  it('leaves out documents shared with the user', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    await createDocumentWithTitle(collaborator.id);
    const shared = await createSharedDocument(owner.id);
    await connectDocumentCollaborator(shared.id, collaborator.id);

    expect(await countOwnedDocuments(collaborator.id)).toBe(1);
  });

  it('leaves out deleted documents', async () => {
    const user = await createTestUser();
    await createDocumentWithTitle(user.id);
    await createDeletedDocument(user.id);

    expect(await countOwnedDocuments(user.id)).toBe(1);
  });

  it('leaves out the documents of a shared folder', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const shared = await createTestFolder({ userId: user.id });
    await createTestFolderMember({ folderId: shared.id, userId: other.id });
    await createDocumentInFolder(user.id, shared.id);
    await createDocumentWithTitle(user.id);

    expect(await countOwnedDocuments(user.id)).toBe(1);
    expect(await countOwnedDocuments(other.id)).toBe(0);
  });

  it('counts the documents of a folder of the user\'s own', async () => {
    const user = await createTestUser();
    const own = await createTestFolder({ userId: user.id });
    await createDocumentInFolder(user.id, own.id);

    expect(await countOwnedDocuments(user.id)).toBe(1);
  });

  it('counts a document the user owns and shared once', async () => {
    const user = await createTestUser();
    const document = await createSharedDocument(user.id);
    await connectDocumentCollaborator(document.id, user.id);

    expect(await countOwnedDocuments(user.id)).toBe(1);
  });

  it('returns zero for an invalid id', async () => {
    expect(await countOwnedDocuments('not-a-uuid')).toBe(0);
  });
});

describe('softDeleteFolderDocuments', () => {
  it('deletes the owner\'s documents in the folder', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const filed = await createDocumentInFolder(user.id, folder.id);
    await db.update(documents)
      .set({ linkShared: true })
      .where(eq(documents.id, filed.id));
    const unfiled = await createDocumentWithTitle(user.id);

    const deleted = await softDeleteFolderDocuments(folder.id, user.id);

    // Sharing goes off, like for a document deleted on its own.
    expect(deleted).toStrictEqual([{ id: filed.id }]);
    const document = await getDocument(filed.id);
    expect(document?.deletedAt).toBeInstanceOf(Date);
    expect(document?.linkShared).toBe(false);
    expect((await getDocument(unfiled.id))?.deletedAt).toBeNull();
  });

  it('keeps the time a document was deleted at already', async () => {
    const user = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    const deletedAt = new Date('2026-11-01T00:00:00Z');
    const fixture = await createDocumentInFolder(user.id, folder.id, deletedAt);

    expect(await softDeleteFolderDocuments(folder.id, user.id))
      .toStrictEqual([]);
    expect((await getDocument(fixture.id))?.deletedAt).toStrictEqual(deletedAt);
  });

  it('leaves the documents of somebody else alone', async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const folder = await createTestFolder({ userId: owner.id });
    const fixture = await createDocumentInFolder(owner.id, folder.id);

    expect(await softDeleteFolderDocuments(folder.id, other.id))
      .toStrictEqual([]);
    expect((await getDocument(fixture.id))?.deletedAt).toBeNull();
  });

  it('returns nothing for an invalid id', async () => {
    expect(await softDeleteFolderDocuments('not-a-uuid', 'not-a-uuid'))
      .toStrictEqual([]);
  });
});

describe('softDeleteDocument', () => {
  it('marks the document deleted and turns sharing off', async () => {
    const user = await createTestUser();
    const fixture = await createSharedDocument(user.id);

    const deleted = await softDeleteDocument(fixture.id, user.id);

    expect(deleted).toStrictEqual({
      id: fixture.id,
      deletedAt: expect.any(Date),
    });

    const document = await getDocument(fixture.id);
    expect(document?.deletedAt).toBeInstanceOf(Date);
    expect(document?.linkShared).toBe(false);
  });

  it('does not count as an edit', async () => {
    const user = await createTestUser();
    const fixture = await createDocumentWithTitle(user.id);

    await softDeleteDocument(fixture.id, user.id);

    const document = await getDocument(fixture.id);
    expect(document?.updatedAt).toStrictEqual(fixture.updatedAt);
  });

  it('returns undefined for somebody who is not the owner', async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const fixture = await createSharedDocument(owner.id);

    expect(await softDeleteDocument(fixture.id, other.id)).toBeUndefined();

    const document = await getDocument(fixture.id);
    expect(document?.deletedAt).toBeNull();
    expect(document?.linkShared).toBe(true);
  });

  it('deletes a document of the user\'s folder somebody else created', async () => {
    const creator = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const fixture = await createDocumentInFolder(creator.id, folder.id);

    const deleted = await softDeleteDocument(fixture.id, member.id);

    expect(deleted?.id).toBe(fixture.id);

    const document = await getDocument(fixture.id);
    expect(document?.deletedAt).toBeInstanceOf(Date);
  });

  it('returns undefined for an invalid id', async () => {
    expect(await softDeleteDocument('not-a-uuid', 'not-a-uuid')).toBeUndefined();
  });
});

describe('restoreDocument', () => {
  it('clears the deletion and keeps sharing off', async () => {
    const user = await createTestUser();
    const fixture = await createDeletedDocument(user.id);

    const restored = await restoreDocument(fixture.id, user.id);

    expect(restored).toStrictEqual({ id: fixture.id, deletedAt: null });

    const document = await getDocument(fixture.id);
    expect(document?.deletedAt).toBeNull();
    expect(document?.linkShared).toBe(false);
  });

  it('keeps the document in its place in the navigation', async () => {
    const user = await createTestUser();
    const older = await createDocumentWithTitle(user.id);
    const newer = await createDocumentWithTitle(user.id);

    await softDeleteDocument(older.id, user.id);
    await restoreDocument(older.id, user.id);

    const document = await getDocument(older.id);
    expect(document?.updatedAt).toStrictEqual(older.updatedAt);
    const list = await getDocumentList(user.id);
    expect(list.map(item => item.id)).toStrictEqual([newer.id, older.id]);
  });

  it('restores a document of the user\'s folder back into the folder', async () => {
    const creator = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const fixture = await createDocumentInFolder(
      creator.id,
      folder.id,
      new Date(),
    );

    await restoreDocument(fixture.id, member.id);

    expect(await getDocumentList(member.id, folder.id)).toMatchObject([
      { id: fixture.id },
    ]);
  });

  it('returns undefined for somebody who is not the owner', async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const fixture = await createDeletedDocument(owner.id);

    expect(await restoreDocument(fixture.id, other.id)).toBeUndefined();

    const document = await getDocument(fixture.id);
    expect(document?.deletedAt).toBeInstanceOf(Date);
  });

  it('returns undefined for an invalid id', async () => {
    expect(await restoreDocument('not-a-uuid', 'not-a-uuid')).toBeUndefined();
  });
});

describe('connectCollaborator', () => {
  it('connects a user to a document', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    const document = await createSharedDocument(owner.id);

    const connection = await connectCollaborator({
      documentId: document.id,
      userId: collaborator.id,
    });

    expect(connection).toMatchObject({
      documentId: document.id,
      source: 'link',
      userId: collaborator.id,
    });
  });

  it('is idempotent for an existing connection', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    const document = await createSharedDocument(owner.id);

    await connectCollaborator({
      documentId: document.id,
      userId: collaborator.id,
    });
    await connectCollaborator({
      documentId: document.id,
      userId: collaborator.id,
    });

    const rows = await db.query.documentCollaborators.findMany({
      where: {
        documentId: document.id,
        userId: collaborator.id,
      },
    });

    expect(rows).toHaveLength(1);
  });

  it('returns undefined for an invalid id', async () => {
    expect(await connectCollaborator({
      documentId: 'not-a-uuid',
      userId: 'not-a-uuid',
    })).toBeUndefined();
  });
});

describe('removeLinkCollaborators', () => {
  it('removes the connections made through the link', async () => {
    const owner = await createTestUser();
    const collaboratorA = await createTestUser();
    const collaboratorB = await createTestUser();
    const document = await createSharedDocument(owner.id);

    await connectCollaborator({
      documentId: document.id,
      userId: collaboratorA.id,
    });
    await connectCollaborator({
      documentId: document.id,
      userId: collaboratorB.id,
    });

    await removeLinkCollaborators(document.id);

    const rows = await db.query.documentCollaborators.findMany({
      where: {
        documentId: document.id,
      },
    });

    expect(rows).toHaveLength(0);
  });

  it('keeps the people invited by e-mail', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    const document = await createSharedDocument(owner.id);

    await connectCollaborator({
      documentId: document.id,
      userId: collaborator.id,
    });
    const invite = await inviteDocumentCollaborator(
      document.id,
      'invited@example.com',
    );

    await removeLinkCollaborators(document.id);

    const rows = await db.query.documentCollaborators.findMany({
      where: { documentId: document.id },
    });

    expect(rows.map(row => row.id)).toStrictEqual([invite.id]);
  });

  it('does nothing for an invalid id', async () => {
    await expect(removeLinkCollaborators('not-a-uuid'))
      .resolves.toBeUndefined();
  });
});

describe('getDocumentForViewer', () => {
  it('tells a member of the folder the document is filed in', async () => {
    const owner = await createTestUser();
    const member = await createTestUser();
    const stranger = await createTestUser();
    const folder = await createTestFolder({ userId: owner.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const document = await createDocumentInFolder(owner.id, folder.id);

    expect(await getDocumentForViewer(document.id, viewerOf(member)))
      .toMatchObject({ isFolderMember: true });
    expect(await getDocumentForViewer(document.id, viewerOf(stranger)))
      .toMatchObject({ isFolderMember: false });
    expect(await getDocumentForViewer(document.id))
      .toMatchObject({ isFolderMember: false });
  });

  it('returns the document with the collaborator row of the viewer', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    const fixture = await createSharedDocument(owner.id);

    expect(await getDocumentForViewer(fixture.id, viewerOf(collaborator)))
      .toStrictEqual({
        id: fixture.id,
        title: fixture.title,
        linkShared: true,
        linkAccess: 'view',
        userId: owner.id,
        folderId: null,
        deletedAt: null,
        isFolderMember: false,
        collaborator: null,
      });

    const connection = await connectCollaborator({
      documentId: fixture.id,
      userId: collaborator.id,
    });

    expect(await getDocumentForViewer(fixture.id, viewerOf(collaborator)))
      .toMatchObject({
        collaborator: {
          id: connection?.id,
          source: 'link',
          userId: collaborator.id,
          email: null,
          access: null,
        },
      });
  });

  it('finds a pending invite by the address of the viewer', async () => {
    const owner = await createTestUser();
    const invitee = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      invitee.email,
      { access: 'view' },
    );

    expect(await getDocumentForViewer(fixture.id, viewerOf(invitee)))
      .toMatchObject({
        collaborator: {
          id: invite.id,
          source: 'invite',
          userId: null,
          email: invitee.email,
          access: 'view',
        },
      });
  });

  it('does not hand out somebody else\'s accepted invite by address', async () => {
    const owner = await createTestUser();
    const invitee = await createTestUser();
    const impostor = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    await inviteDocumentCollaborator(
      fixture.id,
      invitee.email,
      { userId: invitee.id, accepted: true },
    );

    expect(await getDocumentForViewer(fixture.id, {
      id: impostor.id,
      email: invitee.email,
    })).toMatchObject({ collaborator: null });
  });

  it('prefers the invite over a connection through the link', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    const fixture = await createSharedDocument(owner.id);
    await connectCollaborator({
      documentId: fixture.id,
      userId: collaborator.id,
    });
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      collaborator.email,
    );

    expect(await getDocumentForViewer(fixture.id, viewerOf(collaborator)))
      .toMatchObject({ collaborator: { id: invite.id } });
  });

  it('reports no collaborator row without a viewer', async () => {
    const owner = await createTestUser();
    const fixture = await createSharedDocument(owner.id);

    expect(await getDocumentForViewer(fixture.id))
      .toMatchObject({ collaborator: null });
    expect(await getDocumentForViewer(fixture.id, {
      id: 'not-a-uuid',
      email: owner.email,
    })).toMatchObject({ collaborator: null });
  });

  it('returns undefined for an unknown or invalid id', async () => {
    expect(await getDocumentForViewer('not-a-uuid')).toBeUndefined();
    expect(await getDocumentForViewer(crypto.randomUUID()))
      .toBeUndefined();
  });
});

describe('getInvitedCollaborators', () => {
  it('lists the invites oldest first with when they were accepted', async () => {
    const owner = await createTestUser();
    const accepted = await createTestUser();
    const linked = await createTestUser();
    const fixture = await createSharedDocument(owner.id);
    await connectCollaborator({ documentId: fixture.id, userId: linked.id });
    const first = await inviteDocumentCollaborator(
      fixture.id,
      accepted.email,
      { userId: accepted.id, accepted: true },
    );
    const second = await inviteDocumentCollaborator(
      fixture.id,
      'pending@example.com',
      { access: 'view' },
    );

    expect(await getInvitedCollaborators(fixture.id)).toStrictEqual([
      {
        id: first.id,
        userId: accepted.id,
        email: accepted.email,
        access: 'edit',
        acceptedAt: first.acceptedAt,
        name: accepted.name,
      },
      {
        id: second.id,
        userId: null,
        email: 'pending@example.com',
        access: 'view',
        acceptedAt: null,
        name: null,
      },
    ]);
    expect(first.acceptedAt).toBeInstanceOf(Date);
  });

  it('returns an empty list for an invalid id', async () => {
    expect(await getInvitedCollaborators('not-a-uuid')).toStrictEqual([]);
  });
});

describe('inviteCollaborator', () => {
  it('records a pending invite for an address without an account', async () => {
    const owner = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);

    const invite = await inviteCollaborator({
      documentId: fixture.id,
      email: 'new@example.com',
      access: 'edit',
    });

    expect(invite).toMatchObject({
      documentId: fixture.id,
      source: 'invite',
      email: 'new@example.com',
      access: 'edit',
      userId: null,
    });
  });

  it('leaves the account unlinked until the invite is accepted', async () => {
    const owner = await createTestUser();
    const invitee = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);

    const invite = await inviteCollaborator({
      documentId: fixture.id,
      email: invitee.email,
      access: 'view',
    });

    expect(invite?.userId).toBeNull();
  });

  it('turns a connection through the link into the invite', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    const fixture = await createSharedDocument(owner.id);
    const connection = await connectCollaborator({
      documentId: fixture.id,
      userId: collaborator.id,
    });

    const invite = await inviteCollaborator({
      documentId: fixture.id,
      email: collaborator.email,
      access: 'view',
      userId: collaborator.id,
    });

    expect(invite).toMatchObject({
      id: connection?.id,
      source: 'invite',
      userId: collaborator.id,
      email: collaborator.email,
      access: 'view',
    });
    expect(await db.query.documentCollaborators.findMany({
      where: { documentId: fixture.id },
    })).toHaveLength(1);
  });

  it('refuses an address that is invited already', async () => {
    const owner = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    await inviteDocumentCollaborator(fixture.id, 'twice@example.com');

    expect(await inviteCollaborator({
      documentId: fixture.id,
      email: 'twice@example.com',
      access: 'edit',
    })).toBeUndefined();
  });

  it('refuses a person who is invited already', async () => {
    const owner = await createTestUser();
    const invitee = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    await inviteDocumentCollaborator(
      fixture.id,
      'old-address@example.com',
      { userId: invitee.id },
    );

    expect(await inviteCollaborator({
      documentId: fixture.id,
      email: invitee.email,
      access: 'edit',
      userId: invitee.id,
    })).toBeUndefined();
  });

  it('returns undefined for an invalid id', async () => {
    expect(await inviteCollaborator({
      documentId: 'not-a-uuid',
      email: 'new@example.com',
      access: 'edit',
    })).toBeUndefined();
  });
});

describe('acceptInvite', () => {
  it('ties the invite to the account and stamps when', async () => {
    const owner = await createTestUser();
    const invitee = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const invite = await inviteDocumentCollaborator(fixture.id, invitee.email);

    const accepted = await acceptInvite({
      collaboratorId: invite.id,
      userId: invitee.id,
    });

    expect(accepted).toMatchObject({ id: invite.id, userId: invitee.id });
    expect(accepted?.acceptedAt).toBeInstanceOf(Date);
  });

  it('accepts an invite already tied to the account', async () => {
    const owner = await createTestUser();
    const invitee = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      invitee.email,
      { userId: invitee.id },
    );

    const accepted = await acceptInvite({
      collaboratorId: invite.id,
      userId: invitee.id,
    });

    expect(accepted?.acceptedAt).toBeInstanceOf(Date);
  });

  it('drops a connection the account made through the link', async () => {
    const owner = await createTestUser();
    const invitee = await createTestUser();
    const fixture = await createSharedDocument(owner.id);
    const invite = await inviteDocumentCollaborator(fixture.id, invitee.email);
    await connectCollaborator({ documentId: fixture.id, userId: invitee.id });

    await acceptInvite({ collaboratorId: invite.id, userId: invitee.id });

    const rows = await db.query.documentCollaborators.findMany({
      where: { documentId: fixture.id },
    });

    expect(rows.map(row => row.id)).toStrictEqual([invite.id]);
  });

  it('does not accept an invite twice', async () => {
    const owner = await createTestUser();
    const invitee = await createTestUser();
    const other = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      invitee.email,
      { userId: invitee.id, accepted: true },
    );

    expect(await acceptInvite({
      collaboratorId: invite.id,
      userId: other.id,
    })).toBeUndefined();
  });

  it('returns undefined for an invalid id', async () => {
    expect(await acceptInvite({
      collaboratorId: 'not-a-uuid',
      userId: 'not-a-uuid',
    })).toBeUndefined();
  });
});

describe('setCollaboratorAccess', () => {
  it('changes the access of an invite for the owner', async () => {
    const owner = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      'invited@example.com',
      { access: 'view' },
    );

    expect(await setCollaboratorAccess({
      documentId: fixture.id,
      ownerId: owner.id,
      collaboratorId: invite.id,
      access: 'edit',
    })).toStrictEqual({ id: invite.id, userId: null, access: 'edit' });
  });

  it('changes it for a member of the document\'s folder', async () => {
    const creator = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const fixture = await createDocumentInFolder(creator.id, folder.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      'invited@example.com',
      { access: 'view' },
    );

    const changed = await setCollaboratorAccess({
      documentId: fixture.id,
      ownerId: member.id,
      collaboratorId: invite.id,
      access: 'edit',
    });

    expect(changed?.access).toBe('edit');
  });

  it('refuses anybody but the owner', async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      'invited@example.com',
      { access: 'view' },
    );

    expect(await setCollaboratorAccess({
      documentId: fixture.id,
      ownerId: other.id,
      collaboratorId: invite.id,
      access: 'edit',
    })).toBeUndefined();
  });

  it('refuses a connection made through the link', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    const fixture = await createSharedDocument(owner.id);
    const connection = await connectCollaborator({
      documentId: fixture.id,
      userId: collaborator.id,
    });

    expect(await setCollaboratorAccess({
      documentId: fixture.id,
      ownerId: owner.id,
      collaboratorId: connection?.id ?? '',
      access: 'edit',
    })).toBeUndefined();
  });

  it('returns undefined for an invalid id', async () => {
    expect(await setCollaboratorAccess({
      documentId: 'not-a-uuid',
      ownerId: 'not-a-uuid',
      collaboratorId: 'not-a-uuid',
      access: 'edit',
    })).toBeUndefined();
  });
});

describe('removeCollaborator', () => {
  it('deletes the row for the owner', async () => {
    const owner = await createTestUser();
    const invitee = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      invitee.email,
      { userId: invitee.id, accepted: true },
    );

    expect(await removeCollaborator({
      documentId: fixture.id,
      ownerId: owner.id,
      collaboratorId: invite.id,
    })).toStrictEqual({ id: invite.id, userId: invitee.id });
    expect(await db.query.documentCollaborators.findFirst({
      where: { id: invite.id },
    })).toBeUndefined();
  });

  it('deletes the row for a member of the document\'s folder', async () => {
    const creator = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: creator.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const fixture = await createDocumentInFolder(creator.id, folder.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      'invited@example.com',
    );

    const removed = await removeCollaborator({
      documentId: fixture.id,
      ownerId: member.id,
      collaboratorId: invite.id,
    });

    expect(removed?.id).toBe(invite.id);
  });

  it('refuses anybody but the owner', async () => {
    const owner = await createTestUser();
    const other = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      'invited@example.com',
    );

    expect(await removeCollaborator({
      documentId: fixture.id,
      ownerId: other.id,
      collaboratorId: invite.id,
    })).toBeUndefined();
    expect(await db.query.documentCollaborators.findFirst({
      where: { id: invite.id },
    })).toBeDefined();
  });

  it('returns undefined for an invalid id', async () => {
    expect(await removeCollaborator({
      documentId: 'not-a-uuid',
      ownerId: 'not-a-uuid',
      collaboratorId: 'not-a-uuid',
    })).toBeUndefined();
  });
});

describe('removeViewerCollaborators', () => {
  it('drops the viewer\'s rows and nobody else\'s', async () => {
    const owner = await createTestUser();
    const viewer = await createTestUser();
    const other = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const invite = await inviteDocumentCollaborator(
      fixture.id,
      viewer.email,
      { userId: viewer.id, accepted: true },
    );
    const otherRow = await connectDocumentCollaborator(fixture.id, other.id);

    expect(await removeViewerCollaborators({
      documentId: fixture.id,
      viewer,
    })).toStrictEqual([{ id: invite.id }]);
    expect(await db.query.documentCollaborators.findMany({
      where: { documentId: fixture.id },
      columns: { id: true },
    })).toStrictEqual([{ id: otherRow.id }]);
    expect(await getDocument(fixture.id)).toBeDefined();
  });

  it('drops a pending invite of the viewer\'s address too', async () => {
    const owner = await createTestUser();
    const viewer = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);
    const link = await connectDocumentCollaborator(fixture.id, viewer.id);
    const invite = await inviteDocumentCollaborator(fixture.id, viewer.email);

    const removed = await removeViewerCollaborators({
      documentId: fixture.id,
      viewer,
    });

    expect(removed.map(row => row.id).sort())
      .toStrictEqual([link.id, invite.id].sort());
  });

  it('removes nothing for the owner', async () => {
    const owner = await createTestUser();
    const fixture = await createDocumentWithTitle(owner.id);

    expect(await removeViewerCollaborators({
      documentId: fixture.id,
      viewer: owner,
    })).toStrictEqual([]);
  });

  it('returns an empty list for an invalid id', async () => {
    expect(await removeViewerCollaborators({
      documentId: 'not-a-uuid',
      viewer: { id: 'not-a-uuid', email: 'someone@example.com' },
    })).toStrictEqual([]);
  });
});

describe('getDocumentIdsDeletedBefore', () => {
  const days = 24 * 60 * 60 * 1000;

  it('lists documents deleted before the given date', async () => {
    const user = await createTestUser();
    const old = await createDeletedDocument(
      user.id,
      new Date(Date.now() - 40 * days),
    );
    const recent = await createDeletedDocument(
      user.id,
      new Date(Date.now() - 10 * days),
    );
    const live = await createDocumentWithTitle(user.id);

    const ids = await getDocumentIdsDeletedBefore(
      new Date(Date.now() - 30 * days),
      1000,
    );

    expect(ids).toContain(old.id);
    expect(ids).not.toContain(recent.id);
    expect(ids).not.toContain(live.id);
  });

  it('lists no more than the limit', async () => {
    const user = await createTestUser();
    await createDeletedDocument(user.id, new Date(Date.now() - 40 * days));
    await createDeletedDocument(user.id, new Date(Date.now() - 41 * days));

    const ids = await getDocumentIdsDeletedBefore(
      new Date(Date.now() - 30 * days),
      1,
    );

    expect(ids).toHaveLength(1);
  });
});

describe('hardDeleteDocuments', () => {
  it('deletes the documents, their assets and collaborators', async () => {
    const owner = await createTestUser();
    const collaborator = await createTestUser();
    const deleted = await createDeletedDocument(owner.id);
    const other = await createDocumentWithTitle(owner.id);
    await connectDocumentCollaborator(deleted.id, collaborator.id);
    const asset = await createTestAsset(deleted.id);
    const kept = await createTestAsset(other.id);

    expect(await hardDeleteDocuments([deleted.id, randomUUID()])).toBe(1);

    expect(await getDocument(deleted.id)).toBeUndefined();
    expect(await getDocument(other.id)).toBeDefined();
    expect(await getDocumentAsset(asset.id)).toBeUndefined();
    expect(await getDocumentAsset(kept.id)).toEqual(kept);
    expect(await db.query.documentCollaborators.findMany({
      where: { documentId: deleted.id },
    })).toHaveLength(0);
  });

  it('deletes the pins of the documents', async () => {
    const owner = await createTestUser();
    const deleted = await createDeletedDocument(owner.id);
    const other = await createDocumentWithTitle(owner.id);
    await pinTestDocument(deleted.id, owner.id);
    await pinTestDocument(other.id, owner.id);

    await hardDeleteDocuments([deleted.id]);

    expect(await getPins(owner.id)).toStrictEqual([other.id]);
  });

  it('does nothing without ids', async () => {
    await expect(hardDeleteDocuments([])).resolves.toBe(0);
  });
});

describe('pinDocument', () => {
  it('pins the document for the user', async () => {
    const user = await createTestUser();
    const document = await createDocumentWithTitle(user.id);

    await pinDocument({ documentId: document.id, userId: user.id });

    expect(await getPins(user.id)).toStrictEqual([document.id]);
  });

  it('keeps the time a document was first pinned', async () => {
    const user = await createTestUser();
    const document = await createDocumentWithTitle(user.id);
    const pin = await pinTestDocument(document.id, user.id);

    await pinDocument({ documentId: document.id, userId: user.id });

    const [item] = await getDocumentList(user.id);
    expect(item.pinnedAt).toStrictEqual(pin.pinnedAt);
  });

  it('does nothing for an invalid id', async () => {
    await expect(pinDocument({ documentId: 'nope', userId: 'nope' }))
      .resolves.toBeUndefined();
  });
});

describe('unpinDocument', () => {
  it('removes the user\'s pin and leaves the others', async () => {
    const owner = await createTestUser();
    const user = await createTestUser();
    const document = await createSharedDocument(owner.id);
    await pinTestDocument(document.id, owner.id);
    await pinTestDocument(document.id, user.id);

    expect(await unpinDocument({ documentId: document.id, userId: user.id }))
      .toBe(1);

    expect(await getPins(user.id)).toStrictEqual([]);
    expect(await getPins(owner.id)).toStrictEqual([document.id]);
  });
});

describe('deleteDocumentPins', () => {
  it('unpins the document for everybody', async () => {
    const owner = await createTestUser();
    const user = await createTestUser();
    const document = await createSharedDocument(owner.id);
    const other = await createDocumentWithTitle(owner.id);
    await pinTestDocument(document.id, owner.id);
    await pinTestDocument(document.id, user.id);
    await pinTestDocument(other.id, owner.id);

    expect(await deleteDocumentPins(document.id)).toBe(2);

    expect(await getPins(owner.id)).toStrictEqual([other.id]);
    expect(await getPins(user.id)).toStrictEqual([]);
  });
});

describe('deleteFolderPins', () => {
  it('removes the user\'s pins on the folder\'s documents only', async () => {
    const user = await createTestUser();
    const member = await createTestUser();
    const folder = await createTestFolder({ userId: user.id });
    await createTestFolderMember({ folderId: folder.id, userId: member.id });
    const filed = await createDocumentInFolder(user.id, folder.id);
    const loose = await createDocumentWithTitle(user.id);
    await pinTestDocument(filed.id, user.id);
    await pinTestDocument(loose.id, user.id);
    await pinTestDocument(filed.id, member.id);

    expect(await deleteFolderPins({ folderId: folder.id, userId: user.id }))
      .toBe(1);

    expect(await getPins(user.id)).toStrictEqual([loose.id]);
    expect(await getPins(member.id)).toStrictEqual([filed.id]);
  });
});

describe('deleteUserPins', () => {
  it('removes every pin of the user', async () => {
    const owner = await createTestUser();
    const user = await createTestUser();
    const document = await createSharedDocument(owner.id);
    await pinTestDocument(document.id, owner.id);
    await pinTestDocument(document.id, user.id);

    expect(await deleteUserPins(user.id)).toBe(1);

    expect(await getPins(user.id)).toStrictEqual([]);
    expect(await getPins(owner.id)).toStrictEqual([document.id]);
  });
});

describe('createDocumentAsset', () => {
  it('stores an asset of a document', async () => {
    const user = await createTestUser();
    const document = await createDocumentWithTitle(user.id);
    const id = randomUUID();

    const asset = await createDocumentAsset({
      id,
      documentId: document.id,
      userId: user.id,
      storageKey: `documents/${document.id}/${id}.webp`,
      contentType: 'image/webp',
      byteSize: 1234,
      width: 800,
      height: 600,
    });

    expect(asset).toMatchObject({
      id,
      documentId: document.id,
      userId: user.id,
      width: 800,
      height: 600,
    });
  });

  it('stores an asset without an uploader', async () => {
    const user = await createTestUser();
    const document = await createDocumentWithTitle(user.id);
    const id = randomUUID();

    const asset = await createDocumentAsset({
      id,
      documentId: document.id,
      storageKey: `documents/${document.id}/${id}.webp`,
      contentType: 'image/webp',
      byteSize: 1234,
      width: 800,
      height: 600,
    });

    expect(asset.userId).toBeNull();
  });
});

describe('getDocumentAsset', () => {
  it('finds an asset by id', async () => {
    const user = await createTestUser();
    const document = await createDocumentWithTitle(user.id);
    const asset = await createTestAsset(document.id, user.id);

    expect(await getDocumentAsset(asset.id)).toEqual(asset);
  });

  it('returns undefined for an unknown or malformed id', async () => {
    expect(await getDocumentAsset(randomUUID())).toBeUndefined();
    expect(await getDocumentAsset('not-a-uuid')).toBeUndefined();
  });
});

describe('getDocumentAssets', () => {
  it('lists the assets of the given documents only', async () => {
    const user = await createTestUser();
    const document = await createDocumentWithTitle(user.id);
    const other = await createDocumentWithTitle(user.id);
    const asset = await createTestAsset(document.id);
    await createTestAsset(other.id);

    expect(await getDocumentAssets([document.id])).toEqual([asset]);
  });

  it('returns nothing without ids', async () => {
    expect(await getDocumentAssets([])).toEqual([]);
  });
});

describe('getOwnedDocumentIds', () => {
  it('lists every document the user owns, deleted ones too', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const kept = await createDocumentWithTitle(user.id);
    const deleted = await createDeletedDocument(user.id);
    await createDocumentWithTitle(other.id);

    const ids = await getOwnedDocumentIds(user.id);
    expect(ids.sort()).toStrictEqual([kept.id, deleted.id].sort());
  });
});

describe('getCollaboratingDocumentIds', () => {
  it('lists the documents of others the user has a row on', async () => {
    const owner = await createTestUser();
    const user = await createTestUser();
    const linked = await createSharedDocument(owner.id);
    const invited = await createDocumentWithTitle(owner.id);
    await createDocumentWithTitle(owner.id);
    await connectDocumentCollaborator(linked.id, user.id);
    await inviteDocumentCollaborator(invited.id, user.email, {
      userId: user.id,
      accepted: true,
    });

    const ids = await getCollaboratingDocumentIds(user.id);
    expect(ids.sort()).toStrictEqual([linked.id, invited.id].sort());
  });
});

describe('deleteUserCollaborators', () => {
  it('drops the user\'s rows and the invites to their address', async () => {
    const owner = await createTestUser();
    const user = await createTestUser();
    const other = await createTestUser();
    const document = await createSharedDocument(owner.id);
    const pending = await createDocumentWithTitle(owner.id);
    await connectDocumentCollaborator(document.id, user.id);
    await inviteDocumentCollaborator(pending.id, user.email);
    await connectDocumentCollaborator(document.id, other.id);

    expect(await deleteUserCollaborators({
      userId: user.id,
      email: user.email,
    })).toBe(2);
    expect(await getCollaboratingDocumentIds(other.id))
      .toStrictEqual([document.id]);
  });
});

describe('detachUserAssets', () => {
  it('keeps the images but forgets who uploaded them', async () => {
    const owner = await createTestUser();
    const user = await createTestUser();
    const document = await createDocumentWithTitle(owner.id);
    const asset = await createTestAsset(document.id, user.id);

    expect(await detachUserAssets(user.id)).toBe(1);
    expect(await getDocumentAsset(asset.id)).toMatchObject({
      id: asset.id,
      userId: null,
    });
  });
});
