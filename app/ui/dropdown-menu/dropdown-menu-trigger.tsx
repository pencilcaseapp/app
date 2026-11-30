import { Trigger } from '@radix-ui/react-dropdown-menu';
import type { DropdownMenuTriggerProps as RadixDropdownMenuTriggerProps } from '@radix-ui/react-dropdown-menu';
import type { FC, PropsWithChildren, ReactElement, Ref } from 'react';
import { Button } from '../button/button';
import { ResponsiveDialogTrigger } from '../responsive-dialog/responsive-dialog';
import { useDropdownMenuClosing } from './dropdown-menu-closing-context';
import { useDropdownMenuSheet } from './dropdown-menu-sheet-context';

export type DropdownTriggerProps = {
  iconTitle?: string;
  ref?: Ref<HTMLButtonElement>;
} & RadixDropdownMenuTriggerProps
& PropsWithChildren;

export const DropdownMenuTrigger: FC<DropdownTriggerProps> = ({
  children,
  iconTitle,
  ref,
  ...radixDropdownMenuTriggerProps
}) => {
  const sheet = useDropdownMenuSheet();
  const closing = useDropdownMenuClosing();
  const trigger = children ?? (
    <Button
      icon="horizontalDots"
      type="button"
      colorLight="transparent"
      iconTitle={iconTitle}
      className="cursor-pointer transition-colors! ease-in data-[state=open]:bg-pca-grey-100! dark:data-[state=open]:bg-pca-grey-800! data-popup-open:bg-pca-grey-100! dark:data-popup-open:bg-pca-grey-800!"
    />
  );

  // Stays open while the menu animates out, so a trigger that only shows
  // on hover, focus or an open menu stays until focus is back on it.
  const closingProps = closing?.isClosing
    ? { 'data-state': 'open' }
    : undefined;

  if (sheet) {
    return (
      <ResponsiveDialogTrigger ref={ref} render={trigger as ReactElement} />
    );
  }

  return (
    <Trigger
      ref={ref}
      {...closingProps}
      {...radixDropdownMenuTriggerProps}
      asChild
    >
      {trigger}
    </Trigger>
  );
};
