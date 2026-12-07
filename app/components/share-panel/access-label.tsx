import type { FC, ReactNode } from 'react';
import { Typography } from '~/ui/typography/typography';

/*
 * What somebody may do, as plain copy at the end of a row: for the owner,
 * and for the link when the viewer of the panel cannot change it.
 */
export const AccessLabel: FC<{ children: ReactNode }> = ({ children }) => {
  return (
    <Typography
      variant="bodySmall"
      as="span"
      textColorLight="grey-600"
      textColorDark="grey-400"
      className="shrink-0 pr-1"
    >
      {children}
    </Typography>
  );
};
