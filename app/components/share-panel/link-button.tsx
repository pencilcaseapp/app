import type { FC } from 'react';
import { useCanShare } from '~/hooks/use-can-share';
import { useIsMobile } from '~/hooks/use-is-mobile';
import { CopyLinkButton } from '~/ui/copy-link-button/copy-link-button';
import { ShareLinkButton } from '~/ui/share-link-button/share-link-button';

/*
 * Hands a link on, at the foot of a share panel or dialog: through the
 * share sheet on a phone that has one, to the clipboard everywhere else.
 */
export const LinkButton: FC<{ link: string; disabled?: boolean }> = ({
  link,
  disabled,
}) => {
  const isMobile = useIsMobile();
  const canShare = useCanShare();

  if (isMobile && canShare) {
    return (
      <ShareLinkButton
        className="w-full"
        colorLight="grey-900"
        link={link}
        label="Share link"
        disabled={disabled}
      />
    );
  }

  return (
    <CopyLinkButton
      className="w-full"
      colorLight="grey-900"
      link={link}
      label="Copy link"
      copiedLabel="Link copied!"
      disabled={disabled}
    />
  );
};
