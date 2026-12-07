import type { FC } from 'react';
import { FREE_PLAN, PRO_PLAN } from '~/constants/plans';
import { FREE_DOCUMENT_LIMIT } from '~/constants/subscription';
import { Button } from '~/ui/button/button';
import { PlanComparison } from '~/ui/plan-comparison/plan-comparison';
import { SIDEBAR_DRAWER_MAX_HEIGHT } from '~/ui/sidebar/sidebar';
import { UpgradeDialog } from '~/ui/upgrade-dialog/upgrade-dialog';

export interface DocumentLimitDialogProps {
  /** The route that starts the checkout; left out in the native apps,
   * which only say that the limit is reached. */
  checkoutUrl?: string;
  /**
   * What keeps the account from a new doc: its own limit, or a shared
   * folder none of whose members is on Pro.
   */
  reason?: keyof typeof COPIES;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const COPIES = {
  limit: {
    headline: 'Need more docs?',
    description: `You’ve used all ${FREE_DOCUMENT_LIMIT} of your free docs, `
      + 'but getting more is easy.',
    nativeHeadline: 'Doc limit reached.',
    nativeDescription: `You’ve used all ${FREE_DOCUMENT_LIMIT} of your free `
      + 'docs. Delete one to make room for a new one.',
  },
  sharedFolder: {
    headline: 'This folder needs Pro.',
    description: 'A shared folder takes new docs as long as one of its '
      + 'members is on Pro. Right now nobody is.',
    nativeHeadline: 'No new docs in this folder.',
    nativeDescription: 'A shared folder takes new docs as long as one of '
      + 'its members is on Pro. You can still read, edit and delete the '
      + 'docs in it.',
  },
};

/*
 * What "Create Doc" opens once a free account owns as many docs as the
 * plan allows, or in a shared folder nobody on Pro is in. The upgrade is
 * a plain link to the checkout route, like the one in the subscription
 * settings; the native apps sell nothing and only say what is the
 * matter (`docs/native-apps.md`). Render it inside the sidebar's drawer
 * tree, so it stacks on top of the sidebar on mobile, as tall as the
 * sidebar like the delete sheet.
 */
export const DocumentLimitDialog: FC<DocumentLimitDialogProps> = ({
  checkoutUrl,
  reason = 'limit',
  open,
  onOpenChange,
}) => {
  const copies = COPIES[reason];

  if (!checkoutUrl) {
    return (
      <UpgradeDialog
        open={open}
        onOpenChange={onOpenChange}
        minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        title="Create Doc"
        headline={copies.nativeHeadline}
        description={copies.nativeDescription}
      />
    );
  }

  return (
    <UpgradeDialog
      open={open}
      onOpenChange={onOpenChange}
      minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      headline={copies.headline}
      description={copies.description}
      pricingArea={(
        <PlanComparison
          currentPlan={{
            ...FREE_PLAN,
            actionArea: (
              <Button disabled className="w-full">Current plan</Button>
            ),
          }}
          upgradePlan={{
            ...PRO_PLAN,
            actionArea: (
              <Button
                as="a"
                href={checkoutUrl}
                className="w-full"
                colorDark="grey-900"
              >
                Upgrade to Pro
              </Button>
            ),
            finePrint: 'Secure checkout by Creem.',
          }}
        />
      )}
    />
  );
};
