import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from './badge';

/**
 * 🏷️ The `Badge` component displays a short status label.
 */
const meta: Meta<typeof Badge> = {
  title: 'Feedback/Badge',
  component: Badge,
};

export default meta;
type Story = StoryObj<typeof Badge>;

export const BadgeExample: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-3">
      <Badge>Status Badge</Badge>
      <Badge variant="success">Status Badge</Badge>
      <Badge variant="warning">Status Badge</Badge>
      <Badge variant="danger">Status Badge</Badge>
      <Badge variant="neutral">Status Badge</Badge>
      <Badge variant="dark">Status Badge</Badge>
      <Badge variant="pro">Status Badge</Badge>
    </div>
  ),
};

export const SmallBadgeExample: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-3">
      <Badge size="small">Invited</Badge>
      <Badge size="small" variant="success">Invited</Badge>
      <Badge size="small" variant="warning">Invited</Badge>
      <Badge size="small" variant="danger">Invited</Badge>
      <Badge size="small" variant="neutral">Invited</Badge>
      <Badge size="small" variant="dark">Invited</Badge>
      <Badge size="small" variant="pro">Pro</Badge>
    </div>
  ),
};
