import { and, eq, gt, isNull, lt, or, sql, type InferSelectModel } from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import {
  CODE_REQUEST_LIMIT,
  CODE_REQUEST_WINDOW_MS,
} from '~/constants/code';
import { deleteInBatches } from '~/utils/delete-in-batches';
import { db, type Executor } from '~/db';
import { emailChangeRequests } from '~/db/schema';

export type EmailChangeRequest = InferSelectModel<typeof emailChangeRequests>;

export async function createEmailChangeRequest(
  input: {
    userId: string;
    email: string;
    canonicalEmail: string;
    codeHash: string;
  },
  executor: Executor = db,
) {
  const { userId, email, canonicalEmail, codeHash } = input;

  const [request] = await executor.insert(emailChangeRequests).values({
    userId,
    email,
    canonicalEmail,
    codeHash,
  }).returning();

  return request;
}

export async function getValidEmailChangeRequest(id: string) {
  if (!isUuid(id)) {
    return undefined;
  }

  return db.query.emailChangeRequests.findFirst({
    where: {
      id,
      expiresAt: {
        gt: new Date(),
      },
      usedAt: {
        isNull: true,
      },
    },
  });
}

export async function expireEmailChangeRequest(id: string) {
  const [request] = await db.update(emailChangeRequests)
    .set({
      expiresAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(emailChangeRequests.id, id))
    .returning();

  return request;
}

export async function expireAllValidEmailChangeRequests(
  userId: string,
  executor: Executor = db,
) {
  await executor.update(emailChangeRequests)
    .set({
      expiresAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(emailChangeRequests.userId, userId),
        gt(emailChangeRequests.expiresAt, new Date()),
        isNull(emailChangeRequests.usedAt),
      ),
    );
}

/**
 * Counts an attempt before the code is checked, in the same statement that
 * checks the request is still valid and has attempts left, so guesses sent
 * in parallel cannot get past the limit. Returns `undefined` when there is
 * no attempt left to take.
 */
export async function claimEmailChangeRequestAttempt(
  id: string,
  maxAttempts: number,
) {
  if (!isUuid(id)) {
    return undefined;
  }

  const [request] = await db.update(emailChangeRequests)
    .set({
      attempts: sql`${emailChangeRequests.attempts} + 1`,
      updatedAt: new Date(),
    })
    .where(and(
      eq(emailChangeRequests.id, id),
      gt(emailChangeRequests.expiresAt, new Date()),
      isNull(emailChangeRequests.usedAt),
      lt(emailChangeRequests.attempts, maxAttempts),
    ))
    .returning();

  return request;
}

/**
 * Returns `undefined` when the request was used or expired in the
 * meantime, so a code is only ever redeemed once.
 */
export async function markEmailChangeRequestAsUsed(
  id: string,
  executor: Executor = db,
) {
  const [request] = await executor.update(emailChangeRequests)
    .set({
      usedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(and(
      eq(emailChangeRequests.id, id),
      gt(emailChangeRequests.expiresAt, new Date()),
      isNull(emailChangeRequests.usedAt),
    ))
    .returning();

  return request;
}

/**
 * Counts the requests of the last fifteen minutes both by the account
 * making them and by the mailbox they would go to, so neither one account
 * nor several of them can flood an address with codes.
 */
/**
 * Makes the requests of a user and those for a mailbox wait for one
 * another until the transaction passed in ends, so requests sent in
 * parallel cannot all pass `canRequestEmailChange` before any of them has
 * stored its code.
 */
export async function lockEmailChangeRequests(
  userId: string,
  canonicalEmail: string,
  executor: Executor,
) {
  const userKey = `email-change:user:${userId}`;
  const emailKey = `email-change:email:${canonicalEmail}`;

  await executor.execute(
    sql`select pg_advisory_xact_lock(hashtext(${userKey}))`,
  );
  await executor.execute(
    sql`select pg_advisory_xact_lock(hashtext(${emailKey}))`,
  );
}

export async function canRequestEmailChange(
  userId: string,
  canonicalEmail: string,
  executor: Executor = db,
) {
  const windowStart = Date.now() - CODE_REQUEST_WINDOW_MS;

  const count = await executor.$count(
    emailChangeRequests,
    and(
      or(
        eq(emailChangeRequests.userId, userId),
        eq(emailChangeRequests.canonicalEmail, canonicalEmail),
      ),
      gt(emailChangeRequests.createdAt, new Date(windowStart)),
    ),
  );

  return count < CODE_REQUEST_LIMIT;
}

/**
 * Deletes in batches, like the OTPs, so a backlog never turns into one
 * long-running statement.
 */
export function deleteEmailChangeRequestsExpiredBefore(before: Date) {
  return deleteInBatches(
    emailChangeRequests,
    lt(emailChangeRequests.expiresAt, before),
  );
}

/** Deletes the user's requests, for the purge of a deleted account. */
export async function deleteUserEmailChangeRequests(
  userId: string,
  executor: Executor = db,
) {
  if (!isUuid(userId)) {
    return 0;
  }

  const deleted = await executor.delete(emailChangeRequests)
    .where(eq(emailChangeRequests.userId, userId))
    .returning({ id: emailChangeRequests.id });

  return deleted.length;
}
