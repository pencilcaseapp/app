import classNames from 'classnames';
import { useState, type FC } from 'react';
import { DeleteFolderDialog } from '~/components/delete-folder-dialog/delete-folder-dialog';
import { RenameFolderDialog } from '~/components/rename-folder-dialog/rename-folder-dialog';
import { ShareFolderDialog } from '~/components/share-folder-dialog/share-folder-dialog';
import { useIsMobile } from '~/hooks/use-is-mobile';
import type { NavigationFolder } from '~/services/document';
import { Badge } from '~/ui/badge/badge';
import { DropdownMenu } from '~/ui/dropdown-menu/dropdown-menu';
import { DropdownMenuContent } from '~/ui/dropdown-menu/dropdown-menu-content';
import { DropdownMenuItem } from '~/ui/dropdown-menu/dropdown-menu-item';
import { DropdownMenuPortal } from '~/ui/dropdown-menu/dropdown-menu-portal';
import { DropdownMenuSeparator } from '~/ui/dropdown-menu/dropdown-menu-separator';
import { DropdownMenuTrigger } from '~/ui/dropdown-menu/dropdown-menu-trigger';
import { Icon } from '~/ui/icon/icon';

export type FolderMenuProps = {
  folder: NavigationFolder;
  /** Inviting to a folder is part of the paid plan, which is offered. */
  showUpgrade?: boolean;
  /** Where the paid plan is offered, left out in the native apps. */
  upgradeUrl?: string;
  /** The delete sheet opens, and the menu has to stay until it is gone. */
  onDeleteOpen?: () => void;
  /**
   * The folder is gone. The sheets close once what it returns has
   * settled.
   */
  onDeleted?: () => unknown;
  /** The delete sheet is gone, after a delete or a cancel. */
  onDeleteClosed?: () => void;
};

/*
 * The menu of the open folder, on the folder switch. A folder others are
 * in too is left instead of deleted, which the menu calls deleting all
 * the same and the dialog explains. On mobile the rename, share and
 * delete sheets stack on the menu's own sheet, which takes rendering
 * them inside the menu, and Cancel goes back to the menu. A rename or a
 * delete closes both.
 */
export const FolderMenu: FC<FolderMenuProps> = ({
  folder,
  showUpgrade,
  upgradeUrl,
  onDeleteOpen,
  onDeleted,
  onDeleteClosed,
}) => {
  const isMobile = useIsMobile();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  // The sheet keeps the folder as it was when Delete was chosen, so its
  // copy stays put while the folder goes and the sidebar switches.
  const [folderToDelete, setFolderToDelete] = useState(folder);

  return (
    <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
      {/* On mobile the same button as the row menus below it. */}
      <DropdownMenuTrigger
        iconTitle={isMobile ? `Options for ${folder.name}` : undefined}
      >
        {isMobile
          ? undefined
          : (
              <button
                type="button"
                aria-label={`Options for ${folder.name}`}
                className={classNames(
                  'relative flex size-8 cursor-pointer items-center justify-center',
                  'rounded-[10px] text-pca-grey-500 outline-hidden',
                  'before:absolute before:-inset-1',
                  'transition-[background-color,color,scale] duration-150',
                  'ease-out motion-reduce:transition-none',
                  'press:scale-[0.96]',
                  'hover:bg-pca-grey-200 hover:text-pca-grey-900',
                  'focus-visible:bg-pca-grey-200 focus-visible:text-pca-grey-900',
                  'data-[state=open]:bg-pca-grey-200',
                  'data-[state=open]:text-pca-grey-900',
                  'data-popup-open:bg-pca-grey-200 data-popup-open:text-pca-grey-900',
                  'dark:hover:bg-pca-grey-700 dark:hover:text-pca-white',
                  'dark:focus-visible:bg-pca-grey-700',
                  'dark:focus-visible:text-pca-white',
                  'dark:data-[state=open]:bg-pca-grey-700',
                  'dark:data-[state=open]:text-pca-white',
                  'dark:data-popup-open:bg-pca-grey-700',
                  'dark:data-popup-open:text-pca-white',
                )}
              >
                <Icon icon="horizontalDots" className="size-5" />
              </button>
            )}
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          align="start"
          variant="solid"
          sheetTitle={folder.name}
        >
          <DropdownMenuItem
            as="button"
            icon="pencil"
            onSelect={(event) => {
              if (isMobile) {
                event.preventDefault();
              }
              setIsRenameOpen(true);
            }}
          >
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            as="button"
            icon="share"
            trailing={showUpgrade && upgradeUrl && (
              <Badge variant="pro" size="small">Pro</Badge>
            )}
            onSelect={(event) => {
              if (isMobile) {
                event.preventDefault();
              }
              setIsShareOpen(true);
            }}
          >
            Share
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            as="button"
            color="danger"
            icon="trash"
            onSelect={(event) => {
              if (isMobile) {
                event.preventDefault();
              }
              onDeleteOpen?.();
              setFolderToDelete(folder);
              setIsDeleteOpen(true);
            }}
          >
            Delete folder
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
      <RenameFolderDialog
        folder={folder}
        open={isRenameOpen}
        onOpenChange={setIsRenameOpen}
        onRenamed={() => setIsMenuOpen(false)}
      />
      <ShareFolderDialog
        folder={folder}
        open={isShareOpen}
        onOpenChange={setIsShareOpen}
        showUpgrade={showUpgrade}
        upgradeUrl={upgradeUrl}
        onUpgrade={() => setIsMenuOpen(false)}
        preload={isMenuOpen}
        onLeaveOpen={onDeleteOpen}
        onLeft={async () => {
          await onDeleted?.();
          setIsShareOpen(false);
          setIsMenuOpen(false);
        }}
        onLeaveClosed={onDeleteClosed}
      />
      <DeleteFolderDialog
        folder={folderToDelete}
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        onDeleted={async () => {
          await onDeleted?.();
          setIsMenuOpen(false);
        }}
        onClosed={onDeleteClosed}
      />
    </DropdownMenu>
  );
};
