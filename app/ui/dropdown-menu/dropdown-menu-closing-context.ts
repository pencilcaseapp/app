import { createContext, use } from 'react';

export type DropdownMenuClosing = {
  isClosing: boolean;
  onClosed: () => void;
};

/*
 * Set in the dropdown, from the moment the menu closes until its content
 * has animated out and handed focus back to the trigger. `undefined` in
 * the sheet.
 */
export const DropdownMenuClosingContext
  = createContext<DropdownMenuClosing | undefined>(undefined);

export const useDropdownMenuClosing = () => use(DropdownMenuClosingContext);
