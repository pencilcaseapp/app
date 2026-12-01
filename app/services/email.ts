import { render } from 'react-email';
import type React from 'react';
import { sendLettermintEmail } from '~/clients/lettermint';
import { getConfig } from '~/config';
import {
  emailIdempotencyKey,
  type EmailTemplate,
} from '~/constants/email';
import {
  claimEmailLog,
  insertQueuedEmailLog,
  markEmailLogFailed,
  markEmailLogSent,
  markEmailLogSkipped,
} from '~/repos/email-log';
import { normalizeEmail } from '~/utils/email';

export type EmailData = {
  name?: string;
  email: string;
};

export type SendEmailInput = {
  to: EmailData;
  /** Where an answer goes instead of our own sender address. */
  replyTo?: string;
  subject: string;
  /** What the log keeps instead, for a subject that holds a code. */
  logSubject?: string;
  email: React.ReactElement;
  template: EmailTemplate;
  /**
   * What makes this send unique within its template — the id of whatever
   * caused it. See `emailIdempotencyKey` for the scope each template uses.
   */
  idempotencyScope: string;
  userId?: string;
};

/**
 * Sends one transactional e-mail, at most once. The idempotency key is
 * claimed in `email_logs` before the provider is called, so a retried job
 * or a redelivered webhook finds the key taken and sends nothing; the same
 * key goes to Lettermint, which drops the duplicate should a send have
 * reached them without us recording the answer.
 */
export async function sendEmail(input: SendEmailInput) {
  const {
    to,
    replyTo,
    subject,
    logSubject = subject,
    email,
    template,
    idempotencyScope,
    userId,
  } = input;
  const config = getConfig();
  const apiToken = config.email.apiToken;
  const idempotencyKey = emailIdempotencyKey(template, idempotencyScope);

  const log = await claimEmailLog({
    idempotencyKey,
    template,
    email: to.email,
    subject: logSubject,
    userId,
  });

  if (!log) {
    console.warn(`Skipping already sent email ${idempotencyKey} …`);
    return;
  }

  if (!apiToken) {
    console.warn('Email API token is not set. Skipping email sending …');
    await markEmailLogSkipped({ id: log.id, reason: 'No API token' });
    return;
  }

  if (isTestEmailAddress(to.email)) {
    console.warn(`Skipping email to the test address ${to.email} …`);
    await markEmailLogSkipped({ id: log.id, reason: 'Test address' });
    return;
  }

  const [html, text] = await Promise.all([
    render(email),
    render(email, { plainText: true }),
  ]);

  try {
    const providerMessageId = await sendLettermintEmail({
      apiToken,
      idempotencyKey,
      from: formatEmailData(config.email.from),
      to: formatEmailData(to),
      replyTo,
      subject,
      html,
      text,
    });

    await markEmailLogSent({ id: log.id, providerMessageId });
  }
  catch (error) {
    await markEmailLogFailed({
      id: log.id,
      error: error instanceof Error ? error.message : String(error),
    });

    throw error;
  }
}

/**
 * Records an e-mail the background job is going to send, under the key
 * the job's `sendEmail` will claim.
 */
export async function logQueuedEmail(input: SendEmailInput) {
  const { to, subject, template, idempotencyScope, userId } = input;

  await insertQueuedEmailLog({
    idempotencyKey: emailIdempotencyKey(template, idempotencyScope),
    template,
    email: to.email,
    subject,
    userId,
  });
}

const testEmailDomains = ['example.com', 'example.net', 'example.org'];

const testEmailTlds = ['.test', '.invalid', '.example', '.localhost'];

/**
 * The e2e tests sign their throwaway users up as `e2e-…@pencilcase.test`
 * (see e2e/utils/sign-in.ts), and the reserved example/test domains never
 * route anywhere — none of these must reach Lettermint when a real
 * token is configured.
 */
export function isTestEmailAddress(email: string) {
  const address = normalizeEmail(email);
  const atIndex = address.lastIndexOf('@');

  if (atIndex === -1) {
    return false;
  }

  const localPart = address.slice(0, atIndex);
  const domain = address.slice(atIndex + 1);

  return localPart.startsWith('e2e-')
    || testEmailDomains.includes(domain)
    || testEmailTlds.some(tld => domain.endsWith(tld));
}

function formatEmailData(data: EmailData) {
  if (data.name) {
    return `${data.name} <${data.email}>`;
  }

  return data.email;
}
