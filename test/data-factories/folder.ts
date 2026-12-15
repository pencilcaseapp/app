import { faker } from '@faker-js/faker';
import { db } from '~/db';
import { folderMembers, folders } from '~/db/schema';

export async function createTestFolder(input: {
  userId: string;
  name?: string;
  createdAt?: Date;
}) {
  const { userId, ...values } = input;
  const [folder] = await db.insert(folders).values({
    name: faker.commerce.department(),
    createdBy: userId,
    ...values,
  }).returning();

  await db.insert(folderMembers).values({
    folderId: folder.id,
    userId: input.userId,
  });

  return folder;
}

export async function createTestFolderMember(input: {
  folderId: string;
  userId: string;
  email?: string;
  acceptedAt?: Date;
  createdAt?: Date;
}) {
  const [member] = await db.insert(folderMembers).values(input).returning();

  return member;
}

/** An invite to a folder that nobody accepted yet. */
export async function createTestFolderInvite(input: {
  folderId: string;
  email?: string;
  createdAt?: Date;
}) {
  const [invite] = await db.insert(folderMembers).values({
    email: faker.internet.email().toLowerCase(),
    ...input,
  }).returning();

  return invite;
}
