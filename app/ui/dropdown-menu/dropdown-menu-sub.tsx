import { Sub } from '@radix-ui/react-dropdown-menu';
import type { DropdownMenuSubProps as RadixDropdownMenuSubProps } from '@radix-ui/react-dropdown-menu';
import type { FC } from 'react';

export type DropdownMenuSubProps = RadixDropdownMenuSubProps;

export const DropdownMenuSub: FC<DropdownMenuSubProps> = props => (
  <Sub {...props} />
);
