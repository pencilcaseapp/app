import { inArray, type SQL } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { db } from '~/db';

const DELETE_BATCH_SIZE = 1000;

/**
 * Deletes the matching rows a batch at a time, so a large backlog never
 * turns into one long-running statement holding locks on the table.
 * Returns how many rows it deleted.
 */
export async function deleteInBatches(
  table: PgTable & { id: AnyPgColumn },
  where: SQL,
) {
  let deletedCount = 0;

  while (true) {
    const batch = db
      .select({ id: table.id })
      .from(table)
      .where(where)
      .limit(DELETE_BATCH_SIZE);

    const deleted = await db
      .delete(table)
      .where(inArray(table.id, batch))
      .returning({ id: table.id });

    deletedCount += deleted.length;

    if (deleted.length < DELETE_BATCH_SIZE) {
      return deletedCount;
    }
  }
}
