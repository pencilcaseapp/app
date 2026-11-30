import classNames from 'classnames';
import { useState, type FC } from 'react';
import { RenameFolderDialog } from '~/components/rename-folder-dialog/rename-folder-dialog';
import { useIsMobile } from '~/hooks/use-is-mobile';
import type { NavigationFolder } from '~/services/document';
import { DropdownMenu } from '~/ui/dropdown-menu/dropdown-menu';
import { DropdownMenuContent } from '~/ui/dropdown-menu/dropdown-menu-content';
import { DropdownMenuItem } from '~/ui/dropdown-menu/dropdown-menu-item';
import { DropdownMenuPortal } from '~/ui/dropdown-menu/dropdown-menu-portal';
import { DropdownMenuTrigger } from '~/ui/dropdown-menu/dropdown-menu-trigger';
import { Icon } from '~/ui/icon/icon';

export type FolderMenuProps = {
  folder: NavigationFolder;
};

/*
 * The menu of the open folder, on the folder switch. On mobile the rename
 * sheet stacks on the menu's own sheet, which takes rendering it inside
 * the menu, and Cancel goes back to the menu. A rename closes both.
 */
export const FolderMenu: FC<FolderMenuProps> = ({ folder }) => {
  const isMobile = useIsMobile();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenameOpen, setIsRenameOpen] = useState(false);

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
                  'transition-colors duration-150',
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
        </DropdownMenuContent>
      </DropdownMenuPortal>
      <RenameFolderDialog
        folder={folder}
        open={isRenameOpen}
        onOpenChange={setIsRenameOpen}
        onRenamed={() => setIsMenuOpen(false)}
      />
    </DropdownMenu>
  );
};
