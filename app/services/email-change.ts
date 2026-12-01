import argon2 from 'argon2';
import { MAX_CODE_ATTEMPTS } from '~/constants/code';
import { transaction } from '~/db';
import {
  canRequestEmailChange,
  claimEmailChangeRequestAttempt,
  createEmailChangeRequest,
  expireAllValidEmailChangeRequests,
  expireEmailChangeRequest,
  getValidEmailChangeRequest,
  lockEmailChangeRequests,
  markEmailChangeRequestAsUsed,
  type EmailChangeRequest,
} from '~/repos/email-change-request';
import { getUserByEmail, updateUser, type User } from '~/repos/user';
import { createCode } from '~/utils/code';
import { getCanonicalEmail, normalizeEmail } from '~/utils/email';
import { signOutOtherSessions } from './auth';
import { sendEmailChangeCode } from './email-templates';
import { syncCreemCustomerEmail } from './subscription';

export enum InitEmailChangeError {
  SameEmail,
  EmailTaken,
  TooManyRequests,
  EmailFailed,
}

export type InitEmailChangeResult
  = [InitEmailChangeError] | [null, { request: EmailChangeRequest }];

/**
 * Starts a change of the user's address: the code goes to the new address
 * and nothing on the user row changes until `verifyEmailChange` accepts
 * it. Only one request per user is live at a time, so a resend
 * invalidates the code before it.
 */
export async function initEmailChange(
  user: User,
  newEmail: string,
): Promise<InitEmailChangeResult> {
  const email = normalizeEmail(newEmail);
  const canonicalEmail = getCanonicalEmail(email);

  if (email === normalizeEmail(user.email)) {
    return [InitEmailChangeError.SameEmail];
  }

  if (await getUserByEmail(email)) {
    return [InitEmailChangeError.EmailTaken];
  }

  if (!await canRequestEmailChange(user.id, canonicalEmail)) {
    return [InitEmailChangeError.TooManyRequests];
  }

  const { code, codeHash } = await createCode();

  // Requests sent in parallel all pass the check above, so it runs again
  // once they wait for one another.
  const request = await transaction(async (tx) => {
    await lockEmailChangeRequests(user.id, canonicalEmail, tx);

    if (!await canRequestEmailChange(user.id, canonicalEmail, tx)) {
      return undefined;
    }

    await expireAllValidEmailChangeRequests(user.id, tx);

    return createEmailChangeRequest(
      { userId: user.id, email, canonicalEmail, codeHash },
      tx,
    );
  });

  if (!request) {
    return [InitEmailChangeError.TooManyRequests];
  }

  try {
    await sendEmailChangeCode({
      to: {
        email,
      },
      code,
      requestId: request.id,
      userId: user.id,
    });
  }
  catch (error) {
    console.error('Sending the e-mail change code failed', error);
    await expireEmailChangeRequest(request.id);
    return [InitEmailChangeError.EmailFailed];
  }

  return [null, { request }];
}

/**
 * The request behind the code page while its code can be entered. One
 * that is gone, spent or somebody else's is not there.
 */
export async function getPendingEmailChange(user: User, requestId: string) {
  const change = await getValidEmailChangeRequest(requestId);

  if (!change || change.userId !== user.id) {
    return undefined;
  }

  return change;
}

export enum VerifyEmailChangeError {
  Expired,
  Invalid,
  EmailTaken,
}

export type VerifyEmailChangeResult
  = [VerifyEmailChangeError] | [null, { user: User }];

/**
 * Accepts the code and moves the user to the new address. The request has
 * to belong to the user of the session, so a code can never be redeemed
 * against another account. The address and the other sessions change
 * together: whoever could sign in through the old mailbox is signed out
 * in the same transaction, while the session behind `request` stays.
 */
export async function verifyEmailChange(
  user: User,
  requestId: string,
  code: string,
  request: Request,
): Promise<VerifyEmailChangeResult> {
  const change = await getPendingEmailChange(user, requestId);

  if (!change) {
    return [VerifyEmailChangeError.Expired];
  }

  const attempt = await claimEmailChangeRequestAttempt(
    change.id,
    MAX_CODE_ATTEMPTS,
  );

  if (!attempt) {
    return [VerifyEmailChangeError.Expired];
  }

  const isValid = await argon2.verify(change.codeHash, code);
  if (!isValid) {
    if (attempt.attempts >= MAX_CODE_ATTEMPTS) {
      await expireEmailChangeRequest(change.id);
      return [VerifyEmailChangeError.Expired];
    }

    return [VerifyEmailChangeError.Invalid];
  }

  const result = await transaction(
    async (tx): Promise<VerifyEmailChangeResult> => {
      if (!await markEmailChangeRequestAsUsed(change.id, tx)) {
        return [VerifyEmailChangeError.Expired];
      }

      // Someone may have signed up with the address while the code was in
      // transit; the request is spent either way.
      if (await getUserByEmail(change.email)) {
        return [VerifyEmailChangeError.EmailTaken];
      }

      const updatedUser
        = await updateUser(user.id, { email: change.email }, tx);
      await signOutOtherSessions(request, user.id, tx);

      return [null, { user: updatedUser }];
    },
  );

  if (result[0] === null) {
    // The merchant of record bills and writes to the address it has.
    await syncCreemCustomerEmail(result[1].user);
  }

  return result;
}
