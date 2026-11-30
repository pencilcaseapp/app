import { Sub } from '@radix-ui/react-dropdown-menu';
import type { DropdownMenuSubProps as RadixDropdownMenuSubProps } from '@radix-ui/react-dropdown-menu';
import { useId } from 'react';
import type { FC } from 'react';
import { Separator } from '../separator/separator';
import { DropdownMenuSheetContext, useDropdownMenuSheet } from './dropdown-menu-sheet-context';

export type DropdownMenuSubProps = RadixDropdownMenuSubProps;

/**
 * The second level of a menu: a submenu beside the dropdown, and a
 * labelled section of the sheet, which lists its items in place.
 */
export const DropdownMenuSub: FC<DropdownMenuSubProps> = ({
  children,
  ...radixDropdownMenuSubProps
}) => {
  const sheet = useDropdownMenuSheet();
  const labelId = useId();

  if (!sheet) {
    return <Sub {...radixDropdownMenuSubProps}>{children}</Sub>;
  }

  // The section is set apart from the item above it, and its rows run in
  // the sheet's own list.
  return (
    <>
      <Separator className="my-1" />
      <div role="group" aria-labelledby={labelId} className="contents">
        <DropdownMenuSheetContext value={{ ...sheet, subLabelId: labelId }}>
          {children}
        </DropdownMenuSheetContext>
      </div>
    </>
  );
};
