import { type RouteConfig, index, layout, route } from '@react-router/dev/routes';

export default [
  index('routes/startpage.tsx'),
  layout('layouts/editor.tsx', [
    route('new', 'routes/new.tsx'),
    route('doc/:id', 'routes/doc.tsx', [
      route('settings', 'routes/settings.tsx', [
        index('routes/settings-menu.tsx'),
        route('account', 'routes/settings-account.tsx'),
        route('account/email', 'routes/settings-account-email.tsx'),
        route(
          'account/email/:requestId',
          'routes/settings-account-email-verify.tsx',
        ),
        route('subscription', 'routes/settings-subscription.tsx'),
        route('support', 'routes/settings-support.tsx'),
      ]),
    ]),
  ]),
  route('doc/:id/delete', 'routes/doc-delete.ts'),
  route('doc/:id/restore', 'routes/doc-restore.ts'),
  route('doc/:id/leave', 'routes/doc-leave.ts'),
  route('doc/:id/pin', 'routes/doc-pin.ts'),
  route('doc/:id/move', 'routes/doc-move.ts'),
  route('doc/:id/report', 'routes/doc-report.ts'),
  route('doc/:id/checkout', 'routes/doc-checkout.ts'),
  route('doc/:id/share', 'routes/doc-share.ts'),
  route('doc/:id/assets', 'routes/doc-assets.ts'),
  route('doc/:id/assets/copies', 'routes/doc-asset-copies.ts'),
  route('doc/:id/assets/:assetId', 'routes/doc-asset.ts'),
  route('doc/:id/link-access', 'routes/doc-link-access.ts'),
  route(
    'doc/:id/collaborators/:collaboratorId/access',
    'routes/doc-collaborator-access.ts',
  ),
  route(
    'doc/:id/collaborators/:collaboratorId/remove',
    'routes/doc-collaborator-remove.ts',
  ),
  layout('layouts/auth.tsx', [
    route('signin', 'routes/signin.tsx'),
    route('otp/:otpId', 'routes/otp.tsx'),
    route('onboarding', 'routes/onboarding.tsx'),
  ]),
  route('folders', 'routes/folders.ts'),
  route('folders/:id/rename', 'routes/folder-rename.ts'),
  route('folders/:id/delete', 'routes/folder-delete.ts'),
  route('folders/:id/leave', 'routes/folder-leave.ts'),
  route('signout', 'routes/signout.ts'),
  route('account/delete', 'routes/account-delete.ts'),
  route('upgrade', 'routes/upgrade.ts'),
  route('checkout', 'routes/checkout.ts'),
  route('contact', 'routes/contact.ts'),
  route('invite/:code', 'routes/invite.ts'),
  route('billing-portal', 'routes/billing-portal.ts'),
  route('webhooks/creem', 'routes/creem-webhook.ts'),
  route(
    '.well-known/apple-app-site-association',
    'routes/apple-app-site-association.ts',
  ),
  route('.well-known/assetlinks.json', 'routes/assetlinks.ts'),
] satisfies RouteConfig;
