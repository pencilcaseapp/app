import { faker } from '@faker-js/faker';
import { db } from '~/db';
import { folderMembers, folders } from '~/db/schema';

export async function createTestFolder(input: {
  userId: string;
  name?: string;
  createdAt?: Date;
}) {
  const [folder] = await db.insert(folders).values({
    name: faker.commerce.department(),
    ...input,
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
  createdAt?: Date;
}) {
  const [member] = await db.insert(folderMembers).values(input).returning();

  return member;
}
