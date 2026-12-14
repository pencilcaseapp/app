import {
  and,
  asc,
  count,
  eq,
  exists,
  isNotNull,
  isNull,
  ne,
  not,
  sql,
} from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import { db, type Executor } from '~/db';
import { folderMembers, folders } from '~/db/schema';

/**
 * Since when somebody is in a folder: who came in through an invite
 * counts from the day they accepted it.
 */
const memberSince = sql`coalesce(
  ${folderMembers.acceptedAt},
  ${folderMembers.createdAt}
)`;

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

export interface FolderMemberInput {
  folderId: string;
  userId: string;
}

/**
 * Takes a member out of a folder others are in too, and names who has
 * been in it longest of those who stay. Undefined when the user is not a
 * member or the only one, who deletes the folder instead. Pass a
 * transaction: the folder is locked first, so two members leaving at
 * once cannot both be the last to go.
 */
export async function removeFolderMember(
  input: FolderMemberInput,
  executor: Executor,
) {
  const { folderId, userId } = input;

  if (!isUuid(folderId) || !isUuid(userId)) {
    return undefined;
  }

  await executor
    .select({ id: folders.id })
    .from(folders)
    .where(eq(folders.id, folderId))
    .for('update');

  const memberIds = await getFolderMemberIds(folderId, executor);
  const staying = memberIds.filter(memberId => memberId !== userId);
  const isMember = staying.length < memberIds.length;

  if (!isMember || staying.length === 0) {
    return undefined;
  }

  await executor.delete(folderMembers)
    .where(and(
      eq(folderMembers.folderId, folderId),
      eq(folderMembers.userId, userId),
    ));

  return { longestMemberId: staying[0] };
}

/**
 * How many folders only the user is a member of, which is what the free
 * plan counts: a folder others are in too counts toward nobody's.
 */
export async function countOwnFolders(userId: string) {
  if (!isUuid(userId)) {
    return 0;
  }

  const [row] = await db.select({ count: count() })
    .from(folders)
    .where(and(hasMember(userId), not(hasOtherMember(userId))));

  return row?.count ?? 0;
}

/**
 * Who is in a folder, whoever has been in it longest first. An invite
 * nobody accepted yet is no member.
 */
export async function getFolderMemberIds(
  folderId: string,
  executor: Executor = db,
) {
  if (!isUuid(folderId)) {
    return [];
  }

  const members = await executor
    .select({ userId: folderMembers.userId })
    .from(folderMembers)
    .where(and(
      eq(folderMembers.folderId, folderId),
      isNotNull(folderMembers.userId),
    ))
    .orderBy(asc(memberSince), asc(folderMembers.id));

  return members.flatMap(member => member.userId ?? []);
}

/**
 * The members of a folder, whoever has been in it longest first, then
 * the invites nobody accepted yet in the order they were sent.
 */
export async function getFolderPeople(folderId: string) {
  if (!isUuid(folderId)) {
    return [];
  }

  return db
    .select({
      id: folderMembers.id,
      userId: folderMembers.userId,
      email: folderMembers.email,
    })
    .from(folderMembers)
    .where(eq(folderMembers.folderId, folderId))
    .orderBy(
      asc(isNull(folderMembers.userId)),
      asc(memberSince),
      asc(folderMembers.id),
    );
}

/** One member or invite of a folder, by the id of its row. */
export async function getFolderPerson(folderId: string, personId: string) {
  if (!isUuid(folderId) || !isUuid(personId)) {
    return undefined;
  }

  const [person] = await db
    .select({ id: folderMembers.id, userId: folderMembers.userId })
    .from(folderMembers)
    .where(and(
      eq(folderMembers.folderId, folderId),
      eq(folderMembers.id, personId),
    ));

  return person;
}

/**
 * Invites an address to a folder, undefined when it is invited already
 * or came in through an invite to it.
 */
export async function insertFolderInvite(input: {
  folderId: string;
  email: string;
}) {
  if (!isUuid(input.folderId)) {
    return undefined;
  }

  const [invite] = await db.insert(folderMembers)
    .values(input)
    .onConflictDoNothing()
    .returning({ id: folderMembers.id });

  return invite;
}

/**
 * Makes the address invited to a folder a member of it, undefined when
 * no invite is waiting for it.
 */
export async function acceptFolderInvite(input: {
  folderId: string;
  email: string;
  userId: string;
}) {
  const { folderId, email, userId } = input;

  if (!isUuid(folderId) || !isUuid(userId)) {
    return undefined;
  }

  const [member] = await db.update(folderMembers)
    .set({ userId, acceptedAt: new Date() })
    .where(and(
      eq(folderMembers.folderId, folderId),
      eq(folderMembers.email, email),
      isNull(folderMembers.userId),
    ))
    .returning({ id: folderMembers.id });

  return member;
}

/** Takes back an invite nobody accepted yet, undefined when it is none. */
export async function deleteFolderInvite(input: {
  folderId: string;
  id: string;
}) {
  if (!isUuid(input.folderId) || !isUuid(input.id)) {
    return undefined;
  }

  const [invite] = await db.delete(folderMembers)
    .where(and(
      eq(folderMembers.folderId, input.folderId),
      eq(folderMembers.id, input.id),
      isNull(folderMembers.userId),
    ))
    .returning({ id: folderMembers.id });

  return invite;
}

/**
 * Takes back every invite to an address that nobody accepted, for the
 * purge of the account it belongs to.
 */
export async function deleteFolderInvitesTo(
  email: string,
  executor: Executor = db,
) {
  await executor.delete(folderMembers)
    .where(and(
      eq(folderMembers.email, email),
      isNull(folderMembers.userId),
    ));
}

/**
 * The folders the user is a member of, in alphabetical order, regardless
 * of case.
 */
export async function getUserFolders(
  userId: string,
  executor: Executor = db,
) {
  if (!isUuid(userId)) {
    return [];
  }

  return executor
    .select({
      id: folders.id,
      name: folders.name,
      isShared: hasOtherMember(userId),
      hasInvites: hasInvites(),
    })
    .from(folders)
    .where(hasMember(userId))
    .orderBy(
      asc(sql`lower(${folders.name})`),
      asc(folders.createdAt),
      asc(folders.id),
    );
}

/**
 * Deletes the folders only the user is a member of and returns how many.
 * A folder others are in too is theirs as well and stays.
 */
export async function deleteUserFolders(
  userId: string,
  executor: Executor = db,
) {
  if (!isUuid(userId)) {
    return 0;
  }

  const deleted = await executor.delete(folders)
    .where(and(hasMember(userId), not(hasOtherMember(userId))))
    .returning({ id: folders.id });

  return deleted.length;
}

/**
 * Passes the folders the user created on to whoever has been in each of
 * them longest. `folders.user_id` only says who created a folder, but it
 * references the account, which could not be purged while a folder the
 * others keep still points at it.
 */
export async function reassignCreatedFolders(
  userId: string,
  executor: Executor = db,
) {
  if (!isUuid(userId)) {
    return;
  }

  const longestMember = db
    .select({ userId: folderMembers.userId })
    .from(folderMembers)
    .where(and(
      eq(folderMembers.folderId, folders.id),
      isNotNull(folderMembers.userId),
    ))
    .orderBy(asc(memberSince), asc(folderMembers.id))
    .limit(1);

  await executor.update(folders)
    .set({ userId: sql`(${longestMember})` })
    .where(eq(folders.userId, userId));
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

/** Somebody is invited who has not joined the folder yet. */
function hasInvites() {
  const invite = db
    .select({ id: folderMembers.id })
    .from(folderMembers)
    .where(and(
      eq(folderMembers.folderId, folders.id),
      isNull(folderMembers.userId),
    ));

  return sql<boolean>`${exists(invite)}`;
}
