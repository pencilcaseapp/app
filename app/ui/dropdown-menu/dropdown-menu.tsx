import { Root } from '@radix-ui/react-dropdown-menu';
import type { DropdownMenuProps as RadixDropdownMenuProps } from '@radix-ui/react-dropdown-menu';
import { useState } from 'react';
import type { FC, PropsWithChildren } from 'react';
import { useIsMobile } from '~/hooks/use-is-mobile';
import { ResponsiveDialog } from '../responsive-dialog/responsive-dialog';
import { DropdownMenuClosingContext } from './dropdown-menu-closing-context';
import { DropdownMenuSheetContext } from './dropdown-menu-sheet-context';

export type DropdownMenuProps = RadixDropdownMenuProps & PropsWithChildren & {
  /** Stays a dropdown on mobile too, where a menu is otherwise a sheet. */
  isDropdownOnMobile?: boolean;
};

/**
 * A menu hanging off a trigger: a dropdown on larger screens and a bottom
 * sheet below `sm`, where every part of the menu draws its sheet version.
 */
export const DropdownMenu: FC<DropdownMenuProps> = ({
  children,
  modal = false,
  isDropdownOnMobile = false,
  onOpenChange,
  ...radixDropdownMenuProps
}) => {
  const isMobile = useIsMobile();
  const [isClosing, setIsClosing] = useState(false);

  if (isMobile && !isDropdownOnMobile) {
    return (
      <DropdownMenuSheetRoot
        onOpenChange={onOpenChange}
        {...radixDropdownMenuProps}
      >
        {children}
      </DropdownMenuSheetRoot>
    );
  }

  const handleOpenChange = (next: boolean) => {
    setIsClosing(!next);
    onOpenChange?.(next);
  };

  return (
    <Root
      modal={modal}
      onOpenChange={handleOpenChange}
      {...radixDropdownMenuProps}
    >
      {/* Inside the sheet of another menu it is a dropdown all the same. */}
      <DropdownMenuSheetContext value={undefined}>
        <DropdownMenuClosingContext
          value={{ isClosing, onClosed: () => setIsClosing(false) }}
        >
          {children}
        </DropdownMenuClosingContext>
      </DropdownMenuSheetContext>
    </Root>
  );
};

const DropdownMenuSheetRoot: FC<DropdownMenuProps> = ({
  children,
  open,
  defaultOpen,
  onOpenChange,
}) => {
  const [sheetOpen, setSheetOpen] = useState(defaultOpen ?? false);
  const isOpen = open ?? sheetOpen;

  const handleOpenChange = (next: boolean) => {
    setSheetOpen(next);
    onOpenChange?.(next);
  };

  return (
    <ResponsiveDialog open={isOpen} onOpenChange={handleOpenChange}>
      <DropdownMenuSheetContext
        value={{ close: () => handleOpenChange(false), isInSub: false }}
      >
        {children}
      </DropdownMenuSheetContext>
    </ResponsiveDialog>
  );
};
