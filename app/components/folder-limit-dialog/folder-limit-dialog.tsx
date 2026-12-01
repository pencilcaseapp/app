import type { FC } from 'react';
import { FREE_PLAN, PRO_PLAN } from '~/constants/plans';
import { FREE_FOLDER_LIMIT } from '~/constants/subscription';
import { Button } from '~/ui/button/button';
import { PlanComparison } from '~/ui/plan-comparison/plan-comparison';
import { SIDEBAR_DRAWER_MAX_HEIGHT } from '~/ui/sidebar/sidebar';
import { UpgradeDialog } from '~/ui/upgrade-dialog/upgrade-dialog';

export interface FolderLimitDialogProps {
  /** The route that starts the checkout; left out in the native apps,
   * which only say that the limit is reached. */
  checkoutUrl?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const UNLIMITED_FEATURE = 'Unlimited docs and folders';

/*
 * What "New folder" opens once a free account has as many folders as
 * the plan allows, the folder counterpart of `DocumentLimitDialog`.
 * Render it inside the drawer it belongs on, the folder switch's or the
 * row menu's, so it stacks on top of it on mobile.
 */
export const FolderLimitDialog: FC<FolderLimitDialogProps> = ({
  checkoutUrl,
  open,
  onOpenChange,
}) => {
  if (!checkoutUrl) {
    return (
      <UpgradeDialog
        open={open}
        onOpenChange={onOpenChange}
        minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        title="New folder"
        headline="Folder limit reached."
        description={`You’ve used all ${FREE_FOLDER_LIMIT} of your free `
          + 'folders. Delete one to make room for a new one.'}
      />
    );
  }

  const [docsFeature, ...otherFreeFeatures] = FREE_PLAN.features;
  const [, ...otherProFeatures] = PRO_PLAN.features;

  return (
    <UpgradeDialog
      open={open}
      onOpenChange={onOpenChange}
      minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      headline="Need more folders?"
      description={`You’ve used all ${FREE_FOLDER_LIMIT} of your free `
        + 'folders, but getting more is easy.'}
      pricingArea={(
        <PlanComparison
          currentPlan={{
            ...FREE_PLAN,
            features: [
              docsFeature,
              `${FREE_FOLDER_LIMIT} folders`,
              ...otherFreeFeatures,
            ],
            missingFeatures: [
              UNLIMITED_FEATURE,
              'Access control for collaboration',
            ],
            actionArea: (
              <Button disabled className="w-full">Current plan</Button>
            ),
          }}
          upgradePlan={{
            ...PRO_PLAN,
            features: [UNLIMITED_FEATURE, ...otherProFeatures],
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
