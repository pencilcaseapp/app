import { z } from 'zod';
import {
  accountCopies,
  MAX_ACCOUNT_NAME_LENGTH,
} from '~/constants/account';

/** The name on the account, as the onboarding and the settings take it. */
export const accountNameSchema = z.string()
  .trim()
  .max(MAX_ACCOUNT_NAME_LENGTH, accountCopies.nameTooLong)
  .regex(/^[^\r\n]*$/)
  .optional();
