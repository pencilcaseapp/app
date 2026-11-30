import { randomUUID } from 'node:crypto';
import type {
  CancellationType,
  ContractNotice,
} from '~/constants/contract-notice';
import { EmailTemplate } from '~/constants/email';
import { queueEmail } from './email-templates';

const MIN_FILL_TIME_MS = 3000;

/**
 * The website's three forms, told apart by `form`: a message to us, a
 * cancellation (§ 312k BGB) and a withdrawal (§ 356a BGB).
 */
export type ContactForm =
  | {
    form: 'message';
    email: string;
    message: string;
  }
  | {
    form: 'cancellation';
    name: string;
    email: string;
    cancellationType: CancellationType;
    reason?: string;
    endsOn?: string;
  }
  | {
    form: 'withdrawal';
    name: string;
    email: string;
  };

/** How the form was filled in: the hidden field and the time it took. */
export type ContactFormFilling = {
  honeypot: FormDataEntryValue | null;
  elapsedMs: number;
};

/**
 * Spam bots fill every field, the hidden one too, and post at once or
 * without running the website's script, which adds the elapsed time.
 */
function isSpam({ honeypot, elapsedMs }: ContactFormFilling) {
  return Boolean(honeypot) || !(elapsedMs >= MIN_FILL_TIME_MS);
}

/**
 * Carries out what one of the website's forms asks for. Spam is dropped
 * quietly, so a bot learns nothing. A cancellation or withdrawal the law
 * asks us to confirm is never dropped, so only the message form is
 * checked.
 */
export async function submitContactForm(
  form: ContactForm,
  filling: ContactFormFilling,
) {
  if (form.form === 'message') {
    if (!isSpam(filling)) {
      await sendContactMessage({ email: form.email, message: form.message });
    }

    return;
  }

  if (form.form === 'withdrawal') {
    await sendContractNotice({
      kind: 'withdrawal',
      name: form.name,
      email: form.email,
    });

    return;
  }

  const isExtraordinary = form.cancellationType === 'extraordinary';

  await sendContractNotice({
    kind: 'cancellation',
    name: form.name,
    email: form.email,
    cancellationType: form.cancellationType,
    reason: (isExtraordinary && form.reason) || null,
    endsOn: form.endsOn || null,
  });
}

/** Mails a message from the website's contact form to our inbox. */
async function sendContactMessage(input: {
  email: string;
  message: string;
}) {
  await queueEmail({
    template: EmailTemplate.ContactMessage,
    input: { messageId: randomUUID(), ...input },
  });
}

/**
 * Takes a cancellation or withdrawal from the website's forms: the
 * customer gets the confirmation the law asks for, with the time it
 * reached us, and our inbox a copy to carry it out.
 */
async function sendContractNotice(notice: ContractNotice) {
  const noticeId = randomUUID();
  const receivedAt = new Date().toISOString();

  for (const recipient of ['customer', 'inbox'] as const) {
    await queueEmail({
      template: EmailTemplate.ContractNotice,
      input: { noticeId, notice, receivedAt, recipient },
    });
  }
}
