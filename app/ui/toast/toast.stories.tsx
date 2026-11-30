import { Toast as BaseToast } from '@base-ui/react/toast';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useCloseToast, useEmitToast } from '~/hooks/use-toast';
import { Button } from '../button/button';
import { Toast, type ToastVariant } from './toast';
import { ToastAction } from './toast-action';
import { ToastProvider } from './toast-provider';

/**
 * 🍞 The `Toast` component is used to give the user a short feedback message.
 *
 * Wrap the app in `ToastProvider` and emit toasts with base UI's
 * `Toast.useToastManager()`, passing the variant as the toast `type`.
 */
const meta: Meta<typeof Toast> = {
  title: 'Feedback/Toast',
  component: Toast,
};

export default meta;
type Story = StoryObj<typeof Toast>;

const variants: ToastVariant[] = ['info', 'success', 'warning', 'danger'];

export const ToastExample: Story = {
  render: () => (
    <BaseToast.Provider>
      <div className="flex flex-col gap-3">
        {variants.map(variant => (
          <div key={variant} className="relative h-12 w-[285px]">
            <Toast
              toast={{
                id: variant,
                type: variant,
                title: 'Toast messages are helpful...',
              }}
            />
          </div>
        ))}
      </div>
    </BaseToast.Provider>
  ),
};

const ToastTriggers = () => {
  const { add } = BaseToast.useToastManager();

  return (
    <div className="flex flex-wrap gap-3">
      {variants.map(variant => (
        <Button
          key={variant}
          onClick={() => add({
            type: variant,
            title: `Toast messages are helpful... (${variant})`,
          })}
        >
          {variant}
        </Button>
      ))}
    </div>
  );
};

/**
 * Emitted toasts stack at the top of the screen and dismiss themselves after
 * five seconds — the frontmost one slides back up and out, the ones behind it
 * only fade. Hover the stack to lay it out, or swipe a toast down or to the
 * right to dismiss it by hand.
 */
export const ToastEmitted: Story = {
  render: () => (
    <ToastProvider>
      <div className="flex min-h-dvh items-center justify-center">
        <ToastTriggers />
      </div>
    </ToastProvider>
  ),
};

const ActionToastTrigger = () => {
  const emitToast = useEmitToast();
  const closeToast = useCloseToast();

  const emit = () => {
    const toastId = emitToast({
      type: 'success',
      title: 'Moved to “Work”',
      actionArea: (
        <ToastAction onClick={() => closeToast(toastId)}>Undo</ToastAction>
      ),
    });
  };

  return <Button onClick={emit}>Move</Button>;
};

/**
 * A toast can carry an action area after its title, like an Undo
 * `ToastAction`.
 */
export const ToastWithAction: Story = {
  render: () => (
    <ToastProvider>
      <div className="flex min-h-dvh items-center justify-center">
        <ActionToastTrigger />
      </div>
    </ToastProvider>
  ),
};
