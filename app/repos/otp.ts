import { eq, and, gt, lt, or, sql, type InferSelectModel, isNull } from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import {
  CODE_REQUEST_LIMIT,
  CODE_REQUEST_WINDOW_MS,
} from '~/constants/code';
import { deleteInBatches } from '~/utils/delete-in-batches';
import { db, type Executor } from '~/db';
import { otps } from '~/db/schema';

export type Otp = InferSelectModel<typeof otps>;

export async function createOtp(
  input: {
    email: string;
    canonicalEmail: string;
    codeHash: string;
  },
  executor: Executor = db,
) {
  const { email, canonicalEmail, codeHash } = input;

  const [otp] = await executor.insert(otps).values({
    email,
    canonicalEmail,
    codeHash,
  }).returning();

  return otp;
}

export async function getOtp(id: string) {
  if (!isUuid(id)) {
    return undefined;
  }

  return db.query.otps.findFirst({
    where: {
      id,
    },
  });
}

export async function getValidOtp(id: string) {
  if (!isUuid(id)) {
    return undefined;
  }

  return db.query.otps.findFirst({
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

export async function expireOtp(id: string) {
  const [otp] = await db.update(otps)
    .set({
      expiresAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(otps.id, id))
    .returning();

  return otp;
}

export async function expireAllValidOtps(
  canonicalEmail: string,
  executor: Executor = db,
) {
  await executor.update(otps)
    .set({
      expiresAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(otps.canonicalEmail, canonicalEmail),
        gt(otps.expiresAt, new Date()),
        isNull(otps.usedAt),
      ),
    )
    .returning();
}

/**
 * Counts an attempt before the code is checked, in the same statement that
 * checks the OTP is still valid and has attempts left, so guesses sent in
 * parallel cannot get past the limit. Returns `undefined` when there is
 * no attempt left to take.
 */
export async function claimOtpAttempt(id: string, maxAttempts: number) {
  if (!isUuid(id)) {
    return undefined;
  }

  const [otp] = await db.update(otps)
    .set({
      attempts: sql`${otps.attempts} + 1`,
      updatedAt: new Date(),
    })
    .where(and(
      eq(otps.id, id),
      gt(otps.expiresAt, new Date()),
      isNull(otps.usedAt),
      lt(otps.attempts, maxAttempts),
    ))
    .returning();

  return otp;
}

/**
 * Returns `undefined` when the OTP was used or expired in the meantime, so
 * a code is only ever redeemed once.
 */
export async function markOtpAsUsed(id: string, executor: Executor = db) {
  const [otp] = await executor.update(otps)
    .set({
      usedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(and(
      eq(otps.id, id),
      gt(otps.expiresAt, new Date()),
      isNull(otps.usedAt),
    ))
    .returning();

  return otp;
}

/**
 * Deletes in batches so a large backlog never turns into one long-running
 * statement holding locks on a table the sign-in flow writes to.
 */
export function deleteOtpsExpiredBefore(before: Date) {
  return deleteInBatches(otps, lt(otps.expiresAt, before));
}

/**
 * Deletes every code of the account and every code sent to its address
 * (the exact one: another mailbox can share its canonical form), for the
 * purge of a deleted account.
 */
export async function deleteUserOtps(
  input: { userId: string; email: string },
  executor: Executor = db,
) {
  const { userId, email } = input;

  if (!isUuid(userId)) {
    return 0;
  }

  const deleted = await executor.delete(otps)
    .where(or(
      eq(otps.userId, userId),
      eq(otps.email, email),
    ))
    .returning({ id: otps.id });

  return deleted.length;
}

/**
 * Makes the code requests for a mailbox wait for one another until the
 * transaction passed in ends, so requests sent in parallel cannot all pass
 * `canRequestNewOtp` before any of them has stored its code.
 */
export async function lockOtpRequests(
  canonicalEmail: string,
  executor: Executor,
) {
  const key = `otp:${canonicalEmail}`;
  await executor.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
}

export async function canRequestNewOtp(
  canonicalEmail: string,
  executor: Executor = db,
) {
  const windowStart = Date.now() - CODE_REQUEST_WINDOW_MS;

  const count = await executor.$count(
    otps,
    and(
      eq(otps.canonicalEmail, canonicalEmail),
      gt(otps.createdAt, new Date(windowStart)),
    ),
  );

  return count < CODE_REQUEST_LIMIT;
}
