// @vitest-environment node

import { beforeEach, describe, it, expect, vi } from 'vitest';
import { createSessionCookie, getAuthSession, getPendingMagicCode, getSignInUrl, initMagicCode, InitMagicCodeError, onboardUser, signOut, signOutOtherSessions, updateProfile, verifyMagicCode, VerifyMagicCodeError } from './auth';
import { userFixture, userSessionFixture } from '~/test/fixtures/user';
import argon2 from 'argon2';
import { otpFixture } from '~/test/fixtures/otp';

const canRequestNewOtpMock = vi.fn();
const expireAllValidOtpsMock = vi.fn();
const createOtpMock = vi.fn();
const getValidOtpMock = vi.fn();
const markOtpAsUsedMock = vi.fn();
const expireOtpMock = vi.fn();
const claimOtpAttemptMock = vi.fn();
vi.mock('~/repos/otp', async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual as object,
    canRequestNewOtp: (...args: unknown[]) => canRequestNewOtpMock(...args),
    lockOtpRequests: vi.fn(),
    expireAllValidOtps: (...args: unknown[]) => expireAllValidOtpsMock(...args),
    createOtp: (...args: unknown[]) => createOtpMock(...args),
    getValidOtp: (...args: unknown[]) => getValidOtpMock(...args),
    markOtpAsUsed: (...args: unknown[]) => markOtpAsUsedMock(...args),
    expireOtp: (...args: unknown[]) => expireOtpMock(...args),
    claimOtpAttempt: (...args: unknown[]) => claimOtpAttemptMock(...args),
  };
});

const getAndRefreshUserSessionMock = vi.fn();
const expireUserSessionMock = vi.fn();
const expireOtherUserSessionsMock = vi.fn();
const updateUserMock = vi.fn();
const restoreDeletedUserMock = vi.fn(() => Promise.resolve(true));
const getOrCreateUserByEmailMock = vi.fn(
  () => ({ user: userFixture, created: false }),
);
vi.mock('~/repos/user', () => ({
  getOrCreateUserByEmail: (...args: unknown[]) =>
    getOrCreateUserByEmailMock(...args as []),
  createUserSession: () => ({
    ...userSessionFixture,
    expiresAt: new Date('2026-06-15T13:39:21.509Z'),
  }),
  getAndRefreshUserSession: (...args: unknown[]) =>
    getAndRefreshUserSessionMock(...args),
  expireUserSession: (...args: unknown[]) => expireUserSessionMock(...args),
  expireOtherUserSessions: (...args: unknown[]) =>
    expireOtherUserSessionsMock(...args),
  updateUser: (...args: unknown[]) => updateUserMock(...args),
  restoreDeletedUser: (...args: unknown[]) =>
    restoreDeletedUserMock(...args as []),
}));

vi.mock('~/db', () => ({
  db: 'db',
  transaction: (run: (tx: string) => unknown) => run('tx'),
}));

const incrementDailyStatMock = vi.fn();
vi.mock('~/repos/daily-stat', () => ({
  incrementDailyStat: (...args: unknown[]) => incrementDailyStatMock(...args),
}));

vi.mock('~/config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/config')>();
  const config = actual.getConfig();

  return {
    ...actual,
    getConfig: () => ({
      ...config,
      testAccounts: {
        ...config.testAccounts!,
        emails: ['Reviewer@Example.com'],
      },
    }),
  };
});

const sendEmailMagicCodeMock = vi.fn();
vi.mock('./email-templates', () => ({
  sendEmailMagicCode: (...args: unknown[]) => sendEmailMagicCodeMock(...args),
}));

const code = 123456;
const tokenBuffer = Buffer.from('test-token');
vi.mock('node:crypto', () => ({
  randomInt: vi.fn(() => code),
  randomBytes: vi.fn(() => tokenBuffer),
  createHash: vi.fn(() => ({
    update: vi.fn(() => ({
      digest: vi.fn(() => 'hashed-token'),
    })),
  })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  createOtpMock.mockResolvedValue(otpFixture);
  claimOtpAttemptMock.mockResolvedValue({ ...otpFixture, attempts: 1 });
  markOtpAsUsedMock.mockResolvedValue(otpFixture);
});

const validSessionCookie
  = 'session=eyJ0b2tlbiI6InlwaW5LeFd3bkF1YWVFS1lrUnRRWVRGREtKSm5JdmU1a3I2NXZzUDU2LXcifQ%3D%3D.7FWkYgIL8Aj2ImIH%2F4VgSCgJf1XI4OWWzTi1GbutCBo; Path=/; HttpOnly; SameSite=Lax';

describe('initMagicCode', () => {
  describe('when the user cannot request a new OTP', () => {
    it('returns TooManyRequests error', async () => {
      canRequestNewOtpMock.mockResolvedValueOnce(false);

      const [error] = await initMagicCode('test@example.com');

      expect(error).toEqual(InitMagicCodeError.TooManyRequests);
    });
  });

  describe('when the user can request a new OTP', () => {
    it('expires all existing OTPs', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);

      await initMagicCode('test@example.com');

      expect(expireAllValidOtpsMock)
        .toHaveBeenCalledWith('test@example.com', 'tx');
    });

    it('creates a new OTP', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('test@example.com');

      expect(createOtpMock).toHaveBeenCalledWith({
        email: 'test@example.com',
        canonicalEmail: 'test@example.com',
        codeHash: expect.any(String),
      }, 'tx');
    });

    it('does not create a user yet', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('test@example.com');

      expect(getOrCreateUserByEmailMock).not.toHaveBeenCalled();
    });

    it('normalizes the address it sends to', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('  John.Smith+promo@GMAIL.com ');

      expect(createOtpMock).toHaveBeenCalledWith({
        email: 'john.smith+promo@gmail.com',
        canonicalEmail: 'johnsmith@gmail.com',
        codeHash: expect.any(String),
      }, 'tx');
    });

    it('rate limits by the canonical mailbox', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('J.o.h.n.S.m.i.t.h+x@gmail.com');

      expect(canRequestNewOtpMock)
        .toHaveBeenCalledWith('johnsmith@gmail.com', 'tx');
      expect(expireAllValidOtpsMock)
        .toHaveBeenCalledWith('johnsmith@gmail.com', 'tx');
    });

    it('creates proper code hash', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('test@example.com');

      const codeHash = createOtpMock.mock.calls[0][0].codeHash;

      expect(await argon2.verify(codeHash, code.toString())).toBe(true);
    });

    it('sends an email with the magic code', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('test@example.com');

      expect(sendEmailMagicCodeMock).toHaveBeenCalledWith({
        to: {
          email: 'test@example.com',
        },
        code: code.toString(),
        otpId: otpFixture.id,
        userId: otpFixture.userId,
      });
    });

    it('expires the code and says so when the e-mail fails', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      sendEmailMagicCodeMock.mockRejectedValueOnce(new Error('Outage'));
      vi.spyOn(console, 'error').mockImplementationOnce(() => {});

      const [error] = await initMagicCode('test@example.com');

      expect(error).toEqual(InitMagicCodeError.EmailFailed);
      expect(expireOtpMock).toHaveBeenCalledWith(otpFixture.id);
    });
  });

  describe('for a test account', () => {
    it('creates the OTP with the fixed code', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('Claude@pencilcase.test');

      const codeHash = createOtpMock.mock.calls[0][0].codeHash;

      expect(await argon2.verify(codeHash, '000000')).toBe(true);
    });

    it('does not send an email', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('claude@pencilcase.test');

      expect(sendEmailMagicCodeMock).not.toHaveBeenCalled();
    });

    it('still rate limits the address', async () => {
      canRequestNewOtpMock.mockResolvedValueOnce(false);

      const [error] = await initMagicCode('claude@pencilcase.test');

      expect(error).toEqual(InitMagicCodeError.TooManyRequests);
    });

    it('matches a listed address', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('reviewer@example.com');

      expect(sendEmailMagicCodeMock).not.toHaveBeenCalled();
    });

    it('does not match a subdomain of a test domain', async () => {
      canRequestNewOtpMock.mockResolvedValue(true);
      await initMagicCode('claude@mail.pencilcase.test');

      expect(sendEmailMagicCodeMock).toHaveBeenCalled();
    });
  });

  describe('verifyMagicCode', () => {
    it('returns Expired error if OTP is not found', async () => {
      getValidOtpMock.mockResolvedValueOnce(undefined);

      const [error] = await verifyMagicCode(otpFixture.id, otpFixture.email, '123456');

      expect(error).toEqual(VerifyMagicCodeError.Expired);
    });

    it('returns Expired error if email does not match', async () => {
      getValidOtpMock.mockResolvedValueOnce(otpFixture);

      const [error] = await verifyMagicCode(otpFixture.id, 'test@example.com', '123456');

      expect(error).toEqual(VerifyMagicCodeError.Expired);
    });

    it('returns Invalid error if code does not match', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        codeHash,
      });
      const [error] = await verifyMagicCode(otpFixture.id, otpFixture.email, '654321');

      expect(error).toEqual(VerifyMagicCodeError.Invalid);
      expect(expireOtpMock).not.toHaveBeenCalled();
      expect(markOtpAsUsedMock).not.toHaveBeenCalled();
    });

    it('expires the otp after too many wrong codes', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        codeHash,
      });
      claimOtpAttemptMock.mockResolvedValueOnce({
        ...otpFixture,
        attempts: 5,
      });

      const [error] = await verifyMagicCode(otpFixture.id, otpFixture.email, '654321');

      expect(error).toEqual(VerifyMagicCodeError.Expired);
      expect(expireOtpMock).toHaveBeenCalledWith(otpFixture.id);
    });

    it('counts every attempt before checking the code', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        codeHash,
      });

      await verifyMagicCode(otpFixture.id, otpFixture.email, code);

      expect(claimOtpAttemptMock).toHaveBeenCalledWith(otpFixture.id, 5);
    });

    it('returns Expired error if no attempt is left', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        codeHash,
      });
      claimOtpAttemptMock.mockResolvedValueOnce(undefined);

      const [error]
        = await verifyMagicCode(otpFixture.id, otpFixture.email, code);

      expect(error).toEqual(VerifyMagicCodeError.Expired);
      expect(markOtpAsUsedMock).not.toHaveBeenCalled();
    });

    it('returns Expired error if the code was used meanwhile', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        codeHash,
      });
      markOtpAsUsedMock.mockResolvedValueOnce(undefined);

      const [error]
        = await verifyMagicCode(otpFixture.id, otpFixture.email, code);

      expect(error).toEqual(VerifyMagicCodeError.Expired);
      expect(getOrCreateUserByEmailMock).not.toHaveBeenCalled();
    });

    it('spends the code and creates the user in one transaction', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        codeHash,
      });

      await verifyMagicCode(otpFixture.id, otpFixture.email, code);

      expect(markOtpAsUsedMock).toHaveBeenCalledWith(otpFixture.id, 'tx');
      expect(getOrCreateUserByEmailMock)
        .toHaveBeenCalledWith(otpFixture.email.toLowerCase(), 'tx');
    });

    it('returns otp and user if code matches', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        codeHash,
      });

      const [error, result] = await verifyMagicCode(
        otpFixture.id,
        otpFixture.email,
        code,
      );

      expect(error).toBeNull();
      expect(result).toEqual({
        otp: {
          ...otpFixture,
          codeHash,
        },
        user: userFixture,
        restored: false,
      });
    });

    it('restores a deleted account in the same transaction', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        codeHash,
      });
      getOrCreateUserByEmailMock.mockResolvedValueOnce({
        user: { ...userFixture, deletedAt: new Date() },
        created: false,
      });

      const [error, result] = await verifyMagicCode(
        otpFixture.id,
        otpFixture.email,
        code,
      );

      expect(error).toBeNull();
      expect(restoreDeletedUserMock)
        .toHaveBeenCalledWith(userFixture.id, 'tx');
      expect(result).toMatchObject({
        user: { id: userFixture.id, deletedAt: null },
        restored: true,
      });
    });

    it('matches the email case-insensitively', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        codeHash,
      });

      const [error] = await verifyMagicCode(
        otpFixture.id,
        otpFixture.email.toUpperCase(),
        code,
      );

      expect(error).toBeNull();
    });

    it('creates the user with the normalized address', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);

      getValidOtpMock.mockResolvedValueOnce({
        ...otpFixture,
        email: 'John@Example.com',
        codeHash,
      });

      await verifyMagicCode(otpFixture.id, 'John@Example.com', code);

      expect(getOrCreateUserByEmailMock)
        .toHaveBeenCalledWith('john@example.com', 'tx');
    });

    it('counts a new account in the daily stats', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);
      getValidOtpMock.mockResolvedValueOnce({ ...otpFixture, codeHash });
      getOrCreateUserByEmailMock
        .mockReturnValueOnce({ user: userFixture, created: true });

      await verifyMagicCode(otpFixture.id, otpFixture.email, code);

      expect(incrementDailyStatMock)
        .toHaveBeenCalledWith('accountsCreated', 1, 'tx');
    });

    it('starts a new test account at a pro domain on the paid plan', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);
      const email = 'e2e@pro.pencilcase.test';
      getValidOtpMock.mockResolvedValueOnce({ ...otpFixture, email, codeHash });
      getOrCreateUserByEmailMock.mockReturnValueOnce({
        user: { ...userFixture, email },
        created: true,
      });

      await verifyMagicCode(otpFixture.id, email, code);

      expect(updateUserMock).toHaveBeenCalledWith(
        userFixture.id,
        { hasSubscription: true },
        'tx',
      );
    });

    it('leaves every other new account on the free plan', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);
      getValidOtpMock.mockResolvedValueOnce({ ...otpFixture, codeHash });
      getOrCreateUserByEmailMock
        .mockReturnValueOnce({ user: userFixture, created: true });

      await verifyMagicCode(otpFixture.id, otpFixture.email, code);

      expect(updateUserMock).not.toHaveBeenCalled();
    });

    it('does not count a returning account', async () => {
      const code = '123456';
      const codeHash = await argon2.hash(code);
      getValidOtpMock.mockResolvedValueOnce({ ...otpFixture, codeHash });
      incrementDailyStatMock.mockClear();

      await verifyMagicCode(otpFixture.id, otpFixture.email, code);

      expect(incrementDailyStatMock).not.toHaveBeenCalled();
    });
  });
});

describe('createSessionCookie', () => {
  it('creates a session cookie', async () => {
    const cookie = await createSessionCookie({
      request: new Request('http://localhost'),
      userId: userFixture.id,
    });

    expect(cookie).toEqual('session=eyJ0b2tlbiI6ImRHVnpkQzEwYjJ0bGJnIn0%3D.pE9RChiDigQ%2FRdGtdew12THRAUPdb198wbNhAe0l9fw; Path=/; Expires=Mon, 15 Jun 2026 13:39:21 GMT; HttpOnly; SameSite=Lax');
  });
});

describe('getAuthSession', () => {
  it('returns null if no session cookie is present', async () => {
    const request = new Request('http://localhost');
    const session = await getAuthSession(request);

    expect(session).toBeNull();
  });

  it('returns null if session is not found', async () => {
    getAndRefreshUserSessionMock.mockResolvedValueOnce(null);

    const request = new Request('http://localhost', {
      headers: {
        Cookie: validSessionCookie,
      },
    });

    const session = await getAuthSession(request);

    expect(session).toBeNull();
  });

  it('returns authenticated session and refreshed cookie when session is valid', async () => {
    const expiresAt = new Date('2026-06-15T13:39:21.509Z');
    getAndRefreshUserSessionMock.mockResolvedValueOnce({
      session: {
        ...userSessionFixture,
        expiresAt,
      },
      user: userFixture,
      isRefreshed: true,
    });

    const request = new Request('http://localhost', {
      headers: {
        Cookie: validSessionCookie,
      },
    });

    const session = await getAuthSession(request);

    expect(session).toEqual({
      user: userFixture,
      cookieHeader: 'session=eyJ0b2tlbiI6InlwaW5LeFd3bkF1YWVFS1lrUnRRWVRGREtKSm5JdmU1a3I2NXZzUDU2LXcifQ%3D%3D.7FWkYgIL8Aj2ImIH%2F4VgSCgJf1XI4OWWzTi1GbutCBo; Path=/; Expires=Mon, 15 Jun 2026 13:39:21 GMT; HttpOnly; SameSite=Lax',
    });
  });
});

describe('getAuthSession of a deleted account', () => {
  it('returns null even if a session is still valid', async () => {
    getAndRefreshUserSessionMock.mockResolvedValueOnce({
      session: userSessionFixture,
      user: { ...userFixture, deletedAt: new Date() },
      isRefreshed: false,
    });

    const request = new Request('http://localhost', {
      headers: {
        Cookie: validSessionCookie,
      },
    });

    expect(await getAuthSession(request)).toBeNull();
  });
});

describe('signOut', () => {
  it('expires the session and clears the cookie', async () => {
    const request = new Request('http://localhost', {
      headers: {
        Cookie: validSessionCookie,
      },
    });

    const cookieHeader = await signOut(request);

    expect(expireUserSessionMock).toHaveBeenCalledWith('hashed-token');
    expect(cookieHeader).toContain('session=;');
    expect(cookieHeader).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  });

  it('clears the cookie without a session to expire', async () => {
    const cookieHeader = await signOut(new Request('http://localhost'));

    expect(expireUserSessionMock).not.toHaveBeenCalled();
    expect(cookieHeader).toContain('session=;');
  });
});

describe('getPendingMagicCode', () => {
  it('returns the code while it is valid', async () => {
    getValidOtpMock.mockResolvedValueOnce(otpFixture);

    expect(await getPendingMagicCode(otpFixture.id)).toBe(otpFixture);
    expect(getValidOtpMock).toHaveBeenCalledWith(otpFixture.id);
  });
});

describe('updateProfile', () => {
  it('updates the name and the newsletter preference', async () => {
    await updateProfile(userFixture.id, {
      name: 'John Doe',
      newsletter: false,
    });

    expect(updateUserMock).toHaveBeenCalledWith(userFixture.id, {
      name: 'John Doe',
      newsletter: false,
    });
  });
});

describe('onboardUser', () => {
  it('updates the user with the provided name and newsletter preference', async () => {
    await onboardUser(userFixture.id, {
      name: 'John Doe',
      newsletter: true,
    });

    expect(updateUserMock).toHaveBeenCalledWith(userFixture.id, {
      name: 'John Doe',
      newsletter: true,
      onboarded: true,
    });
  });
});

describe('getSignInUrl', () => {
  it('sets default return url to startpage', async () => {
    const expectedReturnUrl = encodeURIComponent('/');

    expect(getSignInUrl()).toEqual(`/signin?returnUrl=${expectedReturnUrl}`);
  });

  it('discards external return urls', async () => {
    const expectedReturnUrl = encodeURIComponent('/');

    expect(getSignInUrl('https://example.com')).toEqual(`/signin?returnUrl=${expectedReturnUrl}`);
    expect(getSignInUrl('//example.com')).toEqual(`/signin?returnUrl=${expectedReturnUrl}`);
  });
});

describe('signOutOtherSessions', () => {
  it('expires every session but the one behind the cookie', async () => {
    const request = new Request('http://localhost', {
      headers: {
        Cookie: validSessionCookie,
      },
    });

    await signOutOtherSessions(request, userFixture.id);

    expect(expireOtherUserSessionsMock)
      .toHaveBeenCalledWith(userFixture.id, 'hashed-token', 'db');
  });

  it('does nothing without a session cookie', async () => {
    await signOutOtherSessions(new Request('http://localhost'), userFixture.id);

    expect(expireOtherUserSessionsMock).not.toHaveBeenCalled();
  });
});
