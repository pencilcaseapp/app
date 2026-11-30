import { Content } from '@radix-ui/react-dropdown-menu';
import type { DropdownMenuContentProps as RadixDropdownMenuContentProps } from '@radix-ui/react-dropdown-menu';
import classNames from 'classnames';
import type { FC, PropsWithChildren } from 'react';
import { DrawerContent, useDrawerPopup } from '../drawer/drawer-content';
import { DrawerContentInner } from '../drawer/drawer-content-inner';
import { ResponsiveDialogTopbar } from '../responsive-dialog/responsive-dialog-topbar';
import type { DropdownMenuVariant } from './dropdown-menu-variant-context';
import { DropdownMenuVariantContext } from './dropdown-menu-variant-context';
import { useDropdownMenuClosing } from './dropdown-menu-closing-context';
import { useDropdownMenuSheet } from './dropdown-menu-sheet-context';
import { menuShellClasses, menuSurfaceClasses } from '../menu-surface/menu-surface';

export type DropdownMenuContentProps = RadixDropdownMenuContentProps
  & PropsWithChildren & {
    variant?: DropdownMenuVariant;
    /**
     * The heading of the sheet the menu opens as on mobile. Only a menu
     * that stays a dropdown there goes without.
     */
    sheetTitle?: string;
  };

export const DropdownMenuContent: FC<DropdownMenuContentProps> = ({
  children,
  className,
  variant = 'glass',
  sheetTitle,
  onCloseAutoFocus,
  ...radixDropdownMenuContentProps
}) => {
  const closing = useDropdownMenuClosing();

  if (useDropdownMenuSheet()) {
    return (
      <DropdownMenuSheetContent title={sheetTitle}>
        {children}
      </DropdownMenuSheetContent>
    );
  }

  return (
    <Content
      hideWhenDetached={true}
      className={classNames(
        menuShellClasses,
        'data-[state=open]:animate-scale-in data-[state=closed]:animate-scale-out data-[align=start]:origin-top-left data-[align=end]:origin-top-right data-[align=center]:origin-top z-50',
        menuSurfaceClasses[variant],
        // Safari drops the backdrop blur on the first frame of the fade, so
        // the frosted surface leaves for the colour it resolves to. The solid
        // one has no backdrop filter to lose.
        variant === 'glass' && 'data-[state=closed]:glass-surface-opaque',
        className,
      )}
      sideOffset={4}
      onCloseAutoFocus={(event) => {
        closing?.onClosed();
        onCloseAutoFocus?.(event);
      }}
      {...radixDropdownMenuContentProps}
    >
      <DropdownMenuVariantContext value={variant}>
        {children}
      </DropdownMenuVariantContext>
    </Content>
  );
};

/*
 * A sheet opened from another one, like a row menu in the sidebar's,
 * stacks on it at the same height and leaves the dimming to it. One
 * opened from the page fits its content and draws its own backdrop: the
 * page chrome renders inside the sidebar's drawer root, so Base UI counts
 * the sheet as nested even while that drawer is closed.
 */
const DropdownMenuSheetContent: FC<PropsWithChildren<{ title?: string }>> = ({
  title,
  children,
}) => {
  const parent = useDrawerPopup();

  return (
    <DrawerContent
      isFullHeight={parent !== undefined}
      maxHeight={parent?.maxHeight}
      drawerBackdropProps={{ forceRender: parent === undefined }}
    >
      <DrawerContentInner
        gutterClassName="px-3"
        contentClassName="px-3 pt-2 pb-6"
        topArea={(
          <ResponsiveDialogTopbar title={title} className="h-12 pb-0!" />
        )}
      >
        <div className="flex flex-col gap-1.5">{children}</div>
      </DrawerContentInner>
    </DrawerContent>
  );
};
