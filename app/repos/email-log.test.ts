import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';
import { EmailLogStatus, EmailTemplate } from '~/constants/email';
import { createTestUser } from '~/test/data-factories/user';
import { db } from '~/db';
import { emailLogs } from '~/db/schema';
import { eq } from 'drizzle-orm';
import {
  claimEmailLog,
  countEmailLogsByUser,
  deleteEmailLogsCreatedBefore,
  getEmailLog,
  getEmailLogByIdempotencyKey,
  insertQueuedEmailLog,
  markEmailLogFailed,
  markEmailLogSent,
  markEmailLogSkipped,
} from './email-log';

function logInput(overrides: Partial<{
  userId: string;
  template: EmailTemplate;
}> = {}) {
  const template = overrides.template ?? EmailTemplate.OtpCode;

  return {
    idempotencyKey: `${template}:${faker.string.uuid()}`,
    template,
    email: faker.internet.email(),
    subject: 'Your code',
    ...overrides,
  };
}

describe('claimEmailLog', () => {
  it('claims a key that is free', async () => {
    const user = await createTestUser();
    const input = logInput({ userId: user.id });

    const log = await claimEmailLog(input);

    expect(log).toMatchObject({
      idempotencyKey: input.idempotencyKey,
      template: EmailTemplate.OtpCode,
      email: input.email,
      subject: 'Your code',
      status: EmailLogStatus.Pending,
      userId: user.id,
      providerMessageId: null,
      sentAt: null,
    });
  });

  it('returns undefined when the key is already claimed', async () => {
    const input = logInput();
    await claimEmailLog(input);

    expect(await claimEmailLog(input)).toBeUndefined();
  });

  it('returns undefined when the key was already sent', async () => {
    const input = logInput();
    const claimed = await claimEmailLog(input);
    await markEmailLogSent({ id: claimed!.id, providerMessageId: 'msg_1' });

    expect(await claimEmailLog(input)).toBeUndefined();
  });

  it('claims a key again when the send before it failed', async () => {
    const input = logInput();
    const claimed = await claimEmailLog(input);
    await markEmailLogFailed({ id: claimed!.id, error: 'Boom' });

    const log = await claimEmailLog(input);

    expect(log?.id).toBe(claimed!.id);
    expect(log?.status).toBe(EmailLogStatus.Pending);
    expect(log?.error).toBeNull();
  });

  it('claims a key that was queued', async () => {
    const input = logInput();
    const queued = await insertQueuedEmailLog(input);

    const log = await claimEmailLog(input);

    expect(log?.id).toBe(queued!.id);
    expect(log?.status).toBe(EmailLogStatus.Pending);
  });
});

describe('insertQueuedEmailLog', () => {
  it('records a queued e-mail', async () => {
    const input = logInput();

    const log = await insertQueuedEmailLog(input);

    expect(log).toMatchObject({
      idempotencyKey: input.idempotencyKey,
      status: EmailLogStatus.Queued,
    });
  });

  it('leaves a key that already has a row alone', async () => {
    const input = logInput();
    const claimed = await claimEmailLog(input);
    await markEmailLogSent({ id: claimed!.id, providerMessageId: 'msg_1' });

    expect(await insertQueuedEmailLog(input)).toBeUndefined();
    const log = await getEmailLog(claimed!.id);
    expect(log?.status).toBe(EmailLogStatus.Sent);
  });
});

describe('getEmailLog', () => {
  it('reads a log back', async () => {
    const claimed = await claimEmailLog(logInput());

    const log = await getEmailLog(claimed!.id);
    expect(log?.id).toBe(claimed!.id);
  });

  it('returns undefined for an id that is not a UUID', async () => {
    expect(await getEmailLog('not-a-uuid')).toBeUndefined();
  });
});

describe('getEmailLogByIdempotencyKey', () => {
  it('finds the log of a key', async () => {
    const input = logInput();
    await claimEmailLog(input);

    const log = await getEmailLogByIdempotencyKey(input.idempotencyKey);

    expect(log?.idempotencyKey).toBe(input.idempotencyKey);
  });

  it('returns undefined for a key nothing was sent under', async () => {
    expect(await getEmailLogByIdempotencyKey('nope')).toBeUndefined();
  });
});

describe('markEmailLogSent', () => {
  it('stores the provider message id and the send time', async () => {
    const claimed = await claimEmailLog(logInput());

    const log = await markEmailLogSent({
      id: claimed!.id,
      providerMessageId: 'msg_123',
    });

    expect(log?.status).toBe(EmailLogStatus.Sent);
    expect(log?.providerMessageId).toBe('msg_123');
    expect(log?.sentAt).toBeInstanceOf(Date);
  });
});

describe('markEmailLogSkipped', () => {
  it('records why nothing was sent', async () => {
    const claimed = await claimEmailLog(logInput());

    const log = await markEmailLogSkipped({
      id: claimed!.id,
      reason: 'Test address',
    });

    expect(log?.status).toBe(EmailLogStatus.Skipped);
    expect(log?.error).toBe('Test address');
    expect(log?.sentAt).toBeNull();
  });
});

describe('markEmailLogFailed', () => {
  it('records the error', async () => {
    const claimed = await claimEmailLog(logInput());

    const log = await markEmailLogFailed({ id: claimed!.id, error: 'Boom' });

    expect(log?.status).toBe(EmailLogStatus.Failed);
    expect(log?.error).toBe('Boom');
  });
});

describe('countEmailLogsByUser', () => {
  const template = EmailTemplate.DocumentInvite;

  function invite(userId?: string) {
    return claimEmailLog(logInput({ userId, template }));
  }

  it('counts the e-mails of the template the user sent since', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const since = new Date(Date.now() - 60 * 1000);
    const sent = await invite(user.id);
    const failed = await invite(user.id);
    const skipped = await invite(user.id);
    await markEmailLogSent({ id: sent!.id });
    await markEmailLogFailed({ id: failed!.id, error: 'boom' });
    await markEmailLogSkipped({ id: skipped!.id, reason: 'Test address' });
    await claimEmailLog(logInput({ userId: user.id }));
    await invite(other.id);
    await invite();

    const count = await countEmailLogsByUser({
      userId: user.id,
      templates: [template],
      since,
    });

    expect(count).toBe(3);
  });

  it('counts several templates together', async () => {
    const user = await createTestUser();
    await invite(user.id);
    await claimEmailLog(logInput({
      userId: user.id,
      template: EmailTemplate.FolderInvite,
    }));

    const count = await countEmailLogsByUser({
      userId: user.id,
      templates: [template, EmailTemplate.FolderInvite],
      since: new Date(Date.now() - 60 * 1000),
    });

    expect(count).toBe(2);
  });

  it('leaves out the e-mails before the date', async () => {
    const user = await createTestUser();
    const old = await invite(user.id);
    await db
      .update(emailLogs)
      .set({ createdAt: new Date(Date.now() - 2 * 60 * 1000) })
      .where(eq(emailLogs.id, old!.id));
    await invite(user.id);

    const count = await countEmailLogsByUser({
      userId: user.id,
      templates: [template],
      since: new Date(Date.now() - 60 * 1000),
    });

    expect(count).toBe(1);
  });

  it('returns 0 for an id that is not a uuid', async () => {
    const count = await countEmailLogsByUser({
      userId: 'nobody',
      templates: [template],
      since: new Date(0),
    });

    expect(count).toBe(0);
  });
});

// The cutoffs sit days in the past so these tests only ever see their own
// rows — other test files write logs created around now, in parallel.
describe('deleteEmailLogsCreatedBefore', () => {
  const days = 24 * 60 * 60 * 1000;

  async function claimCreatedAt(createdAt: Date) {
    const log = await claimEmailLog(logInput());
    await db
      .update(emailLogs)
      .set({ createdAt })
      .where(eq(emailLogs.id, log!.id));

    return log!;
  }

  it('deletes logs created before the given date', async () => {
    const log = await claimCreatedAt(new Date(Date.now() - 10 * days));

    const deletedCount = await deleteEmailLogsCreatedBefore(
      new Date(Date.now() - 5 * days),
    );

    expect(deletedCount).toBeGreaterThanOrEqual(1);
    expect(await getEmailLog(log.id)).toBeUndefined();
  });

  it('keeps logs created after the given date', async () => {
    const log = await claimCreatedAt(new Date(Date.now() - 6 * days));

    await deleteEmailLogsCreatedBefore(new Date(Date.now() - 7 * days));

    expect(await getEmailLog(log.id)).toBeDefined();
  });
});
