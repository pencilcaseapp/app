import { claimOtpAttempt, createOtp, canRequestNewOtp, type Otp, expireAllValidOtps, expireOtp, getValidOtp, lockOtpRequests, markOtpAsUsed } from '~/repos/otp';
import { incrementDailyStat } from '~/repos/daily-stat';
import { createUserSession, expireOtherUserSessions, expireUserSession, getOrCreateUserByEmail, getAndRefreshUserSession, restoreDeletedUser, updateUser, type User } from '~/repos/user';
import { sendEmailMagicCode } from './email-templates';
import argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { createCookieSessionStorage, href } from 'react-router';
import { getConfig } from '~/config';
import { db, transaction, type Executor, type Transaction } from '~/db';
import { getNormalizedReturnUrl, withSearchParams } from '~/utils/url';
import { getCanonicalEmail, normalizeEmail } from '~/utils/email';
import { SearchParamAuth } from '~/constants/search-params';
import { MAX_CODE_ATTEMPTS } from '~/constants/code';
import { createCode } from '~/utils/code';

const config = getConfig();

const { getSession, commitSession, destroySession }
  = createCookieSessionStorage<{ token: string }>({
    cookie: {
      name: 'session',
      path: '/',
      httpOnly: true,
      secure: config.session.secure,
      secrets: [config.session.secret],
      sameSite: 'lax',
      domain: config.session.domain,
    },
  });

export enum InitMagicCodeError {
  TooManyRequests,
  EmailFailed,
}

export type InitMagicCodeResult = [InitMagicCodeError] | [null, { otp: Otp }];

export async function initMagicCode(
  email: string,
): Promise<InitMagicCodeResult> {
  const to = normalizeEmail(email);
  const canonicalEmail = getCanonicalEmail(to);

  if (!await canRequestNewOtp(canonicalEmail)) {
    return [InitMagicCodeError.TooManyRequests];
  }

  const testAccountCode = getTestAccountCode(to);
  const { code, codeHash } = await createCode(testAccountCode);

  // Requests sent in parallel all pass the check above, so it runs again
  // once they wait for one another.
  const otp = await transaction(async (tx) => {
    await lockOtpRequests(canonicalEmail, tx);

    if (!await canRequestNewOtp(canonicalEmail, tx)) {
      return undefined;
    }

    await expireAllValidOtps(canonicalEmail, tx);

    return createOtp({ email: to, canonicalEmail, codeHash }, tx);
  });

  if (!otp) {
    return [InitMagicCodeError.TooManyRequests];
  }

  if (!testAccountCode) {
    try {
      await sendEmailMagicCode({
        to: {
          email: to,
        },
        code,
        otpId: otp.id,
        userId: otp.userId ?? undefined,
      });
    }
    catch (error) {
      console.error('Sending the sign-in code failed', error);
      await expireOtp(otp.id);
      return [InitMagicCodeError.EmailFailed];
    }
  }

  return [null, { otp }];
}

/** The sign-in code of the page asking for it, while it can be entered. */
export function getPendingMagicCode(otpId: string) {
  return getValidOtp(otpId);
}

export enum VerifyMagicCodeError {
  Expired,
  Invalid,
}

export type VerifyMagicCodeResult
  = [VerifyMagicCodeError]
    | [null, { otp: Otp; user: User; restored: boolean }];

export async function verifyMagicCode(
  id: string,
  email: string,
  code: string,
): Promise<VerifyMagicCodeResult> {
  const otp = await getValidOtp(id);

  if (!otp || normalizeEmail(otp.email) !== normalizeEmail(email)) {
    return [VerifyMagicCodeError.Expired];
  }

  const attempt = await claimOtpAttempt(otp.id, MAX_CODE_ATTEMPTS);
  if (!attempt) {
    return [VerifyMagicCodeError.Expired];
  }

  const isValid = await argon2.verify(otp.codeHash, code);
  if (!isValid) {
    if (attempt.attempts >= MAX_CODE_ATTEMPTS) {
      await expireOtp(otp.id);
      return [VerifyMagicCodeError.Expired];
    }

    return [VerifyMagicCodeError.Invalid];
  }

  // The user row only exists once the address is proven, so unverified
  // sign-in requests leave nothing behind but the OTP row. Signing in to
  // a deleted account is what restores it.
  const signedIn = await transaction(async (tx) => {
    if (!await markOtpAsUsed(otp.id, tx)) {
      return undefined;
    }

    const user = await getOrCreateUser(otp.email, tx);
    const restored = user.deletedAt !== null
      && await restoreDeletedUser(user.id, tx);

    return { user: { ...user, deletedAt: null }, restored };
  });

  if (!signedIn) {
    return [VerifyMagicCodeError.Expired];
  }

  return [null, { otp, ...signedIn }];
}

export async function getAuthSession(
  request: Request,
): Promise<{ user: User; cookieHeader: string | null } | null> {
  const result = await readUserSession(request.headers.get('Cookie'));
  if (!result) {
    return null;
  }

  const { cookieSession, userSession } = result;

  let cookieHeader: string | null = null;
  if (userSession.isRefreshed) {
    cookieHeader = await commitSession(cookieSession, {
      expires: userSession.session.expiresAt,
    });
  }

  return {
    user: userSession.user,
    cookieHeader,
  };
}

export async function getAuthUserByCookie(
  cookieHeader: string | null,
): Promise<User | null> {
  const result = await readUserSession(cookieHeader);

  return result?.userSession.user ?? null;
}

export async function createSessionCookie(input: {
  request: Request;
  userId: string;
  userAgent?: string;
}) {
  const { request, userId, userAgent } = input;
  const cookieSession = await getSession(
    request.headers.get('Cookie'),
  );
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashUserSessionToken(token);
  const session = await createUserSession({ userId, tokenHash, userAgent });

  cookieSession.set('token', token);

  return commitSession(cookieSession, {
    expires: session.expiresAt,
  });
}

/**
 * Expires the session behind the cookie so the token is dead even if the
 * cookie survives, and returns the header that clears the cookie itself.
 */
export async function signOut(request: Request) {
  const cookieSession = await getSession(request.headers.get('Cookie'));
  const token = cookieSession.get('token');

  if (token) {
    await expireUserSession(hashUserSessionToken(token));
  }

  return destroySession(cookieSession);
}

/**
 * Signs the user out everywhere but the session behind the request's
 * cookie, for after a credential change: whoever got in through the old
 * mailbox does not keep their session.
 */
export async function signOutOtherSessions(
  request: Request,
  userId: string,
  executor: Executor = db,
) {
  const cookieSession = await getSession(request.headers.get('Cookie'));
  const token = cookieSession.get('token');

  if (!token) {
    return;
  }

  await expireOtherUserSessions(userId, hashUserSessionToken(token), executor);
}

export async function updateProfile(
  userId: string,
  input: { name?: string; newsletter: boolean },
) {
  const { name, newsletter } = input;
  await updateUser(userId, { name, newsletter });
}

export async function onboardUser(
  userId: string,
  input: { name?: string; newsletter?: boolean },
) {
  const { name, newsletter } = input;
  await updateUser(userId, {
    name,
    newsletter,
    onboarded: true,
  });
}

export function getSignInUrl(returnUrl: string = href('/')) {
  return withSearchParams(href('/signin'), {
    [SearchParamAuth.ReturnUrl]: getNormalizedReturnUrl(returnUrl),
  });
}

async function readUserSession(cookieHeader: string | null) {
  const cookieSession = await getSession(cookieHeader);
  const token = cookieSession.get('token');
  if (!token) {
    return null;
  }

  const tokenHash = hashUserSessionToken(token);
  const userSession = await getAndRefreshUserSession(tokenHash);
  // Deleting an account expires its sessions, this holds for any it missed.
  if (!userSession || userSession.user.deletedAt !== null) {
    return null;
  }

  return { cookieSession, userSession };
}

/**
 * The fixed code of a test account (`Config['testAccounts']`), which goes
 * through the same OTP row, attempts and rate limit as everybody else's.
 */
function getTestAccountCode(email: string) {
  const { testAccounts } = config;
  if (!testAccounts) {
    return undefined;
  }

  const domain = email.slice(email.lastIndexOf('@') + 1);
  const isTestAccount
    = testAccounts.emails.some(entry => normalizeEmail(entry) === email)
      || testAccounts.domains.includes(domain);

  return isTestAccount ? testAccounts.code : undefined;
}

function hashUserSessionToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

async function getOrCreateUser(email: string, tx: Transaction) {
  const { user, created }
    = await getOrCreateUserByEmail(normalizeEmail(email), tx);

  if (created) {
    await incrementDailyStat('accountsCreated', 1, tx);
  }

  if (created && isProTestAccount(user.email)) {
    await updateUser(user.id, { hasSubscription: true }, tx);

    return { ...user, hasSubscription: true };
  }

  return user;
}

/**
 * A test account that starts on the paid plan
 * (`Config['testAccounts']`'s `proDomains`), which no prod config has.
 */
function isProTestAccount(email: string) {
  const domain = email.slice(email.lastIndexOf('@') + 1);

  return config.testAccounts?.proDomains.includes(domain) ?? false;
}
