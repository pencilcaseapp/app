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
import { DropdownMenuTrigger } from '~/ui/dropdown-menu/dropdown-menu-trigger';

export type DocumentRowMenuProps = {
  document: DocumentToDelete;
  isPinned: boolean;
  onPinnedChange: () => void;
  triggerRef?: Ref<HTMLButtonElement>;
  /** The delete sheet opens, and the row has to stay until it is gone. */
  onDeleteOpen: () => void;
  /** The delete sheet is gone, after a delete or a cancel. */
  onDeleteClosed: () => void;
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
