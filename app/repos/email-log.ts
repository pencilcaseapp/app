import {
  and,
  eq,
  gt,
  inArray,
  lt,
  or,
  type InferSelectModel,
} from 'drizzle-orm';
import { validate as isUuid } from 'uuid';
import { deleteInBatches } from '~/utils/delete-in-batches';
import { db, type Executor } from '~/db';
import { emailLogs } from '~/db/schema';
import { EmailLogStatus, type EmailTemplate } from '~/constants/email';

export type EmailLog = InferSelectModel<typeof emailLogs>;

/**
 * Records an e-mail handed to the background job, so the log has it (and
 * counts it) before the job sends it. Does nothing when the key already
 * has a row.
 */
export async function insertQueuedEmailLog(input: {
  idempotencyKey: string;
  template: string;
  email: string;
  subject: string;
  userId?: string;
}) {
  const [log] = await db
    .insert(emailLogs)
    .values({ ...input, status: EmailLogStatus.Queued })
    .onConflictDoNothing({ target: emailLogs.idempotencyKey })
    .returning();

  return log;
}

/**
 * Takes the idempotency key for one send and returns the log row, or
 * `undefined` when the key is already taken — that is what blocks a
 * duplicate. A queued e-mail is claimed by its job, and a previous
 * attempt that failed before it reached the provider is claimed again;
 * anything else keeps the row it has. One statement, so two callers
 * racing for the same key cannot both win.
 */
export async function claimEmailLog(input: {
  idempotencyKey: string;
  template: string;
  email: string;
  subject: string;
  userId?: string;
}) {
  const [log] = await db
    .insert(emailLogs)
    .values({ ...input, status: EmailLogStatus.Pending })
    .onConflictDoUpdate({
      target: emailLogs.idempotencyKey,
      setWhere: inArray(
        emailLogs.status,
        [EmailLogStatus.Queued, EmailLogStatus.Failed],
      ),
      set: {
        ...input,
        status: EmailLogStatus.Pending,
        error: null,
        updatedAt: new Date(),
      },
    })
    .returning();

  return log;
}

/**
 * How many e-mails of one template the user has caused since a point in
 * time, every status included: a send that was skipped or failed was
 * still asked for, which is what a rate limit counts.
 */
export async function countEmailLogsByUser(input: {
  userId: string;
  templates: EmailTemplate[];
  since: Date;
}) {
  const { userId, templates, since } = input;

  if (!isUuid(userId)) {
    return 0;
  }

  return db.$count(
    emailLogs,
    and(
      eq(emailLogs.userId, userId),
      inArray(emailLogs.template, templates),
      gt(emailLogs.createdAt, since),
    ),
  );
}

export async function getEmailLog(id: string) {
  if (!isUuid(id)) {
    return undefined;
  }

  return db.query.emailLogs.findFirst({
    where: {
      id,
    },
  });
}

export async function getEmailLogByIdempotencyKey(idempotencyKey: string) {
  return db.query.emailLogs.findFirst({
    where: {
      idempotencyKey,
    },
  });
}

export async function markEmailLogSent(input: {
  id: string;
  providerMessageId?: string;
}) {
  const { id, providerMessageId } = input;

  const [log] = await db
    .update(emailLogs)
    .set({
      status: EmailLogStatus.Sent,
      providerMessageId,
      sentAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(emailLogs.id, id))
    .returning();

  return log;
}

export async function markEmailLogSkipped(input: {
  id: string;
  reason: string;
}) {
  const { id, reason } = input;

  const [log] = await db
    .update(emailLogs)
    .set({
      status: EmailLogStatus.Skipped,
      error: reason,
      updatedAt: new Date(),
    })
    .where(eq(emailLogs.id, id))
    .returning();

  return log;
}

export async function markEmailLogFailed(input: {
  id: string;
  error: string;
}) {
  const { id, error } = input;

  const [log] = await db
    .update(emailLogs)
    .set({
      status: EmailLogStatus.Failed,
      error,
      updatedAt: new Date(),
    })
    .where(eq(emailLogs.id, id))
    .returning();

  return log;
}

/**
 * Deletes in batches so a large backlog never turns into one long-running
 * statement holding locks on a table every send writes to.
 */
export function deleteEmailLogsCreatedBefore(before: Date) {
  return deleteInBatches(emailLogs, lt(emailLogs.createdAt, before));
}

/**
 * Deletes the log of every e-mail the user sent or was sent, the ones
 * logged against the account and the ones sent to its address, for the
 * purge of a deleted account.
 */
export async function deleteUserEmailLogs(
  input: { userId: string; email: string },
  executor: Executor = db,
) {
  const { userId, email } = input;

  if (!isUuid(userId)) {
    return 0;
  }

  const deleted = await executor.delete(emailLogs)
    .where(or(eq(emailLogs.userId, userId), eq(emailLogs.email, email)))
    .returning({ id: emailLogs.id });

  return deleted.length;
}
