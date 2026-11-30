import { Toast as BaseToast } from '@base-ui/react/toast';
import classNames from 'classnames';
import { use } from 'react';
import type { FC, MouseEventHandler, ReactNode } from 'react';
import { Typography } from '../typography/typography';
import { ToastIdContext, toastTextColor } from './toast';

export type ToastActionProps = {
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
};

/**
 * A button for a toast's `actionArea`, drawn in the colour of the toast it
 * sits in. A click runs `onClick` and closes the toast.
 */
export const ToastAction: FC<ToastActionProps> = ({ children, onClick }) => {
  const { close } = BaseToast.useToastManager();
  const toastId = use(ToastIdContext);

  return (
    <BaseToast.Action
      onClick={(event) => {
        onClick?.(event);

        if (toastId) {
          close(toastId);
        }
      }}
      render={(props, state) => (
        <Typography
          {...props}
          as="button"
          variant="bodySmall"
          fontWeight="semibold"
          textColorLight={toastTextColor(state.type)}
          textColorDark={toastTextColor(state.type)}
          className={classNames([
            'relative shrink-0 cursor-pointer underline underline-offset-2',
            'before:absolute before:-inset-3',
          ])}
        />
      )}
    >
      {children}
    </BaseToast.Action>
  );
};
