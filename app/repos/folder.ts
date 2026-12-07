import { and, asc, count, eq, exists, ne, sql } from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import { db, type Executor } from '~/db';
import { folderMembers, folders } from '~/db/schema';

/**
 * Creates a folder with the user as its first member. Pass a transaction:
 * a folder without a member is one nobody can see.
 */
export async function createFolder(
  input: { userId: string; name: string },
  executor: Executor = db,
) {
  if (!isUuid(input.userId)) {
    return undefined;
  }

  const [folder] = await executor.insert(folders).values(input).returning();

  await executor.insert(folderMembers).values({
    folderId: folder.id,
    userId: input.userId,
  });

  return folder;
}

export async function getUserFolder(userId: string, folderId: string) {
  if (!isUuid(userId) || !isUuid(folderId)) {
    return undefined;
  }

  const [folder] = await db
    .select({
      id: folders.id,
      name: folders.name,
      isShared: hasOtherMember(userId),
    })
    .from(folders)
    .where(and(eq(folders.id, folderId), hasMember(userId)));

  return folder;
}

/** Renames a folder the user is a member of, undefined when they are not. */
export async function renameFolder(input: {
  id: string;
  userId: string;
  name: string;
}) {
  if (!isUuid(input.id) || !isUuid(input.userId)) {
    return undefined;
  }

  const [folder] = await db.update(folders)
    .set({ name: input.name, updatedAt: new Date() })
    .where(and(eq(folders.id, input.id), hasMember(input.userId)))
    .returning();

  return folder;
}

/**
 * Deletes a folder the user is a member of, undefined when they are not.
 * Its documents stay and go back to no folder (`ON DELETE SET NULL`).
 */
export async function deleteFolder(
  input: { id: string; userId: string },
  executor: Executor = db,
) {
  if (!isUuid(input.id) || !isUuid(input.userId)) {
    return undefined;
  }

  const [folder] = await executor.delete(folders)
    .where(and(eq(folders.id, input.id), hasMember(input.userId)))
    .returning({ id: folders.id });

  return folder;
}

export async function countUserFolders(userId: string) {
  if (!isUuid(userId)) {
    return 0;
  }

  const [row] = await db.select({ count: count() })
    .from(folders)
    .where(hasMember(userId));

  return row?.count ?? 0;
}

/**
 * The folders the user is a member of, in alphabetical order, regardless
 * of case.
 */
export async function getUserFolders(userId: string) {
  if (!isUuid(userId)) {
    return [];
  }

  return db
    .select({
      id: folders.id,
      name: folders.name,
      isShared: hasOtherMember(userId),
    })
    .from(folders)
    .where(hasMember(userId))
    .orderBy(
      asc(sql`lower(${folders.name})`),
      asc(folders.createdAt),
      asc(folders.id),
    );
}

export async function deleteUserFolders(
  userId: string,
  executor: Executor = db,
) {
  if (!isUuid(userId)) {
    return 0;
  }

  const deleted = await executor.delete(folders)
    .where(hasMember(userId))
    .returning({ id: folders.id });

  return deleted.length;
}

function hasMember(userId: string) {
  const membership = db
    .select({ id: folderMembers.id })
    .from(folderMembers)
    .where(and(
      eq(folderMembers.folderId, folders.id),
      eq(folderMembers.userId, userId),
    ));

  return exists(membership);
}

/** Somebody else is a member too, which makes the folder a shared one. */
function hasOtherMember(userId: string) {
  const otherMembership = db
    .select({ id: folderMembers.id })
    .from(folderMembers)
    .where(and(
      eq(folderMembers.folderId, folders.id),
      ne(folderMembers.userId, userId),
    ));

  return sql<boolean>`${exists(otherMembership)}`;
}
