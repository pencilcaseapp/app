import { and, asc, count, eq, sql } from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import { db, type Executor } from '~/db';
import { folders } from '~/db/schema';

export async function createFolder(
  input: { userId: string; name: string },
  executor: Executor = db,
) {
  if (!isUuid(input.userId)) {
    return undefined;
  }

  const [folder] = await executor.insert(folders).values(input).returning();

  return folder;
}

export async function getUserFolder(userId: string, folderId: string) {
  if (!isUuid(userId) || !isUuid(folderId)) {
    return undefined;
  }

  const [folder] = await db
    .select({ id: folders.id, name: folders.name })
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)));

  return folder;
}

/** Renames one of the user's folders, undefined when it is not theirs. */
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
    .where(and(eq(folders.id, input.id), eq(folders.userId, input.userId)))
    .returning();

  return folder;
}

/**
 * Deletes one of the user's folders, undefined when it is not theirs. Its
 * documents stay and go back to no folder (`ON DELETE SET NULL`).
 */
export async function deleteFolder(
  input: { id: string; userId: string },
  executor: Executor = db,
) {
  if (!isUuid(input.id) || !isUuid(input.userId)) {
    return undefined;
  }

  const [folder] = await executor.delete(folders)
    .where(and(eq(folders.id, input.id), eq(folders.userId, input.userId)))
    .returning({ id: folders.id });

  return folder;
}

export async function countUserFolders(userId: string) {
  if (!isUuid(userId)) {
    return 0;
  }

  const [row] = await db.select({ count: count() })
    .from(folders)
    .where(eq(folders.userId, userId));

  return row?.count ?? 0;
}

/** The user's folders in alphabetical order, regardless of case. */
export async function getUserFolders(userId: string) {
  if (!isUuid(userId)) {
    return [];
  }

  return db
    .select({ id: folders.id, name: folders.name })
    .from(folders)
    .where(eq(folders.userId, userId))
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
    .where(eq(folders.userId, userId))
    .returning({ id: folders.id });

  return deleted.length;
}
