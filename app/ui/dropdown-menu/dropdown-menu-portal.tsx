import { Portal } from '@radix-ui/react-dropdown-menu';
import type { DropdownMenuPortalProps as RadixDropdownMenuPortalProps } from '@radix-ui/react-dropdown-menu';
import type { FC, PropsWithChildren } from 'react';
import { useDropdownMenuSheet } from './dropdown-menu-sheet-context';

export type DropdownMenuPortalProps = RadixDropdownMenuPortalProps
  & PropsWithChildren;

export const DropdownMenuPortal: FC<DropdownMenuPortalProps> = ({
  children,
  ...radixDropdownMenuPortalProps
}) => {
  // The sheet brings its own portal.
  if (useDropdownMenuSheet()) {
    return children;
  }

  return <Portal {...radixDropdownMenuPortalProps}>{children}</Portal>;
};
