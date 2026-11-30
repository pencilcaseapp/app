// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EmailTemplate } from '~/constants/email';
import { submitContactForm } from './contact';
import { queueEmail } from './email-templates';

vi.mock('./email-templates', () => ({
  queueEmail: vi.fn(),
}));

const filledByAPerson = { honeypot: '', elapsedMs: 3000 };
const message = {
  form: 'message' as const,
  email: 'sam@example.com',
  message: 'Hello',
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('submitContactForm', () => {
  it('mails a message to our inbox', async () => {
    await submitContactForm(message, filledByAPerson);

    expect(queueEmail).toHaveBeenCalledTimes(1);
    expect(queueEmail).toHaveBeenCalledWith({
      template: EmailTemplate.ContactMessage,
      input: {
        messageId: expect.any(String),
        email: 'sam@example.com',
        message: 'Hello',
      },
    });
  });

  it.each([
    { honeypot: 'https://spam.example', elapsedMs: 20000 },
    { honeypot: '', elapsedMs: 2999 },
    { honeypot: null, elapsedMs: 0 },
    { honeypot: '', elapsedMs: Number.NaN },
  ])('drops spam ($honeypot, $elapsedMs)', async (filling) => {
    await submitContactForm(message, filling);

    expect(queueEmail).not.toHaveBeenCalled();
  });

  it('confirms a cancellation to the customer and our inbox', async () => {
    await submitContactForm({
      form: 'cancellation',
      name: 'Sam Doe',
      email: 'sam@example.com',
      cancellationType: 'extraordinary',
      reason: 'Down for weeks',
      endsOn: '2026-12-31',
    }, filledByAPerson);

    const notice = {
      kind: 'cancellation',
      name: 'Sam Doe',
      email: 'sam@example.com',
      cancellationType: 'extraordinary',
      reason: 'Down for weeks',
      endsOn: '2026-12-31',
    };

    expect(queueEmail).toHaveBeenCalledTimes(2);
    for (const recipient of ['customer', 'inbox']) {
      expect(queueEmail).toHaveBeenCalledWith({
        template: EmailTemplate.ContractNotice,
        input: {
          noticeId: expect.any(String),
          receivedAt: expect.any(String),
          notice,
          recipient,
        },
      });
    }
  });

  it('drops the reason of an ordinary cancellation', async () => {
    await submitContactForm({
      form: 'cancellation',
      name: 'Sam Doe',
      email: 'sam@example.com',
      cancellationType: 'ordinary',
      reason: 'Too expensive',
      endsOn: '',
    }, filledByAPerson);

    expect(queueEmail).toHaveBeenCalledWith(expect.objectContaining({
      input: expect.objectContaining({
        notice: {
          kind: 'cancellation',
          name: 'Sam Doe',
          email: 'sam@example.com',
          cancellationType: 'ordinary',
          reason: null,
          endsOn: null,
        },
      }),
    }));
  });

  it('confirms a withdrawal however fast it was sent', async () => {
    await submitContactForm({
      form: 'withdrawal',
      name: 'Sam Doe',
      email: 'sam@example.com',
    }, { honeypot: 'https://example.com', elapsedMs: 100 });

    expect(queueEmail).toHaveBeenCalledTimes(2);
    expect(queueEmail).toHaveBeenCalledWith(expect.objectContaining({
      input: expect.objectContaining({
        notice: {
          kind: 'withdrawal',
          name: 'Sam Doe',
          email: 'sam@example.com',
        },
      }),
    }));
  });
});
