import { useState } from 'react';
import { href, Link, useFetcher } from 'react-router';
import { useAuthenticityToken } from 'remix-utils/csrf/react';
import {
  DEFAULT_DOCUMENT_LINK_ACCESS,
  type DocumentLinkAccess,
} from '~/constants/document';
import { useCanShare } from '~/hooks/use-can-share';
import { useIsMobile } from '~/hooks/use-is-mobile';
import { Button } from '~/ui/button/button';
import { CopyLinkButton } from '~/ui/copy-link-button/copy-link-button';
import {
  ResponsivePanel,
  ResponsivePanelTrigger,
} from '~/ui/responsive-panel/responsive-panel';
import {
  ResponsivePanelContent,
} from '~/ui/responsive-panel/responsive-panel-content';
import { Separator } from '~/ui/separator/separator';
import { ShareLinkButton } from '~/ui/share-link-button/share-link-button';
import { SIDEBAR_DRAWER_MAX_HEIGHT } from '~/ui/sidebar/sidebar';
import { UpgradeTeaser } from '~/ui/upgrade-teaser/upgrade-teaser';
import { InviteForm } from './invite-form';
import type { InvitedPerson, PersonWithAccess } from './people-with-access';
import { PeopleWithAccess } from './people-with-access';
import { ShareLinkAccess } from './share-link-access';

// The link button plus the padding the drawer's footer area puts around it.
const DRAWER_FOOTER_HEIGHT = 64;

export interface SharePanelProps {
  documentId: string;
  /** True when the document is published to anyone with the link. */
  linkShared: boolean;
  linkAccess: DocumentLinkAccess;
  shareUrl: string;
  /**
   * Whom the document belongs to, heading the people with access. Empty
   * for whoever came in through the link: they get no names.
   */
  owners: PersonWithAccess[];
  invited?: InvitedPerson[];
  /**
   * For everybody the document does not belong to: they see how it is
   * shared and can hand the link on, but change nothing.
   */
  readOnly?: boolean;
  /** Offer the paid plan instead of the features behind it. */
  showUpgrade?: boolean;
  /** The native apps sell nothing: the features stay hidden on the free
   * plan, without the offer. */
  isNativeApp?: boolean;
  defaultOpen?: boolean;
}

export const SharePanel: React.FC<SharePanelProps> = ({
  documentId,
  linkShared,
  linkAccess,
  shareUrl,
  owners,
  invited = [],
  readOnly,
  showUpgrade,
  isNativeApp,
  defaultOpen,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen ?? false);
  const fetcher = useFetcher();
  const accessFetcher = useFetcher();
  const csrfToken = useAuthenticityToken();
  const isMobile = useIsMobile();
  const canShare = useCanShare();

  const sharing = fetcher.formData?.get('linkShared');
  const isShared = sharing ? sharing === 'true' : linkShared;

  // Sharing puts the access back to viewing server side, so a link being
  // turned on shows that right away instead of what it allowed last time.
  let currentLinkAccess = linkAccess;
  if (accessFetcher.formData) {
    currentLinkAccess = accessFetcher.formData
      .get('linkAccess') as DocumentLinkAccess;
  }
  else if (sharing === 'true') {
    currentLinkAccess = DEFAULT_DOCUMENT_LINK_ACCESS;
  }

  const handleToggle = (checked: boolean) => {
    fetcher.submit(
      { linkShared: String(checked), csrf: csrfToken },
      { method: 'post', action: href('/doc/:id/share', { id: documentId }) },
    );
  };

  const handleLinkAccessChange = (next: DocumentLinkAccess) => {
    accessFetcher.submit(
      { linkAccess: next, csrf: csrfToken },
      {
        method: 'post',
        action: href('/doc/:id/link-access', { id: documentId }),
      },
    );
  };

  const showsPeople = owners.length > 0;
  const canInvite = !readOnly && !showUpgrade;
  const showsUpgradeTeaser = !readOnly && showUpgrade && !isNativeApp;

  // The link is always worth handing on: invited people open it whatever
  // the switch says, and the owner can flip the switch afterwards.
  const linkButton = isMobile && canShare
    ? (
        <ShareLinkButton
          className="w-full"
          colorLight="grey-900"
          link={shareUrl}
          label="Share link"
        />
      )
    : (
        <CopyLinkButton
          className="w-full"
          colorLight="grey-900"
          link={shareUrl}
          label="Copy link"
          copiedLabel="Link copied!"
        />
      );

  return (
    <ResponsivePanel open={isOpen} onOpenChange={setIsOpen}>
      <ResponsivePanelTrigger>
        <Button
          type="button"
          icon="share"
          colorLight="glass"
          hideLabelOnMobile
        >
          Share
        </Button>
      </ResponsivePanelTrigger>
      <ResponsivePanelContent
        title="Share document"
        className="w-95 max-w-[calc(100vw-1.5rem)]"
        maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        reservedFooterHeight={DRAWER_FOOTER_HEIGHT}
        footerArea={linkButton}
      >
        <ShareLinkAccess
          isShared={isShared}
          onSharedChange={handleToggle}
          linkAccess={currentLinkAccess}
          onLinkAccessChange={handleLinkAccessChange}
          // Whoever sees a private document that is not theirs was
          // invited to it.
          hasInvitedPeople={readOnly || invited.length > 0}
          readOnly={readOnly}
          // Without the people below, the link section ends the panel
          // and keeps the distance to the link button their rows keep.
          className={showsPeople ? undefined : 'pb-1'}
        />
        {showsPeople && (
          <>
            <Separator />
            {canInvite && <InviteForm />}
            <PeopleWithAccess
              documentId={documentId}
              owners={owners}
              invited={invited}
              readOnly={readOnly}
            />
          </>
        )}
        {showsUpgradeTeaser && (
          <UpgradeTeaser
            as={Link}
            to={href('/doc/:id/settings/subscription', { id: documentId })}
            // The settings dialog opens over the document, which keeps
            // its scroll position, and the panel it is opened from
            // closes rather than staying behind the dialog.
            preventScrollReset
            onClick={() => setIsOpen(false)}
            plan="Pro"
            title="Invite people by email"
            action="Upgrade"
          />
        )}
      </ResponsivePanelContent>
    </ResponsivePanel>
  );
};
