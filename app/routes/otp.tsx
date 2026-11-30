import { ControlledForm } from '~/components/controlled-form/controlled-form';
import { PageTitle } from '~/components/page-title/page-title';
import { useAppForm } from '~/hooks/use-app-form';
import { codeFormSchema, codeFormSchemaResend, codeFormSchemaVerify } from '~/utils/code-form';
import { Typography } from '~/ui/typography/typography';
import { commonCopies } from '~/constants/common-copies';
import type { Route } from './+types/otp';
import { returnFormError, validateForm } from '~/utils/form';
import { createSessionCookie, initMagicCode, InitMagicCodeError, verifyMagicCode, VerifyMagicCodeError } from '~/services/auth';
import { href, redirect, Link as ReactRouterLink } from 'react-router';
import { accountCopies } from '~/constants/account';
import { SearchParamAuth, SearchParamToast } from '~/constants/search-params';
import { addSearchParams, getNormalizedReturnUrl, getOptionalSearchParam, getRequiredSearchParam, withSearchParams } from '~/utils/url';
import { Link } from '~/ui/link/link';
import { getValidOtp } from '~/repos/otp';
import { assertNever } from '~/utils/assert-never';

export async function loader({ request, params: { otpId } }: Route.ActionArgs) {
  const email = getRequiredSearchParam(request, SearchParamAuth.Email);
  const otp = await getValidOtp(otpId);
  const returnUrl = getNormalizedReturnUrl(
    getOptionalSearchParam(request, SearchParamAuth.ReturnUrl),
  );

  if (!otp) {
    return redirect(
      withSearchParams(
        href('/signin'),
        {
          [SearchParamAuth.IsExpired]: 'true',
        },
      ),
    );
  }

  return {
    email,
    returnUrl,
  };
}

export async function action({ request, params: { otpId } }: Route.ActionArgs) {
  const form = await validateForm(request, codeFormSchema);
  const email = getRequiredSearchParam(request, SearchParamAuth.Email);
  const returnUrl = getNormalizedReturnUrl(
    getOptionalSearchParam(request, SearchParamAuth.ReturnUrl),
  );

  if (!form.ok) {
    return form.formState;
  }

  switch (form.data.action) {
    case 'verify': {
      const [error, result] = await verifyMagicCode(
        otpId,
        email,
        form.data.otp,
      );

      if (error !== null) {
        switch (error) {
          case VerifyMagicCodeError.Invalid: {
            return returnFormError(form.data, {
              otp: {
                message: commonCopies.errors.invalidCode,
              },
            });
          }

          case VerifyMagicCodeError.Expired: {
            return redirect(
              withSearchParams(
                href('/signin'),
                {
                  [SearchParamAuth.IsExpired]: 'true',
                  [SearchParamAuth.ReturnUrl]: returnUrl,
                },
              ),
            );
          }

          default: {
            assertNever(error);
          }
        }
      }

      // The welcome back toast rides along to wherever the user lands.
      const landingUrl = result.restored
        ? addSearchParams(returnUrl, {
            [SearchParamToast.ToastSuccess]: accountCopies.restored,
          })
        : returnUrl;

      const userAgent = request.headers.get('user-agent') ?? undefined;
      const sessionCookie = await createSessionCookie({
        request,
        userId: result.user.id,
        userAgent,
      });

      return redirect(
        withSearchParams(
          href('/onboarding'),
          {
            [SearchParamAuth.ReturnUrl]: landingUrl,
          },
        ),
        {
          headers: {
            'Set-Cookie': sessionCookie,
          },
        },
      );
    }

    case 'resend': {
      const [error, result] = await initMagicCode(email);

      // Asking for a new code expired this one, so a code that could not
      // be sent leaves nothing to enter here.
      if (error === InitMagicCodeError.EmailFailed) {
        return redirect(
          withSearchParams(
            href('/signin'),
            {
              [SearchParamAuth.Email]: email,
              [SearchParamAuth.ReturnUrl]: returnUrl,
              [SearchParamToast.ToastDanger]: commonCopies.errors.codeNotSent,
            },
          ),
        );
      }

      if (error !== null) {
        return;
      }

      return redirect(
        withSearchParams(
          href('/otp/:otpId', { otpId: result.otp.id }),
          {
            [SearchParamAuth.Email]: email,
            [SearchParamAuth.ReturnUrl]: returnUrl,
          },
        ),
      );
    }
  }
}

export default function Otp({ loaderData }: Route.ComponentProps) {
  const formVerify = useAppForm({
    defaultValues: {
      otp: '',
      action: 'verify',
    },
    validators: {
      onSubmit: codeFormSchemaVerify,
    },
  });

  const formResend = useAppForm({
    defaultValues: {
      action: 'resend',
    },
    validators: {
      onSubmit: codeFormSchemaResend,
    },
  });

  return (
    <>
      <ControlledForm form={formVerify}>
        <PageTitle>Verify Magic Code</PageTitle>
        <formVerify.AppField name="action">
          {field => <field.HiddenInput />}
        </formVerify.AppField>
        <Typography variant="heading2" textColorLight="black" textColorDark="white" className="mb-3 text-center">
          One-Time
          <br />
          Verification Code
        </Typography>
        <Typography
          variant="bodySmall"
          textColorLight="grey-900"
          textColorDark="white"
          className="text-center"
        >
          We sent a code to:
        </Typography>
        <Typography
          variant="bodySmall"
          textColorLight="grey-900"
          textColorDark="white"
          className="mb-6 text-center"
          fontWeight="semibold"
        >
          {loaderData.email}
          {' '}
          (
          <Link
            as={ReactRouterLink}
            variant="bodySmall"
            to={
              withSearchParams(
                href('/signin'),
                {
                  [SearchParamAuth.Email]: loaderData.email,
                  [SearchParamAuth.ReturnUrl]: loaderData.returnUrl,
                },
              )
            }
          >
            edit
          </Link>
          )
        </Typography>
        <formVerify.AppField name="otp">
          {field => (
            <field.OneTimePasswordField
              label="One-Time Password"
              hint="Check your inbox for the code. Booja!"
              className="mb-6"
            />
          )}
        </formVerify.AppField>

        <formVerify.SubmitButton
          colorLight="grey-900"
          colorDark="yellow-500"
          className="mb-4 w-full"
        >
          {commonCopies.actions.continue}
        </formVerify.SubmitButton>
      </ControlledForm>
      <ControlledForm form={formResend}>
        <formResend.AppField name="action">
          {field => <field.HiddenInput />}
        </formResend.AppField>
        <formResend.SubmitButton
          colorLight="transparent"
          colorDark="transparent"
          className="mb-10 w-full"
        >
          Resend code
        </formResend.SubmitButton>
      </ControlledForm>
    </>
  );
}
