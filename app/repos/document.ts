import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  not,
  or,
  sql,
  type InferSelectModel,
} from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import {
  DEFAULT_DOCUMENT_LINK_ACCESS,
  type DocumentAccess,
  type DocumentLinkAccess,
} from '~/constants/document';
import { db, type Executor } from '~/db';
import {
  documentAssets,
  documentCollaborators,
  documentPins,
  documents,
  folderMembers,
  users,
} from '~/db/schema';

export type Document = InferSelectModel<typeof documents>;

export type DocumentCollaborator
  = InferSelectModel<typeof documentCollaborators>;

export type DocumentAsset = InferSelectModel<typeof documentAssets>;

/** Who is looking at a document: the id and address of the session's user. */
export interface DocumentViewer {
  id: string;
  email: string;
}

export interface CreateDocumentInput {
  userId: string;
  folderId?: string | null;
}

export async function createDocument(
  input: CreateDocumentInput,
  executor: Executor = db,
) {
  const { userId, folderId = null } = input;
  const [document] = await executor.insert(documents)
    .values({
      userId,
      folderId,
    })
    .returning();

  return document;
}

export async function getDocument(id: string) {
  if (!isUuid(id)) {
    return undefined;
  }

  return db.query.documents.findFirst({
    where: {
      id,
    },
  });
}

/**
 * Reads the document alongside the viewer's collaborator row in a single
 * query. The row is theirs by user id, or by address for an invite nobody
 * has accepted yet — an invite the viewer accepted and a connection they
 * made through the link can both exist for a moment, and the invite is
 * the one that counts. `isFolderMember` says whether the viewer is a
 * member of the folder the document is filed in, which makes it theirs
 * like the one who created it. Leaves out `content`, which only the live
 * server needs.
 */
export async function getDocumentForViewer(
  id: string,
  viewer?: DocumentViewer,
) {
  if (!isUuid(id)) {
    return undefined;
  }

  const hasViewer = viewer !== undefined && isUuid(viewer.id);
  const isViewer = hasViewer ? isViewerCollaborator(viewer) : sql`FALSE`;
  const isFolderMember = hasViewer ? isInFolderOf(viewer.id) : sql`FALSE`;

  const rows = await db.select({
    id: documents.id,
    title: documents.title,
    linkShared: documents.linkShared,
    linkAccess: documents.linkAccess,
    userId: documents.userId,
    folderId: documents.folderId,
    deletedAt: documents.deletedAt,
    isFolderMember: sql<boolean>`${isFolderMember}`,
    collaborator: {
      id: documentCollaborators.id,
      source: documentCollaborators.source,
      userId: documentCollaborators.userId,
      email: documentCollaborators.email,
      access: documentCollaborators.access,
      acceptedAt: documentCollaborators.acceptedAt,
    },
  })
    .from(documents)
    .leftJoin(documentCollaborators, and(
      eq(documentCollaborators.documentId, documents.id),
      isViewer,
    ))
    .where(eq(documents.id, id));

  return rows.find(row => row.collaborator?.source === 'invite') ?? rows[0];
}

/**
 * The viewer's collaborator rows: theirs by user id, or by address for an
 * invite nobody has accepted yet.
 */
function isViewerCollaborator(viewer: DocumentViewer) {
  return or(
    eq(documentCollaborators.userId, viewer.id),
    and(
      isNull(documentCollaborators.userId),
      eq(documentCollaborators.email, viewer.email),
    ),
  );
}

/** The user is a member of the folder the document is filed in. */
function isInFolderOf(userId: string) {
  return exists(
    db.select({ one: sql`1` })
      .from(folderMembers)
      .where(and(
        eq(folderMembers.folderId, documents.folderId),
        eq(folderMembers.userId, userId),
      )),
  );
}

/** The document is filed in a folder somebody but the user is in too. */
function isInSharedFolder(userId: string) {
  return exists(
    db.select({ one: sql`1` })
      .from(folderMembers)
      .where(and(
        eq(folderMembers.folderId, documents.folderId),
        ne(folderMembers.userId, userId),
      )),
  );
}

/**
 * The document is the user's: they created it, or it is filed in a folder
 * they are a member of, whose documents belong to every member alike.
 */
function isOwnedBy(userId: string) {
  return or(eq(documents.userId, userId), isInFolderOf(userId));
}

export type DocumentForViewer
  = NonNullable<Awaited<ReturnType<typeof getDocumentForViewer>>>;

/**
 * The people invited by e-mail, oldest invite first, with the name of
 * those who have accepted. Connections made through the link are left
 * out: they are not the owner's doing and the panel does not list them.
 */
export async function getInvitedCollaborators(documentId: string) {
  if (!isUuid(documentId)) {
    return [];
  }

  return db.select({
    id: documentCollaborators.id,
    userId: documentCollaborators.userId,
    email: sql<string>`${documentCollaborators.email}`,
    access: sql<DocumentAccess>`${documentCollaborators.access}`,
    acceptedAt: documentCollaborators.acceptedAt,
    name: users.name,
  })
    .from(documentCollaborators)
    .leftJoin(users, eq(users.id, documentCollaborators.userId))
    .where(and(
      eq(documentCollaborators.documentId, documentId),
      eq(documentCollaborators.source, 'invite'),
    ))
    .orderBy(asc(documentCollaborators.createdAt));
}

/**
 * The documents the user owns or collaborates on, deleted ones left out.
 * `isOwner` tells the two apart: the user created it or is a member of
 * its folder.
 * `inviteShared` says whether anybody was invited to the document by
 * e-mail, which the navigation marks alongside `linkShared`: it rides
 * along as a correlated `EXISTS` so the list still costs one query
 * however long it is. `pinnedAt` is when the user pinned it, if they did.
 * With a `folderId`, only the documents filed in that folder.
 */
export async function getDocumentList(userId: string, folderId?: string) {
  if (!isUuid(userId) || (folderId !== undefined && !isUuid(folderId))) {
    return [];
  }

  return db.select({
    id: documents.id,
    title: documents.title,
    linkShared: documents.linkShared,
    inviteShared: hasInvites(),
    userId: documents.userId,
    isOwner: sql<boolean>`${isOwnedBy(userId)}`,
    folderId: documents.folderId,
    pinnedAt: documentPins.pinnedAt,
  })
    .from(documents)
    .leftJoin(documentPins, isPinnedBy(userId))
    .where(and(
      isNull(documents.deletedAt),
      folderId === undefined ? undefined : eq(documents.folderId, folderId),
      or(
        isOwnedBy(userId),
        exists(
          db.select({ one: sql`1` })
            .from(documentCollaborators)
            .where(and(
              eq(documentCollaborators.documentId, documents.id),
              eq(documentCollaborators.userId, userId),
            )),
        ),
      ),
    ))
    .orderBy(desc(documents.updatedAt));
}

/**
 * The deleted documents that are the user's, the ones of their folders
 * included, whoever deleted them. Deleting drops the collaborators, so a
 * document shared with the user never shows up here.
 */
export async function getDeletedDocumentList(userId: string) {
  if (!isUuid(userId)) {
    return [];
  }

  return db.select({
    id: documents.id,
    title: documents.title,
    userId: documents.userId,
  })
    .from(documents)
    .where(and(
      isOwnedBy(userId),
      isNotNull(documents.deletedAt),
    ))
    .orderBy(desc(documents.deletedAt));
}

/**
 * The documents of others the user has a collaborator row on, through an
 * invite or the link, most recently edited first, with when the user
 * pinned them and, like `getDocumentList`, who else can open them. One
 * filed in a folder of the user's is theirs, not shared with them, and
 * left out. The owner's account may be deleted, which only the user repo
 * knows, so the service filters those.
 */
export async function getSharedDocumentList(userId: string) {
  if (!isUuid(userId)) {
    return [];
  }

  // One collaborator row per user and document (a unique index), so the
  // join lists each document once.
  return db.select({
    id: documents.id,
    title: documents.title,
    linkShared: documents.linkShared,
    inviteShared: hasInvites(),
    userId: documents.userId,
    pinnedAt: documentPins.pinnedAt,
  })
    .from(documentCollaborators)
    .innerJoin(documents, eq(documents.id, documentCollaborators.documentId))
    .leftJoin(documentPins, isPinnedBy(userId))
    .where(and(
      eq(documentCollaborators.userId, userId),
      not(isOwnedBy(userId)),
      isNull(documents.deletedAt),
    ))
    .orderBy(desc(documents.updatedAt));
}

/**
 * The user's documents counted in one pass: the ones in use, the ones of
 * them that count toward the free plan (`owned`, see
 * `countOwnedDocuments`), and the deleted ones, which include those of
 * their folders.
 */
export async function countDocuments(userId: string) {
  if (!isUuid(userId)) {
    return { total: 0, owned: 0, deleted: 0 };
  }

  const isInUse = sql`${documents.deletedAt} is null`;
  const isOnAllowance = and(
    eq(documents.userId, userId),
    not(isInSharedFolder(userId)),
  );
  const [row] = await db.select({
    total: sql`count(*) filter (where ${isInUse})`.mapWith(Number),
    owned: sql`count(*) filter (where ${isInUse} and ${isOnAllowance})`
      .mapWith(Number),
    deleted: sql`count(*) filter (where ${documents.deletedAt} is not null)`
      .mapWith(Number),
  })
    .from(documents)
    .where(isOwnedBy(userId));

  return {
    total: row?.total ?? 0,
    owned: row?.owned ?? 0,
    deleted: row?.deleted ?? 0,
  };
}

/**
 * How many documents each of the user's folders holds, whoever created
 * them, deleted ones left out. A folder without any is not listed.
 */
export async function countFolderDocuments(userId: string) {
  if (!isUuid(userId)) {
    return new Map<string, number>();
  }

  const rows = await db.select({
    folderId: documents.folderId,
    count: count(),
  })
    .from(documents)
    .where(and(
      isInFolderOf(userId),
      isNull(documents.deletedAt),
    ))
    .groupBy(documents.folderId);

  return new Map(rows.map(row => [row.folderId!, row.count]));
}

/**
 * How many documents count toward the user's free plan, which is what
 * its usage meter shows: the ones they created, deleted ones left out. A
 * document filed in a shared folder counts toward nobody's allowance,
 * and neither does one somebody else shared with them.
 */
export async function countOwnedDocuments(userId: string) {
  if (!isUuid(userId)) {
    return 0;
  }

  const [row] = await db.select({ count: count() })
    .from(documents)
    .where(and(
      eq(documents.userId, userId),
      not(isInSharedFolder(userId)),
      isNull(documents.deletedAt),
    ));

  return row?.count ?? 0;
}

export async function updateDocument(
  id: string,
  input: { title?: string | null; content?: Buffer<ArrayBufferLike> | null },
) {
  const { title, content } = input;

  await db.update(documents)
    .set({ title, content, updatedAt: sql`NOW()` })
    .where(eq(documents.id, id));
}

export interface SetDocumentLinkSharedInput {
  documentId: string;
  ownerId: string;
  linkShared: boolean;
}

/**
 * Turns the link on or off, only when the document belongs to `ownerId`,
 * the members of its folder included, so the authorisation check does not
 * need a query of its own. Returns `undefined` when the document does not
 * exist, is deleted, or belongs to somebody else. Turning the link on
 * resets the link access, so a link turned on again never hands out
 * editing because it did the last time. Like the soft deletion this
 * leaves `updatedAt` alone: sharing is not an edit and should not move
 * the document in the navigation.
 */
export async function setDocumentLinkShared(
  input: SetDocumentLinkSharedInput,
  executor: Executor = db,
) {
  const { documentId, ownerId, linkShared } = input;

  if (!isUuid(documentId) || !isUuid(ownerId)) {
    return undefined;
  }

  const [document] = await executor.update(documents)
    .set({ linkShared, linkAccess: DEFAULT_DOCUMENT_LINK_ACCESS })
    .where(and(
      eq(documents.id, documentId),
      isOwnedBy(ownerId),
      isNull(documents.deletedAt),
    ))
    .returning({
      id: documents.id,
      linkShared: documents.linkShared,
      linkAccess: documents.linkAccess,
    });

  return document;
}

/**
 * Who is behind a document and where it is filed, for whoever it belongs
 * to. A deleted one is left out.
 */
export async function getOwnedDocument(documentId: string, userId: string) {
  if (!isUuid(documentId) || !isUuid(userId)) {
    return undefined;
  }

  const [document] = await db
    .select({
      id: documents.id,
      userId: documents.userId,
      folderId: documents.folderId,
    })
    .from(documents)
    .where(and(
      eq(documents.id, documentId),
      isOwnedBy(userId),
      isNull(documents.deletedAt),
    ));

  return document;
}

export interface SetDocumentFolderInput {
  documentId: string;
  /** Whoever moves it, who the document has to belong to. */
  userId: string;
  /** `null` takes the document out of its folder. */
  folderId: string | null;
}

/**
 * Files the document in a folder for whoever it belongs to, never a
 * deleted one. Whoever moves it becomes the one behind it
 * (`documents.user_id`): out of a folder it is theirs alone from then
 * on. Whether the folder is theirs is the service's to check. Moving is
 * not an edit, so `updatedAt` stays.
 */
export async function setDocumentFolder(input: SetDocumentFolderInput) {
  const { documentId, userId, folderId } = input;

  if (
    !isUuid(documentId)
    || !isUuid(userId)
    || (folderId !== null && !isUuid(folderId))
  ) {
    return undefined;
  }

  const [document] = await db.update(documents)
    .set({ folderId, userId })
    .where(and(
      eq(documents.id, documentId),
      isOwnedBy(userId),
      isNull(documents.deletedAt),
    ))
    .returning({ id: documents.id, folderId: documents.folderId });

  return document;
}

export interface SetDocumentLinkAccessInput {
  documentId: string;
  ownerId: string;
  linkAccess: DocumentLinkAccess;
}

/**
 * Changes what anyone with the link may do. Owner scoped like
 * `setDocumentLinkShared` and only for a document whose link is on, and it
 * leaves `updatedAt` alone for the same reason.
 */
export async function setDocumentLinkAccess(
  input: SetDocumentLinkAccessInput,
) {
  const { documentId, ownerId, linkAccess } = input;

  if (!isUuid(documentId) || !isUuid(ownerId)) {
    return undefined;
  }

  const [document] = await db.update(documents)
    .set({ linkAccess })
    .where(and(
      eq(documents.id, documentId),
      isOwnedBy(ownerId),
      eq(documents.linkShared, true),
      isNull(documents.deletedAt),
    ))
    .returning({
      id: documents.id,
      linkAccess: documents.linkAccess,
    });

  return document;
}

/**
 * Marks the document deleted and turns the link off in the same update.
 * Scoped to whom the document belongs, the members of its folder
 * included; returns `undefined` when the document does not exist or
 * belongs to somebody else. Neither this nor the restore touches
 * `updatedAt`: the content did not change, and a restored document should
 * land back where it was in the navigation.
 */
export async function softDeleteDocument(
  documentId: string,
  userId: string,
  executor: Executor = db,
) {
  if (!isUuid(documentId) || !isUuid(userId)) {
    return undefined;
  }

  const [document] = await executor.update(documents)
    .set({ deletedAt: sql`NOW()`, linkShared: false })
    .where(and(
      eq(documents.id, documentId),
      isOwnedBy(userId),
    ))
    .returning({
      id: documents.id,
      deletedAt: documents.deletedAt,
    });

  return document;
}

/**
 * Soft deletes every document of the owner's in the folder, like
 * `softDeleteDocument` does one. Documents already deleted keep the time
 * they were deleted at.
 */
export async function softDeleteFolderDocuments(
  folderId: string,
  ownerId: string,
  executor: Executor = db,
) {
  if (!isUuid(folderId) || !isUuid(ownerId)) {
    return [];
  }

  return executor.update(documents)
    .set({ deletedAt: sql`NOW()`, linkShared: false })
    .where(and(
      eq(documents.folderId, folderId),
      eq(documents.userId, ownerId),
      isNull(documents.deletedAt),
    ))
    .returning({ id: documents.id });
}

export interface ReassignFolderDocumentsInput {
  folderId: string;
  fromUserId: string;
  toUserId: string;
}

/**
 * Passes the documents of a folder that point at one account on to
 * another, deleted ones included: the account behind them leaves the
 * folder and the documents stay.
 */
export async function reassignFolderDocuments(
  input: ReassignFolderDocumentsInput,
  executor: Executor = db,
) {
  const { folderId, fromUserId, toUserId } = input;

  if (!isUuid(folderId) || !isUuid(fromUserId) || !isUuid(toUserId)) {
    return 0;
  }

  const reassigned = await executor.update(documents)
    .set({ userId: toUserId })
    .where(and(
      eq(documents.folderId, folderId),
      eq(documents.userId, fromUserId),
    ))
    .returning({ id: documents.id });

  return reassigned.length;
}

/** Every document filed in the folder, deleted or not. */
export async function getFolderDocumentIds(
  folderId: string,
  executor: Executor = db,
) {
  if (!isUuid(folderId)) {
    return [];
  }

  const rows = await executor
    .select({ id: documents.id })
    .from(documents)
    .where(eq(documents.folderId, folderId));

  return rows.map(row => row.id);
}

/**
 * Undoes the soft deletion, for whom the document belongs to like
 * `softDeleteDocument`. It is still filed in its folder, so it comes back
 * there. Sharing stays off — the owner has to share the document again on
 * purpose.
 */
export async function restoreDocument(documentId: string, userId: string) {
  if (!isUuid(documentId) || !isUuid(userId)) {
    return undefined;
  }

  const [document] = await db.update(documents)
    .set({ deletedAt: null })
    .where(and(
      eq(documents.id, documentId),
      isOwnedBy(userId),
    ))
    .returning({
      id: documents.id,
      deletedAt: documents.deletedAt,
    });

  return document;
}

/**
 * Documents soft deleted before the given date, oldest first. The rows are
 * locked until the transaction passed in ends, so nobody restores one of
 * them while it is being purged.
 */
export async function getDocumentIdsDeletedBefore(
  before: Date,
  limit: number,
  executor: Executor = db,
) {
  const rows = await executor
    .select({ id: documents.id })
    .from(documents)
    .where(lt(documents.deletedAt, before))
    .orderBy(asc(documents.deletedAt))
    .limit(limit)
    .for('update');

  return rows.map(row => row.id);
}

/**
 * Hard deletes documents along with their asset rows and collaborators.
 * Deleting drops the link collaborators already; clearing them again here
 * keeps the foreign key satisfied whatever state a row is in. The files
 * behind the assets are the caller's to delete. Returns how many documents
 * were deleted.
 */
export async function hardDeleteDocuments(
  ids: string[],
  executor: Executor = db,
) {
  if (ids.length === 0) {
    return 0;
  }

  return executor.transaction(async (tx) => {
    await tx.delete(documentAssets)
      .where(inArray(documentAssets.documentId, ids));
    await tx.delete(documentCollaborators)
      .where(inArray(documentCollaborators.documentId, ids));
    await tx.delete(documentPins)
      .where(inArray(documentPins.documentId, ids));
    const deleted = await tx.delete(documents)
      .where(inArray(documents.id, ids))
      .returning({ id: documents.id });

    return deleted.length;
  });
}

export interface ConnectCollaboratorInput {
  documentId: string;
  userId: string;
}

export async function connectCollaborator(input: ConnectCollaboratorInput) {
  const { documentId, userId } = input;

  if (!isUuid(documentId) || !isUuid(userId)) {
    return undefined;
  }

  const [collaborator] = await db.insert(documentCollaborators)
    .values({
      documentId,
      source: 'link',
      userId,
    })
    .onConflictDoNothing({
      target: [
        documentCollaborators.documentId,
        documentCollaborators.userId,
      ],
    })
    .returning();

  return collaborator;
}

/**
 * Drops the connections made through the link, which is what turning the
 * link off takes back. The people invited by e-mail keep their rows.
 */
export async function removeLinkCollaborators(
  documentId: string,
  executor: Executor = db,
) {
  if (!isUuid(documentId)) {
    return;
  }

  await executor.delete(documentCollaborators)
    .where(and(
      eq(documentCollaborators.documentId, documentId),
      eq(documentCollaborators.source, 'link'),
    ));
}

export interface InviteCollaboratorInput {
  documentId: string;
  email: string;
  access: DocumentAccess;
  /** The account the address already belongs to, when there is one. */
  userId?: string;
}

/**
 * Records an invite. When the address belongs to somebody who already
 * followed the link, their connection becomes the invite instead of a
 * second row for the same person. Returns `undefined` when the address or
 * the person is invited already.
 */
export async function inviteCollaborator(input: InviteCollaboratorInput) {
  const { documentId, email, access, userId } = input;

  if (!isUuid(documentId) || (userId && !isUuid(userId))) {
    return undefined;
  }

  const invited = await db.query.documentCollaborators.findFirst({
    where: { documentId, email },
    columns: { id: true },
  });

  if (invited) {
    return undefined;
  }

  const [collaborator] = await db.insert(documentCollaborators)
    .values({ documentId, source: 'invite', email, access, userId })
    .onConflictDoUpdate({
      target: [
        documentCollaborators.documentId,
        documentCollaborators.userId,
      ],
      set: { source: 'invite', email, access, updatedAt: sql`NOW()` },
      setWhere: eq(documentCollaborators.source, 'link'),
    })
    .returning();

  return collaborator;
}

export interface AcceptInviteInput {
  collaboratorId: string;
  userId: string;
}

/**
 * Stamps an invite accepted and ties it to the account that opened the
 * document with the invited address. A connection the same account made
 * through the link in the meantime goes, so the pair of document and user
 * stays unique.
 */
export async function acceptInvite(input: AcceptInviteInput) {
  const { collaboratorId, userId } = input;

  if (!isUuid(collaboratorId) || !isUuid(userId)) {
    return undefined;
  }

  return db.transaction(async (tx) => {
    const invite = await tx.query.documentCollaborators.findFirst({
      where: {
        id: collaboratorId,
        source: 'invite',
        acceptedAt: { isNull: true },
      },
      columns: { documentId: true },
    });

    if (!invite) {
      return undefined;
    }

    await tx.delete(documentCollaborators)
      .where(and(
        eq(documentCollaborators.documentId, invite.documentId),
        eq(documentCollaborators.userId, userId),
        eq(documentCollaborators.source, 'link'),
      ));

    const [collaborator] = await tx.update(documentCollaborators)
      .set({ userId, acceptedAt: sql`NOW()`, updatedAt: sql`NOW()` })
      .where(eq(documentCollaborators.id, collaboratorId))
      .returning();

    return collaborator;
  });
}

export interface OwnedCollaboratorInput {
  documentId: string;
  ownerId: string;
  collaboratorId: string;
}

/**
 * The collaborator row belongs to a document that is `ownerId`'s, the
 * members of its folder included, and not deleted, which lets the updates
 * below carry their authorisation check like `setDocumentLinkShared` does.
 */
function ownedCollaborator(input: OwnedCollaboratorInput) {
  const { documentId, ownerId, collaboratorId } = input;

  return and(
    eq(documentCollaborators.id, collaboratorId),
    eq(documentCollaborators.documentId, documentId),
    exists(
      db.select({ one: sql`1` })
        .from(documents)
        .where(and(
          eq(documents.id, documentId),
          isOwnedBy(ownerId),
          isNull(documents.deletedAt),
        )),
    ),
  );
}

export interface SetCollaboratorAccessInput extends OwnedCollaboratorInput {
  access: DocumentAccess;
}

/**
 * Changes what an invited person may do. Returns `undefined` when the row
 * is not an invite of a document the owner may change.
 */
export async function setCollaboratorAccess(
  input: SetCollaboratorAccessInput,
) {
  const { documentId, ownerId, collaboratorId, access } = input;

  if (!isUuid(documentId) || !isUuid(ownerId) || !isUuid(collaboratorId)) {
    return undefined;
  }

  const [collaborator] = await db.update(documentCollaborators)
    .set({ access, updatedAt: sql`NOW()` })
    .where(and(
      ownedCollaborator({ documentId, ownerId, collaboratorId }),
      eq(documentCollaborators.source, 'invite'),
    ))
    .returning({
      id: documentCollaborators.id,
      userId: documentCollaborators.userId,
      access: sql<DocumentAccess>`${documentCollaborators.access}`,
    });

  return collaborator;
}

/**
 * Takes somebody's access away for good: the row is deleted, so a
 * removed person can be invited afresh. Returns `undefined` when the row
 * does not belong to a document the owner may change.
 */
export async function removeCollaborator(input: OwnedCollaboratorInput) {
  const { documentId, ownerId, collaboratorId } = input;

  if (!isUuid(documentId) || !isUuid(ownerId) || !isUuid(collaboratorId)) {
    return undefined;
  }

  const [collaborator] = await db.delete(documentCollaborators)
    .where(ownedCollaborator({ documentId, ownerId, collaboratorId }))
    .returning({
      id: documentCollaborators.id,
      userId: documentCollaborators.userId,
    });

  return collaborator;
}

export interface RemoveViewerCollaboratorsInput {
  documentId: string;
  viewer: DocumentViewer;
}

/**
 * Drops every row that lists the viewer on the document, the invite and
 * a connection made through the link alike, so it leaves their
 * navigation and the owner's share panel. Returns the removed rows, none
 * for the owner, who has no row.
 */
export async function removeViewerCollaborators(
  input: RemoveViewerCollaboratorsInput,
  executor: Executor = db,
) {
  const { documentId, viewer } = input;

  if (!isUuid(documentId) || !isUuid(viewer.id)) {
    return [];
  }

  return executor.delete(documentCollaborators)
    .where(and(
      eq(documentCollaborators.documentId, documentId),
      isViewerCollaborator(viewer),
    ))
    .returning({ id: documentCollaborators.id });
}

/** Whether anybody was invited to the document by e-mail. */
function hasInvites() {
  return exists(
    db.select({ one: sql`1` })
      .from(documentCollaborators)
      .where(and(
        eq(documentCollaborators.documentId, documents.id),
        eq(documentCollaborators.source, 'invite'),
      )),
  ).mapWith(Boolean);
}

/** Joins the pin of the user onto each document, one row at most. */
function isPinnedBy(userId: string) {
  return and(
    eq(documentPins.documentId, documents.id),
    eq(documentPins.userId, userId),
  );
}

export interface DocumentPinInput {
  documentId: string;
  userId: string;
}

/**
 * Pins the document for the user. Pinning it again keeps the time it was
 * first pinned, so it stays where it is among the pinned ones.
 */
export async function pinDocument(input: DocumentPinInput) {
  const { documentId, userId } = input;

  if (!isUuid(documentId) || !isUuid(userId)) {
    return;
  }

  await db.insert(documentPins)
    .values({ documentId, userId })
    .onConflictDoNothing({
      target: [documentPins.userId, documentPins.documentId],
    });
}

export async function unpinDocument(
  input: DocumentPinInput,
  executor: Executor = db,
) {
  const { documentId, userId } = input;

  if (!isUuid(documentId) || !isUuid(userId)) {
    return 0;
  }

  const deleted = await executor.delete(documentPins)
    .where(and(
      eq(documentPins.documentId, documentId),
      eq(documentPins.userId, userId),
    ))
    .returning({ id: documentPins.id });

  return deleted.length;
}

/** Unpins the document for everybody who pinned it. */
export async function deleteDocumentPins(
  documentId: string,
  executor: Executor = db,
) {
  if (!isUuid(documentId)) {
    return 0;
  }

  const deleted = await executor.delete(documentPins)
    .where(eq(documentPins.documentId, documentId))
    .returning({ id: documentPins.id });

  return deleted.length;
}

/** Removes the user's pins on the documents filed in the folder. */
export async function deleteFolderPins(
  input: { folderId: string; userId: string },
  executor: Executor = db,
) {
  const { folderId, userId } = input;

  if (!isUuid(folderId) || !isUuid(userId)) {
    return 0;
  }

  const folderDocumentIds = executor
    .select({ id: documents.id })
    .from(documents)
    .where(eq(documents.folderId, folderId));
  const deleted = await executor.delete(documentPins)
    .where(and(
      eq(documentPins.userId, userId),
      inArray(documentPins.documentId, folderDocumentIds),
    ))
    .returning({ id: documentPins.id });

  return deleted.length;
}

/** Removes every pin of the user, on any document. */
export async function deleteUserPins(
  userId: string,
  executor: Executor = db,
) {
  if (!isUuid(userId)) {
    return 0;
  }

  const deleted = await executor.delete(documentPins)
    .where(eq(documentPins.userId, userId))
    .returning({ id: documentPins.id });

  return deleted.length;
}

export interface CreateDocumentAssetInput {
  id: string;
  documentId: string;
  userId?: string;
  storageKey: string;
  contentType: string;
  byteSize: number;
  width: number;
  height: number;
}

export async function createDocumentAsset(input: CreateDocumentAssetInput) {
  const [asset] = await db.insert(documentAssets).values(input).returning();

  return asset;
}

export async function getDocumentAsset(id: string) {
  if (!isUuid(id)) {
    return undefined;
  }

  return db.query.documentAssets.findFirst({ where: { id } });
}

export async function getDocumentAssets(
  documentIds: string[],
  executor: Executor = db,
) {
  if (documentIds.length === 0) {
    return [];
  }

  return executor
    .select()
    .from(documentAssets)
    .where(inArray(documentAssets.documentId, documentIds));
}

/**
 * Every document the user owns, deleted or not. With an executor the rows
 * stay locked until its transaction ends, like the purge of deleted
 * documents does.
 */
export async function getOwnedDocumentIds(
  userId: string,
  executor?: Executor,
) {
  if (!isUuid(userId)) {
    return [];
  }

  const query = (executor ?? db)
    .select({ id: documents.id })
    .from(documents)
    .where(eq(documents.userId, userId));
  const rows = executor ? await query.for('update') : await query;

  return rows.map(row => row.id);
}

/** The documents of others the user has a collaborator row on. */
export async function getCollaboratingDocumentIds(userId: string) {
  if (!isUuid(userId)) {
    return [];
  }

  const rows = await db
    .selectDistinct({ id: documentCollaborators.documentId })
    .from(documentCollaborators)
    .where(eq(documentCollaborators.userId, userId));

  return rows.map(row => row.id);
}

/**
 * Drops the user from the documents of others, every row that is theirs
 * by user id and every invite to their address, for the purge of a
 * deleted account.
 */
export async function deleteUserCollaborators(
  input: { userId: string; email: string },
  executor: Executor = db,
) {
  const { userId, email } = input;

  if (!isUuid(userId)) {
    return 0;
  }

  const deleted = await executor.delete(documentCollaborators)
    .where(or(
      eq(documentCollaborators.userId, userId),
      and(
        eq(documentCollaborators.source, 'invite'),
        eq(documentCollaborators.email, email),
      ),
    ))
    .returning({ id: documentCollaborators.id });

  return deleted.length;
}

/**
 * Forgets who uploaded the images the user added to the documents of
 * others: the images belong to those documents and stay with them.
 */
export async function detachUserAssets(
  userId: string,
  executor: Executor = db,
) {
  if (!isUuid(userId)) {
    return 0;
  }

  const updated = await executor.update(documentAssets)
    .set({ userId: null })
    .where(eq(documentAssets.userId, userId))
    .returning({ id: documentAssets.id });

  return updated.length;
}
