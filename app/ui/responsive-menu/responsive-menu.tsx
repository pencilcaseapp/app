import classNames from 'classnames';
import { createContext, use, useId, useState } from 'react';
import type { FC, MouseEvent, PropsWithChildren, ReactNode } from 'react';
import { useIsMobile } from '~/hooks/use-is-mobile';
import { Button } from '../button/button';
import { DrawerContent } from '../drawer/drawer-content';
import { DrawerContentInner } from '../drawer/drawer-content-inner';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu';
import { DropdownMenuContent } from '../dropdown-menu/dropdown-menu-content';
import { DropdownMenuItem } from '../dropdown-menu/dropdown-menu-item';
import { DropdownMenuPortal } from '../dropdown-menu/dropdown-menu-portal';
import { DropdownMenuSeparator } from '../dropdown-menu/dropdown-menu-separator';
import { DropdownMenuTrigger } from '../dropdown-menu/dropdown-menu-trigger';
import { DropdownMenuSub } from '../dropdown-menu/dropdown-menu-sub';
import { DropdownMenuSubContent } from '../dropdown-menu/dropdown-menu-sub-content';
import { DropdownMenuSubTrigger } from '../dropdown-menu/dropdown-menu-sub-trigger';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icons';
import { sheetRowClasses } from '../menu-surface/menu-surface';
import {
  ResponsiveDialog,
  ResponsiveDialogTrigger,
} from '../responsive-dialog/responsive-dialog';
import { ResponsiveDialogTopbar } from '../responsive-dialog/responsive-dialog-topbar';
import { Separator } from '../separator/separator';
import { SIDEBAR_DRAWER_MAX_HEIGHT } from '../sidebar/sidebar';

type SheetContextValue = {
  close: () => void;
  isInSub: boolean;
};

/** Set inside the sheet, `undefined` inside the dropdown. */
const SheetContext = createContext<SheetContextValue | undefined>(undefined);

export type ResponsiveMenuProps = {
  /** The heading of the sheet on mobile. */
  title: string;
  /** The label of the trigger, a button with three dots. */
  iconTitle: string;
} & PropsWithChildren;

/**
 * A menu of actions: a dropdown on larger screens and a sheet below `sm`.
 * A `ResponsiveMenuSub` opens to the side of the dropdown, and the sheet
 * lists its items in place under a label instead.
 */
export const ResponsiveMenu: FC<ResponsiveMenuProps> = ({
  title,
  iconTitle,
  children,
}) => {
  const isMobile = useIsMobile();

  return isMobile
    ? <MenuSheet title={title} iconTitle={iconTitle}>{children}</MenuSheet>
    : (
        <DropdownMenu>
          <DropdownMenuTrigger iconTitle={iconTitle} />
          <DropdownMenuPortal>
            <DropdownMenuContent align="start">{children}</DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenu>
      );
};

const MenuSheet: FC<ResponsiveMenuProps> = ({ title, iconTitle, children }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <ResponsiveDialog open={isOpen} onOpenChange={setIsOpen}>
      <ResponsiveDialogTrigger
        render={(
          <Button
            icon="horizontalDots"
            type="button"
            colorLight="transparent"
            iconTitle={iconTitle}
          />
        )}
      />
      {/* Stacks on the sidebar's sheet, the same height as its own. */}
      <DrawerContent isFullHeight maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}>
        <DrawerContentInner
          gutterClassName="px-3"
          contentClassName="px-3 pt-2 pb-6"
          topArea={(
            <ResponsiveDialogTopbar title={title} className="h-12 pb-0!" />
          )}
        >
          <SheetContext
            value={{ close: () => setIsOpen(false), isInSub: false }}
          >
            <div className="flex flex-col gap-1.5">{children}</div>
          </SheetContext>
        </DrawerContentInner>
      </DrawerContent>
    </ResponsiveDialog>
  );
};

export type ResponsiveMenuItemProps = {
  icon?: IconName;
  color?: 'primary' | 'danger';
  disabled?: boolean;
  /** Pinned to the right hand side: a check mark, a badge. */
  trailing?: ReactNode;
  onSelect?: () => void;
} & PropsWithChildren;

export const ResponsiveMenuItem: FC<ResponsiveMenuItemProps> = ({
  icon,
  color = 'primary',
  disabled,
  trailing,
  onSelect,
  children,
}) => {
  const sheet = use(SheetContext);

  if (!sheet) {
    return (
      <DropdownMenuItem
        as="button"
        type="button"
        icon={icon}
        color={color}
        disabled={disabled}
        trailing={trailing}
        onSelect={onSelect}
        // Lets a long label, like a folder name, truncate.
        className="[&>div]:min-w-0"
      >
        <span className="block truncate">{children}</span>
      </DropdownMenuItem>
    );
  }

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    sheet.close();
    onSelect?.();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleClick}
      className={classNames(
        sheetRowClasses,
        'pr-4!',
        color === 'danger' && 'text-pca-red-500!',
        disabled && 'opacity-30 pointer-events-none',
      )}
    >
      {icon && <Icon icon={icon} className="size-6 shrink-0" />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {trailing}
    </button>
  );
};

export const ResponsiveMenuSeparator: FC = () => {
  const sheet = use(SheetContext);

  if (!sheet) {
    return <DropdownMenuSeparator />;
  }

  // The sheet sets a submenu apart as a whole, under its label, so the
  // groups within it run on without a line.
  return sheet.isInSub ? null : <Separator className="my-1" />;
};

export type ResponsiveMenuSubProps = {
  label: string;
  icon?: IconName;
} & PropsWithChildren;

/**
 * The second level of the menu: a submenu beside the dropdown, and a
 * labelled section of the sheet, set apart from the item above it.
 */
export const ResponsiveMenuSub: FC<ResponsiveMenuSubProps> = ({
  label,
  icon,
  children,
}) => {
  const sheet = use(SheetContext);
  const labelId = useId();

  if (!sheet) {
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger icon={icon}>{label}</DropdownMenuSubTrigger>
        <DropdownMenuPortal>
          <DropdownMenuSubContent>{children}</DropdownMenuSubContent>
        </DropdownMenuPortal>
      </DropdownMenuSub>
    );
  }

  return (
    <>
      <Separator className="my-1" />
      <div
        role="group"
        aria-labelledby={labelId}
        className="flex flex-col gap-1.5"
      >
        <div
          id={labelId}
          className="flex h-8 items-center pl-3 text-xs text-pca-grey-500"
        >
          {label}
        </div>
        <SheetContext value={{ ...sheet, isInSub: true }}>
          {children}
        </SheetContext>
      </div>
    </>
  );
};
