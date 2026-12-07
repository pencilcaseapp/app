import { useEffect, useRef, useState, type FC } from 'react';
import { href, useFetcher } from 'react-router';
import { z } from 'zod';
import { ControlledForm } from '~/components/controlled-form/controlled-form';
import {
  DOCUMENT_REPORT_REASONS,
  documentReportCopies,
  documentReportReasonLabels,
  MAX_DOCUMENT_REPORT_DETAILS_LENGTH,
  type DocumentReportReason,
} from '~/constants/document';
import { useAppForm } from '~/hooks/use-app-form';
import { useEmitToast } from '~/hooks/use-toast';
import type { action as reportAction } from '~/routes/doc-report';
import { Button } from '~/ui/button/button';
import {
  ResponsiveDialog,
  ResponsiveDialogClose,
  ResponsiveDialogDescription,
  ResponsiveDialogTitle,
} from '~/ui/responsive-dialog/responsive-dialog';
import { ResponsiveDialogContent } from '~/ui/responsive-dialog/responsive-dialog-content';
import { ResponsiveDialogContentInner } from '~/ui/responsive-dialog/responsive-dialog-content-inner';
import { SIDEBAR_DRAWER_MAX_HEIGHT } from '~/ui/sidebar/sidebar';
import { Typography } from '~/ui/typography/typography';

export const reportFormSchema = z.object({
  reason: z.enum(DOCUMENT_REPORT_REASONS, {
    error: documentReportCopies.reasonRequired,
  }),
  details: z.string().max(
    MAX_DOCUMENT_REPORT_DETAILS_LENGTH,
    documentReportCopies.detailsTooLong,
  ),
});

const REASON_ITEMS = DOCUMENT_REPORT_REASONS.map(reason => ({
  value: reason,
  label: documentReportReasonLabels[reason],
}));

export interface ReportDocumentDialogProps {
  documentId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The report went out, right before the dialog closes. */
  onSent?: () => void;
}

/*
 * A report to us about a document somebody else owns, which the app
 * stores ask of content people share with each other. Render it inside
 * the row menu, like the delete dialog: on mobile it then opens as a
 * sheet stacked on the menu's, as tall as the sidebar.
 */
export const ReportDocumentDialog: FC<ReportDocumentDialogProps> = ({
  documentId,
  open,
  onOpenChange,
  onSent,
}) => {
  const [closings, setClosings] = useState(0);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) {
          setClosings(count => count + 1);
        }
      }}
    >
      <ResponsiveDialogContent
        minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      >
        <ReportForm
          // Starts afresh each time it opens.
          key={closings}
          documentId={documentId}
          onSent={() => {
            onSent?.();
            onOpenChange(false);
          }}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

const ReportTitle: FC = () => (
  <ResponsiveDialogTitle
    className="mb-2"
    render={<Typography variant="heading3" as="h2" />}
  >
    Report document
  </ResponsiveDialogTitle>
);

const ReportDescription: FC<{ children: string }> = ({ children }) => (
  <ResponsiveDialogDescription
    render={(
      <Typography
        variant="bodySmall"
        as="p"
        textColorLight="grey-600"
        textColorDark="grey-400"
      />
    )}
  >
    {children}
  </ResponsiveDialogDescription>
);

const CancelButton: FC = () => (
  <ResponsiveDialogClose
    render={(
      <Button type="button" colorLight="transparent">
        Cancel
      </Button>
    )}
  />
);

const ReportForm: FC<{ documentId: string; onSent: () => void }> = ({
  documentId,
  onSent,
}) => {
  const fetcher = useFetcher<typeof reportAction>();
  const handledRef = useRef(fetcher.data);
  const emitToast = useEmitToast();
  const form = useAppForm({
    defaultValues: {
      reason: '' as DocumentReportReason,
      details: '',
    },
    validators: {
      onSubmit: reportFormSchema,
    },
  }, { fetcher });

  useEffect(() => {
    if (!fetcher.data?.ok || fetcher.data === handledRef.current) {
      return;
    }

    handledRef.current = fetcher.data;
    emitToast({ type: 'success', title: documentReportCopies.sent });
    onSent();
  }, [fetcher.data, emitToast, onSent]);

  const error = fetcher.data && !fetcher.data.ok ? fetcher.data.error : null;

  return (
    <ResponsiveDialogContentInner
      footerArea={(
        <div className="flex items-center justify-end gap-2">
          <CancelButton />
          <form.AppForm>
            <form.SubmitButton colorLight="red-500">Report</form.SubmitButton>
          </form.AppForm>
        </div>
      )}
    >
      <ReportTitle />
      <ReportDescription>
        Tell us what is wrong with this document. We look into every report
        and remove what breaks our terms. The owner is not told who reported
        it.
      </ReportDescription>
      <ControlledForm
        form={form}
        action={href('/doc/:id/report', { id: documentId })}
        noValidate
      >
        <div className="mt-5 flex flex-col gap-5">
          <form.AppField name="reason">
            {field => (
              <field.NativeSelect
                label="Reason"
                items={REASON_ITEMS}
                placeholder="Choose a reason"
              />
            )}
          </form.AppField>
          <form.AppField name="details">
            {field => (
              <field.TextArea
                label="Details"
                hint="Optional. Anything that helps us find the problem."
                maxLength={MAX_DOCUMENT_REPORT_DETAILS_LENGTH}
              />
            )}
          </form.AppField>
          {error && (
            <Typography
              as="p"
              variant="bodyTiny"
              textColorLight="red-500"
              textColorDark="red-500"
              role="alert"
            >
              {error}
            </Typography>
          )}
        </div>
      </ControlledForm>
    </ResponsiveDialogContentInner>
  );
};
