import './otp';
import { beforeEach, expect, test, vi } from 'vitest';
import { SearchParamAuth, SearchParamToast } from '~/constants/search-params';
import { otpFixture } from '~/test/fixtures/otp';
import { userFixture } from '~/test/fixtures/user';
import { renderRoute } from '~/utils/testing';
import { userSessionFixture } from '~/test/fixtures/user';
import { userEvent } from '@testing-library/user-event';
import { InitMagicCodeError, VerifyMagicCodeError } from '~/services/auth';
import { commonCopies } from '~/constants/common-copies';
import { fireEvent } from '@testing-library/dom';
import { act } from 'react';
import { withSearchParams } from '~/utils/url';
import { href } from 'react-router';

const redirectMock = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return {
    ...actual,
    redirect: (url: string, init?: number | ResponseInit) => {
      redirectMock(url);
      return actual.redirect(url, init);
    },
  };
});

const getPendingMagicCodeMock = vi.fn();
const verifyMagicCodeMock = vi.fn();
const initMagicCodeMock = vi.fn();
const createSessionCookieMock = vi.fn();
vi.mock('~/services/auth', async () => {
  const actual = await vi.importActual<typeof import('~/services/auth')>('~/services/auth');
  return {
    ...actual,
    getPendingMagicCode: () => getPendingMagicCodeMock(),
    initMagicCode: () => initMagicCodeMock(),
    verifyMagicCode: () => verifyMagicCodeMock(),
    createSessionCookie: () => createSessionCookieMock(),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

test('matches snapshot', async () => {
  getPendingMagicCodeMock.mockResolvedValueOnce(otpFixture);

  const { container } = await renderRoute('/otp/:otpId', {
    params: {
      otpId: otpFixture.id,
    },
    searchParams: {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/',
    },
  });

  await act(() => new Promise(resolve => setTimeout(resolve)));

  expect(container).toMatchSnapshot();
});

test('redirects to onboarding on successful verification', async () => {
  getPendingMagicCodeMock.mockResolvedValueOnce(otpFixture);
  verifyMagicCodeMock.mockResolvedValueOnce(
    [null, { otp: otpFixture, user: userFixture }],
  );
  createSessionCookieMock.mockResolvedValueOnce(userSessionFixture);

  const { findByLabelText, findByText } = await renderRoute('/otp/:otpId', {
    params: {
      otpId: otpFixture.id,
    },
    searchParams: {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/',
    },
  });

  const input = await findByLabelText('One-Time Password');
  const button = await findByText('Continue');

  await userEvent.type(input, '123456');

  await act(async () => {
    await fireEvent.submit(button);
  });

  await vi.waitFor(() => {
    expect(redirectMock).toHaveBeenCalledWith('/onboarding?returnUrl=%2F');
  });
});

test('welcomes back the owner of a restored account', async () => {
  getPendingMagicCodeMock.mockResolvedValueOnce(otpFixture);
  verifyMagicCodeMock.mockResolvedValueOnce(
    [null, { otp: otpFixture, user: userFixture, restored: true }],
  );
  createSessionCookieMock.mockResolvedValueOnce(userSessionFixture);

  const { findByLabelText, findByText } = await renderRoute('/otp/:otpId', {
    params: {
      otpId: otpFixture.id,
    },
    searchParams: {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/doc/1?a=b',
    },
  });

  await userEvent.type(await findByLabelText('One-Time Password'), '123456');

  await act(async () => {
    await fireEvent.submit(await findByText('Continue'));
  });

  await vi.waitFor(() => {
    expect(redirectMock).toHaveBeenCalledWith(withSearchParams(
      href('/onboarding'),
      {
        [SearchParamAuth.ReturnUrl]: withSearchParams('/doc/1', {
          a: 'b',
          toastSuccess: 'Welcome back, account restored',
        }),
      },
    ));
  });
});

test('redirects to signin with expired param', async () => {
  getPendingMagicCodeMock.mockResolvedValueOnce(null);

  await renderRoute('/otp/:otpId', {
    params: {
      otpId: otpFixture.id,
    },
    searchParams: {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/',
    },
  });

  expect(redirectMock).toHaveBeenCalledWith('/signin?isExpired=true');
});

test('shows form error on invalid code', async () => {
  getPendingMagicCodeMock.mockResolvedValue(otpFixture);
  verifyMagicCodeMock.mockResolvedValueOnce([
    VerifyMagicCodeError.Invalid,
  ]);

  const { findByLabelText, findByText } = await renderRoute('/otp/:otpId', {
    params: {
      otpId: otpFixture.id,
    },
    searchParams: {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/',
    },
  });

  const input = await findByLabelText('One-Time Password');
  const button = await findByText('Continue');

  await userEvent.type(input, '123456');

  await act(async () => {
    await fireEvent.submit(button);
  });

  expect(
    await findByText('Invalid code. Please check the code and try again.'),
  ).toBeInTheDocument();
});

test('redirects on expired code', async () => {
  getPendingMagicCodeMock.mockResolvedValue(otpFixture);
  verifyMagicCodeMock.mockResolvedValueOnce([
    VerifyMagicCodeError.Expired,
  ]);

  const { findByLabelText, findByText } = await renderRoute('/otp/:otpId', {
    params: {
      otpId: otpFixture.id,
    },
    searchParams: {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/',
    },
  });

  const input = await findByLabelText('One-Time Password');
  const button = await findByText('Continue');

  await userEvent.type(input, '123456');

  await act(async () => {
    await fireEvent.submit(button);
  });

  await vi.waitFor(() => {
    expect(redirectMock).toHaveBeenCalledWith('/signin?isExpired=true&returnUrl=%2F');
  });
});

test('resends code', async () => {
  getPendingMagicCodeMock.mockResolvedValue(otpFixture);
  initMagicCodeMock.mockResolvedValueOnce([null, { otp: otpFixture }]);

  const { findByText } = await renderRoute('/otp/:otpId', {
    params: {
      otpId: otpFixture.id,
    },
    searchParams: {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/',
    },
  });

  const button = await findByText('Resend code');

  await act(async () => {
    await fireEvent.submit(button);
  });

  await vi.waitFor(() => {
    expect(redirectMock).toHaveBeenCalledWith(
      withSearchParams(
        href('/otp/:otpId', { otpId: otpFixture.id }),
        {
          [SearchParamAuth.Email]: userFixture.email,
          [SearchParamAuth.ReturnUrl]: '/',
        },

      ),
    );
  });
});

test('sends back to sign in when the new code cannot be sent', async () => {
  getPendingMagicCodeMock.mockResolvedValue(otpFixture);
  initMagicCodeMock.mockResolvedValueOnce([InitMagicCodeError.EmailFailed]);

  const { findByText } = await renderRoute('/otp/:otpId', {
    params: {
      otpId: otpFixture.id,
    },
    searchParams: {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/',
    },
  });

  const button = await findByText('Resend code');

  await act(async () => {
    await fireEvent.submit(button);
  });

  await vi.waitFor(() => {
    expect(redirectMock).toHaveBeenCalledWith(
      withSearchParams(href('/signin'), {
        [SearchParamAuth.Email]: userFixture.email,
        [SearchParamAuth.ReturnUrl]: '/',
        [SearchParamToast.ToastDanger]: commonCopies.errors.codeNotSent,
      }),
    );
  });
});

test('links back to sign in to correct the address', async () => {
  getPendingMagicCodeMock.mockResolvedValueOnce(otpFixture);

  const { findByRole } = await renderRoute('/otp/:otpId', {
    params: {
      otpId: otpFixture.id,
    },
    searchParams: {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/doc/1',
    },
  });

  expect(await findByRole('link', { name: 'edit' })).toHaveAttribute(
    'href',
    withSearchParams(href('/signin'), {
      [SearchParamAuth.Email]: userFixture.email,
      [SearchParamAuth.ReturnUrl]: '/doc/1',
    }),
  );
});
