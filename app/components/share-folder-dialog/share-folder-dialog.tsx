import { useEffect, useState, type FC } from 'react';
import { href, Link, useFetcher } from 'react-router';
import { DeleteFolderDialog } from '~/components/delete-folder-dialog/delete-folder-dialog';
import {
  LINK_BUTTON_FOOTER_HEIGHT,
  LinkButton,
} from '~/components/share-panel/link-button';
import type { loader as folderPeopleLoader } from '~/routes/folder-people';
import type { FolderPerson, NavigationFolder } from '~/services/document';
import { Button } from '~/ui/button/button';
import {
  ResponsiveDialog,
  ResponsiveDialogClose,
  ResponsiveDialogTitle,
  useIsDrawer,
} from '~/ui/responsive-dialog/responsive-dialog';
import { ResponsiveDialogContent } from '~/ui/responsive-dialog/responsive-dialog-content';
import { ResponsiveDialogContentInner } from '~/ui/responsive-dialog/responsive-dialog-content-inner';
import { ResponsiveDialogTopbar } from '~/ui/responsive-dialog/responsive-dialog-topbar';
import { SIDEBAR_DRAWER_MAX_HEIGHT } from '~/ui/sidebar/sidebar';
import { Typography } from '~/ui/typography/typography';
import { UpgradeTeaser } from '~/ui/upgrade-teaser/upgrade-teaser';
import { FolderInviteForm } from './folder-invite-form';
import { FolderPeople } from './folder-people';

const SHARE_FOLDER_HINT = 'Everyone you invite can edit, share and delete '
  + 'every document in it, including ones added later.';

// The offer above the link in the sheet's footer and the gap below it.
const TEASER_FOOTER_HEIGHT = 44 + 12;

export interface ShareFolderDialogProps {
  folder: NavigationFolder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Inviting is part of the paid plan, which the user is not on. */
  showUpgrade?: boolean;
  /**
   * Where the paid plan is offered. Left out in the native apps, which
   * sell nothing and only hide the invite form on the free plan.
   */
  upgradeUrl?: string;
  /** The offer was followed, right before the dialog closes. */
  onUpgrade?: () => void;
  /**
   * The menu it opens from is open, so the people load ahead of the
   * dialog.
   */
  preload?: boolean;
  /**
   * Leaving from one's own row asks on a dialog stacked on this one.
   * These are `DeleteFolderDialog`'s: it opens, the user has left (the
   * dialogs close once what it returns has settled), it has closed.
   */
  onLeaveOpen?: () => void;
  onLeft?: () => unknown;
  onLeaveClosed?: () => void;
}

/*
 * Who is in a folder, with the form that invites more people by e-mail
 * and the folder's link. Every member invites on the paid plan and
 * takes people out on any plan. It opens once the people are loaded,
 * or it would open without them and jump when they arrive.
 *
 * Render it inside the drawer it belongs on, the folder menu's: on mobile
 * it then opens as a drawer stacked on top of it, as tall as the sidebar
 * so the sheets behind do not resize, everywhere else as the centered
 * dialog.
 */
export const ShareFolderDialog: FC<ShareFolderDialogProps> = ({
  folder,
  open,
  onOpenChange,
  showUpgrade,
  upgradeUrl,
  onUpgrade,
  preload,
  onLeaveOpen,
  onLeft,
  onLeaveClosed,
}) => {
  const [closings, setClosings] = useState(0);
  // Keyed by the folder, so another folder never opens with these
  // people. An invite or a removal reloads them as well.
  const peopleFetcher = useFetcher<typeof folderPeopleLoader>({
    key: `folder-people:${folder.id}`,
  });
  const { load } = peopleFetcher;
  const folderPeople = peopleFetcher.data;
  const isNeeded = open || Boolean(preload);

  useEffect(() => {
    if (isNeeded) {
      void load(href('/folders/:id/people', { id: folder.id }));
    }
  }, [isNeeded, load, folder.id]);

  return (
    <ResponsiveDialog
      open={open && Boolean(folderPeople)}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) {
          setClosings(count => count + 1);
          // The leave confirmation goes with this dialog, before it
          // gets to report that it closed.
          onLeaveClosed?.();
        }
      }}
    >
      <ResponsiveDialogContent
        minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      >
        {folderPeople && (
          <ShareFolderContent
            // Starts afresh each time it opens.
            key={closings}
            folder={folder}
            people={folderPeople.people}
            shareUrl={folderPeople.shareUrl}
            showUpgrade={showUpgrade}
            upgradeUrl={upgradeUrl}
            onUpgrade={() => {
              onUpgrade?.();
              onOpenChange(false);
            }}
            onLeaveOpen={onLeaveOpen}
            onLeft={onLeft}
            onLeaveClosed={onLeaveClosed}
          />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

const ShareFolderContent: FC<
  Pick<
    ShareFolderDialogProps,
    | 'folder'
    | 'showUpgrade'
    | 'upgradeUrl'
    | 'onLeaveOpen'
    | 'onLeft'
    | 'onLeaveClosed'
  >
  & { people: FolderPerson[]; shareUrl: string; onUpgrade: () => void }
> = ({
  folder,
  people,
  shareUrl,
  showUpgrade,
  upgradeUrl,
  onUpgrade,
  onLeaveOpen,
  onLeft,
  onLeaveClosed,
}) => {
  const isDrawer = useIsDrawer();
  const [isLeaveOpen, setIsLeaveOpen] = useState(false);
  const upgradeTeaser = showUpgrade && upgradeUrl && (
    <UpgradeTeaser
      as={Link}
      to={upgradeUrl}
      // The settings dialog opens over the document, which keeps its
      // scroll position, and this dialog closes rather than staying
      // behind it.
      preventScrollReset
      onClick={onUpgrade}
      plan="Pro"
      title="Share folders by email"
      action="Upgrade"
    />
  );
  // The sheet keeps the offer in sight above the link, however long the
  // list of people grows.
  const hasTeaserInFooter = isDrawer && Boolean(upgradeTeaser);
  let footerArea = <LinkButton link={shareUrl} />;
  if (hasTeaserInFooter) {
    footerArea = (
      <div className="flex flex-col gap-3">
        {upgradeTeaser}
        {footerArea}
      </div>
    );
  }

  return (
    <ResponsiveDialogContentInner
      topArea={isDrawer && (
        <ResponsiveDialogTopbar title="Share folder" className="h-12 pb-0!" />
      )}
      footerArea={footerArea}
      // The link follows the people as closely as in the share panel.
      compactFooter
      // The same in the sheet: the footer holds 10px above its button,
      // so the content stops 2px short of it.
      drawerContentClassName="px-5 pt-2 pb-0.5"
      reservedFooterHeight={hasTeaserInFooter
        ? LINK_BUTTON_FOOTER_HEIGHT + TEASER_FOOTER_HEIGHT
        : LINK_BUTTON_FOOTER_HEIGHT}
    >
      {/*
        The footer holds the link instead of a Cancel, so it gets a close
        button. A sheet has the top bar of the other sheets, the dialog
        its headline.
      */}
      {!isDrawer && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <ResponsiveDialogTitle
            render={<Typography variant="heading3" as="h2" />}
          >
            Share folder
          </ResponsiveDialogTitle>
          <ResponsiveDialogClose
            render={(
              <Button
                type="button"
                icon="close"
                iconTitle="Close"
                colorLight="transparent"
                className="-mr-1 h-8! w-8! shrink-0"
              />
            )}
          />
        </div>
      )}
      <div className="flex flex-col gap-5">
        <div>
          <Typography
            variant="bodySmall"
            fontWeight="medium"
            className="truncate"
            title={folder.name}
          >
            {folder.name}
          </Typography>
          <Typography
            variant="bodySmall"
            textColorLight="grey-600"
            textColorDark="grey-400"
          >
            {SHARE_FOLDER_HINT}
          </Typography>
        </div>
        {!showUpgrade && <FolderInviteForm folderId={folder.id} />}
        <FolderPeople
          folder={folder}
          people={people}
          onLeave={() => {
            onLeaveOpen?.();
            setIsLeaveOpen(true);
          }}
        />
        {/* Below the people, where the share panel has its offer. */}
        {!isDrawer && upgradeTeaser}
      </div>
      <DeleteFolderDialog
        // The row only offers leaving while others are in the folder,
        // whatever the sidebar knew when it loaded.
        folder={{ ...folder, isShared: true }}
        open={isLeaveOpen}
        onOpenChange={setIsLeaveOpen}
        onDeleted={onLeft}
        onClosed={onLeaveClosed}
        // As the menu item of the row it opens from.
        title="Remove access"
        confirmLabel="Remove access"
      />
    </ResponsiveDialogContentInner>
  );
};
