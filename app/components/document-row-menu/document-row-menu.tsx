import classNames from 'classnames';
import { useState } from 'react';
import type { FC, Ref } from 'react';
import { useIsMobile } from '~/hooks/use-is-mobile';
import {
  DeleteDocumentDialog,
  type DocumentToDelete,
} from '~/components/delete-document-dialog/delete-document-dialog';
import { DropdownMenu } from '~/ui/dropdown-menu/dropdown-menu';
import { DropdownMenuContent } from '~/ui/dropdown-menu/dropdown-menu-content';
import { DropdownMenuItem } from '~/ui/dropdown-menu/dropdown-menu-item';
import { DropdownMenuPortal } from '~/ui/dropdown-menu/dropdown-menu-portal';
import { DropdownMenuSeparator } from '~/ui/dropdown-menu/dropdown-menu-separator';
import { DropdownMenuSub } from '~/ui/dropdown-menu/dropdown-menu-sub';
import { DropdownMenuSubContent } from '~/ui/dropdown-menu/dropdown-menu-sub-content';
import { DropdownMenuSubTrigger } from '~/ui/dropdown-menu/dropdown-menu-sub-trigger';
import { DropdownMenuTrigger } from '~/ui/dropdown-menu/dropdown-menu-trigger';
import { Icon } from '~/ui/icon/icon';
import { Typography } from '~/ui/typography/typography';

export type DocumentRowMenuProps = {
  document: DocumentToDelete;
  isPinned: boolean;
  onPinnedChange: () => void;
  triggerRef?: Ref<HTMLButtonElement>;
  /** The delete sheet opens, and the row has to stay until it is gone. */
  onDeleteOpen: () => void;
  /** The delete sheet is gone, after a delete or a cancel. */
  onDeleteClosed: () => void;
  /** The user's own folders, which only their own documents move to. */
  folders: { id: string; name: string }[];
  /** The folder the document is filed in. */
  folderId: string | null;
  onMove: (folderId: string) => void;
  onNewFolder: () => void;
  onRemoveFromFolder: () => void;
};

/*
 * The menu of a document's row in the sidebar. On mobile the delete
 * sheet stacks on the menu's own sheet, which takes rendering it inside
 * the menu, and Cancel goes back to the menu. A delete closes both.
 */
export const DocumentRowMenu: FC<DocumentRowMenuProps> = ({
  document,
  isPinned,
  onPinnedChange,
  triggerRef,
  onDeleteOpen,
  onDeleteClosed,
  folders,
  folderId,
  onMove,
  onNewFolder,
  onRemoveFromFolder,
}) => {
  const isMobile = useIsMobile();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  // The sheet keeps the document as it was when Delete was chosen, so its
  // copy stays put while the delete leaves the document and reloads.
  const [documentToDelete, setDocumentToDelete] = useState(document);

  return (
    <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
      <DropdownMenuTrigger iconTitle="Item options" ref={triggerRef} />
      <DropdownMenuPortal>
        <DropdownMenuContent
          align={isMobile ? 'end' : 'start'}
          sheetTitle={document.title}
        >
          <DropdownMenuItem as="button" onClick={onPinnedChange} icon="pin">
            {isPinned ? 'Unpin' : 'Pin'}
          </DropdownMenuItem>
          {document.isOwner && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger icon="space">
                Move to
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent>
                  {folders.length === 0 && (
                    <Typography
                      as="div"
                      variant="bodySmall"
                      textColorLight="grey-500"
                      textColorDark="grey-500"
                      className="px-2.5 py-1.5 max-sm:hidden"
                    >
                      No folders yet
                    </Typography>
                  )}
                  {folders.map(folder => (
                    <DropdownMenuItem
                      key={folder.id}
                      as="button"
                      icon="space"
                      title={folder.name}
                      aria-current={folder.id === folderId ? 'true' : undefined}
                      // The folder it is in is marked like the open folder
                      // in the folder switch: lighter in the dropdown, and
                      // darker in the dark sheet.
                      className={classNames(
                        'aria-[current]:bg-pca-grey-100',
                        'dark:aria-[current]:bg-pca-grey-700/50',
                        'max-sm:dark:aria-[current]:bg-pca-grey-800',
                      )}
                      onSelect={() => {
                        if (folder.id !== folderId) {
                          onMove(folder.id);
                        }
                      }}
                      trailing={folder.id === folderId && (
                        <Icon
                          icon="check"
                          title="Current folder"
                          className="size-5 sm:size-4"
                        />
                      )}
                    >
                      <span className="block truncate">{folder.name}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    as="button"
                    icon="create-space"
                    onSelect={onNewFolder}
                  >
                    New folder…
                  </DropdownMenuItem>
                  {folderId && (
                    <DropdownMenuItem
                      as="button"
                      icon="remove-space"
                      onSelect={onRemoveFromFolder}
                    >
                      Remove from folder
                    </DropdownMenuItem>
                  )}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            as="button"
            onSelect={(event) => {
              if (isMobile) {
                event.preventDefault();
              }
              onDeleteOpen();
              setDocumentToDelete(document);
              setIsDeleteOpen(true);
            }}
            color="danger"
            icon="trash"
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
      <DeleteDocumentDialog
        document={documentToDelete}
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        onDeleted={() => setIsMenuOpen(false)}
        onClosed={onDeleteClosed}
      />
    </DropdownMenu>
  );
};
