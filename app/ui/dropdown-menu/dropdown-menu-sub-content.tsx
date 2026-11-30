import { SubContent } from '@radix-ui/react-dropdown-menu';
import type { DropdownMenuSubContentProps as RadixDropdownMenuSubContentProps } from '@radix-ui/react-dropdown-menu';
import classNames from 'classnames';
import type { FC } from 'react';
import type { DropdownMenuVariant } from './dropdown-menu-variant-context';
import { DropdownMenuVariantContext } from './dropdown-menu-variant-context';
import { DropdownMenuSheetContext, useDropdownMenuSheet } from './dropdown-menu-sheet-context';
import { menuShellClasses, menuSurfaceClasses } from '../menu-surface/menu-surface';

export type DropdownMenuSubContentProps = RadixDropdownMenuSubContentProps & {
  /**
   * Solid by default: a frosted submenu overlaps the frosted menu it opens
   * from, and the two blurs read through each other.
   */
  variant?: DropdownMenuVariant;
};

/*
 * The second level of a menu, beside its `DropdownMenuSubTrigger`. Its
 * first item lines up with the trigger, and a long list scrolls within the
 * height left below it.
 */
export const DropdownMenuSubContent: FC<DropdownMenuSubContentProps> = ({
  children,
  className,
  variant = 'solid',
  ...radixDropdownMenuSubContentProps
}) => {
  const sheet = useDropdownMenuSheet();

  if (sheet) {
    return (
      <DropdownMenuSheetContext value={{ ...sheet, isInSub: true }}>
        {children}
      </DropdownMenuSheetContext>
    );
  }

  return (
    <SubContent
      sideOffset={8}
      alignOffset={-6}
      collisionPadding={8}
      className={classNames(
        menuShellClasses,
        menuSurfaceClasses[variant],
        'z-50 max-w-72 overflow-y-auto',
        'max-h-(--radix-dropdown-menu-content-available-height)',
        'data-[state=open]:animate-scale-in origin-top-left',
        className,
      )}
      {...radixDropdownMenuSubContentProps}
    >
      <DropdownMenuVariantContext value={variant}>
        {children}
      </DropdownMenuVariantContext>
    </SubContent>
  );
};
