import { href, redirect, type MiddlewareFunction } from 'react-router';
import {
  CurrentSubscription,
  CurrentSubscriptionFooter,
} from '~/components/current-subscription/current-subscription';
import { SettingsDialogContentInner } from '~/components/settings-dialog/settings-dialog';
import { SubscriptionUpgrade } from '~/components/subscription-upgrade/subscription-upgrade';
import {
  SearchParamNavigation,
  SearchParamToast,
} from '~/constants/search-params';
import { userSessionContext } from '~/contexts/user-session';
import { authMiddleware } from '~/middleware/auth';
import { getDocumentList } from '~/services/document';
import {
  completeProCheckout,
  getSubscriptionOverview,
} from '~/services/subscription';
import { formatDate } from '~/utils/date';
import { isNativeAppRequest } from '~/utils/native-app';
import { withSearchParams } from '~/utils/url';
import type { Route } from './+types/settings-subscription';

export const middleware: MiddlewareFunction[] = [
  authMiddleware,
];

/**
 * The checkout sends the user back here, to the settings over the
 * document they upgraded from, with Creem's signed parameters
 * appended. They are confirmed and dropped through a redirect, so the
 * page they land on is the plain subscription view plus a toast. The
 * tab's folder is ours, added after Creem signed the rest, so it stays
 * out of the check and on the page.
 */
export async function loader({ request, params, context }: Route.LoaderArgs) {
  const user = context.get(userSessionContext);
  const { searchParams } = new URL(request.url);
  const subscriptionUrl
    = href('/doc/:id/settings/subscription', { id: params.id });

  if (searchParams.has('checkout_id')) {
    const folder = searchParams.get(SearchParamNavigation.Folder);
    const signedParams = new URLSearchParams(searchParams);
    signedParams.delete(SearchParamNavigation.Folder);
    const [error] = await completeProCheckout(signedParams);

    return redirect(withSearchParams(subscriptionUrl, {
      ...(error === null
        ? {
            [SearchParamToast.ToastSuccess]:
              'Welcome to Pro! Your subscription is active.',
          }
        : {
            [SearchParamToast.ToastDanger]:
              'We could not confirm the payment. If you were charged, Pro '
              + 'activates on its own within a few minutes.',
          }),
      ...(folder ? { [SearchParamNavigation.Folder]: folder } : {}),
    }));
  }

  const overview = await getSubscriptionOverview(user);
  const documents = overview.kind === 'none'
    ? await getDocumentList(user.id)
    : [];

  return {
    overview: overview.kind === 'subscribed'
      ? {
          kind: overview.kind,
          status: overview.status,
          periodEnd: overview.currentPeriodEnd
            ? formatDate(overview.currentPeriodEnd, request)
            : null,
        }
      : overview,
    hasBillingAccount: !!user.creemCustomerId,
    documentCount: documents.length,
    isNativeApp: isNativeAppRequest(request),
  };
}

/*
 * The subscription section: the upgrade offer, or the subscription
 * behind the pro features once there is one. Each view's action sits
 * in the dialog's footer; complimentary pro has no Creem customer to
 * manage, and so no footer, and neither have the native apps, which
 * sell nothing and point to no billing (`docs/native-apps.md`).
 */
export default function SettingsSubscriptionRoute({
  params: { id: documentId },
  loaderData: { overview, hasBillingAccount, documentCount, isNativeApp },
}: Route.ComponentProps) {
  if (overview.kind === 'none') {
    return (
      <SubscriptionUpgrade
        documentCount={documentCount}
        documentId={documentId}
        isNativeApp={isNativeApp}
      />
    );
  }

  return (
    <SettingsDialogContentInner
      section="subscription"
      footerArea={hasBillingAccount && !isNativeApp
        && <CurrentSubscriptionFooter />}
    >
      <CurrentSubscription
        status={overview.kind === 'subscribed'
          ? overview.status
          : 'complimentary'}
        periodEnd={overview.kind === 'subscribed'
          ? overview.periodEnd
          : null}
        isNativeApp={isNativeApp}
      />
    </SettingsDialogContentInner>
  );
}
