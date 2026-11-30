import { faker } from '@faker-js/faker';
import { db } from '~/db';
import { folders } from '~/db/schema';

export async function createTestFolder(input: {
  userId: string;
  name?: string;
  createdAt?: Date;
}) {
  const [folder] = await db.insert(folders).values({
    name: faker.commerce.department(),
    ...input,
  }).returning();

  return folder;
}
