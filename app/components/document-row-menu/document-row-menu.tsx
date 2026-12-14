import classNames from 'classnames';
import { useRef, useState } from 'react';
import type { FC, Ref } from 'react';
import { CreateFolderDialog } from '~/components/create-folder-dialog/create-folder-dialog';
import { FolderLimitDialog } from '~/components/folder-limit-dialog/folder-limit-dialog';
import { MoveDocumentDialog } from '~/components/move-document-dialog/move-document-dialog';
import { ReportDocumentDialog } from '~/components/report-document-dialog/report-document-dialog';
import { useIsMobile } from '~/hooks/use-is-mobile';
import {
  DeleteDocumentDialog,
  type DocumentToDelete,
} from '~/components/delete-document-dialog/delete-document-dialog';
import type { NavigationFolder } from '~/services/document';
import { Badge } from '~/ui/badge/badge';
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
import { getFolderIcon } from '~/utils/document-folder';

type MoveFolder = Pick<
  NavigationFolder,
  'id' | 'name' | 'isShared' | 'hasInvites'
>;

export type DocumentRowMenuProps = {
  document: DocumentToDelete;
  isPinned: boolean;
  onPinnedChange: () => void;
  triggerRef?: Ref<HTMLButtonElement>;
  /** The delete sheet opens, and the row has to stay until it is gone. */
  onDeleteOpen: () => void;
  /** The delete sheet is gone, after a delete or a cancel. */
  onDeleteClosed: () => void;
  /**
   * The user's folders, which only their own documents move to. Moving
   * to a shared one asks first.
   */
  folders: MoveFolder[];
  /** The folder the document is filed in. */
  folderId: string | null;
  onMove: (folder: MoveFolder) => void;
  /** A folder was created from the menu, for the document to move to. */
  onMoveToNewFolder: (folder: NavigationFolder) => void;
  onRemoveFromFolder: () => void;
  /** "New folder" opens the upgrade dialog instead of creating one. */
  isFolderLimitReached?: boolean;
  /** The upgrade dialog's checkout, left out in the native apps. */
  checkoutUrl?: string;
  /** Shown below the new folder's name, like the free plan's count. */
  newFolderHint?: string;
};

/*
 * The menu of a document's row in the sidebar. On mobile the delete,
 * report, move and new folder sheets stack on the menu's own sheet, which
 * takes rendering them inside the menu, and Cancel goes back to the menu.
 * A delete, a report, a move or a new folder closes both.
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
  onMoveToNewFolder,
  onRemoveFromFolder,
  isFolderLimitReached = false,
  checkoutUrl,
  newFolderHint,
}) => {
  const isMobile = useIsMobile();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  // The sheet keeps the document as it was when Delete was chosen, so its
  // copy stays put while the delete leaves the document and reloads.
  const [documentToDelete, setDocumentToDelete] = useState(document);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [isFolderLimitOpen, setIsFolderLimitOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  // The document moves once the dialog is gone: in a folder the move
  // takes the row out of the list, and the dialog along with it.
  const createdFolderRef = useRef<NavigationFolder>(undefined);
  const [isMoveOpen, setIsMoveOpen] = useState(false);
  const [sharedFolder, setSharedFolder] = useState<MoveFolder>();
  const isMoveConfirmedRef = useRef(false);

  return (
    <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
      <DropdownMenuTrigger iconTitle="Item options" ref={triggerRef} />
      <DropdownMenuPortal>
        <DropdownMenuContent
          align={isMobile ? 'end' : 'start'}
          sheetTitle={document.title}
          onCloseAutoFocus={(event) => {
            // The menu closes as a dialog opens, and would take the focus
            // back from the dialog to its button.
            const isDialogOpen = isCreateFolderOpen
              || isFolderLimitOpen
              || isReportOpen
              || isMoveOpen;

            if (isDialogOpen) {
              event.preventDefault();
            }
          }}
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
                      icon={getFolderIcon(folder)}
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
                      onSelect={(event) => {
                        if (folder.id === folderId) {
                          return;
                        }

                        if (!folder.isShared) {
                          onMove(folder);
                          return;
                        }

                        if (isMobile) {
                          event.preventDefault();
                        }
                        setSharedFolder(folder);
                        setIsMoveOpen(true);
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
                    onSelect={(event) => {
                      if (isMobile) {
                        event.preventDefault();
                      }

                      if (isFolderLimitReached) {
                        setIsFolderLimitOpen(true);
                      }
                      else {
                        setIsCreateFolderOpen(true);
                      }
                    }}
                    trailing={isFolderLimitReached && checkoutUrl && (
                      <Badge variant="pro" size="small">Pro</Badge>
                    )}
                  >
                    New folder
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
          {!document.isOwner && (
            <DropdownMenuItem
              as="button"
              onSelect={(event) => {
                if (isMobile) {
                  event.preventDefault();
                }
                setIsReportOpen(true);
              }}
              icon="flag"
            >
              Report
            </DropdownMenuItem>
          )}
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
      {!document.isOwner && (
        <ReportDocumentDialog
          documentId={document.id}
          open={isReportOpen}
          onOpenChange={setIsReportOpen}
          onSent={() => setIsMenuOpen(false)}
        />
      )}
      <MoveDocumentDialog
        documentTitle={document.title}
        folder={sharedFolder}
        open={isMoveOpen}
        onOpenChange={setIsMoveOpen}
        onConfirmed={() => {
          isMoveConfirmedRef.current = true;
          setIsMenuOpen(false);
        }}
        onClosed={() => {
          const isConfirmed = isMoveConfirmedRef.current;
          isMoveConfirmedRef.current = false;

          if (isConfirmed && sharedFolder) {
            onMove(sharedFolder);
          }
        }}
      />
      <CreateFolderDialog
        open={isCreateFolderOpen}
        onOpenChange={setIsCreateFolderOpen}
        hint={newFolderHint}
        onCreated={(folder) => {
          createdFolderRef.current = folder;
          setIsMenuOpen(false);
        }}
        onClosed={() => {
          const folder = createdFolderRef.current;
          createdFolderRef.current = undefined;

          if (folder) {
            onMoveToNewFolder(folder);
          }
        }}
      />
      <FolderLimitDialog
        checkoutUrl={checkoutUrl}
        open={isFolderLimitOpen}
        onOpenChange={setIsFolderLimitOpen}
      />
    </DropdownMenu>
  );
};
