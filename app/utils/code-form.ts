import { z } from 'zod';

export const codeFormSchemaVerify = z.object({
  action: z.literal('verify'),
  otp: z.string().length(6, 'Code must be 6 digits'),
});

export const codeFormSchemaResend = z.object({
  action: z.literal('resend'),
});

/** The two forms of a page that asks for a code we sent by e-mail. */
export const codeFormSchema = z.discriminatedUnion('action', [
  codeFormSchemaVerify,
  codeFormSchemaResend,
]);
