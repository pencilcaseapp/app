import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from './badge';

describe('Badge', () => {
  it('renders its content', () => {
    const { getByText } = render(<Badge>Status Badge</Badge>);

    expect(getByText('Status Badge')).toBeInTheDocument();
  });

  const variants = [
    { variant: 'info', bg: 'bg-pca-blue-300' },
    { variant: 'success', bg: 'bg-pca-green-300' },
    { variant: 'warning', bg: 'bg-pca-orange-300' },
    { variant: 'danger', bg: 'bg-pca-red-300' },
    { variant: 'neutral', bg: 'bg-pca-grey-200' },
    { variant: 'dark', bg: 'bg-pca-grey-900' },
    { variant: 'pro', bg: 'bg-pca-yellow-500' },
  ] as const;

  it.each(variants)('variant $variant — applies the correct background class', ({ variant, bg }) => {
    const { container } = render(<Badge variant={variant}>Title</Badge>);

    expect(container.firstChild).toHaveClass(bg);
  });

  it.each(variants)('variant $variant — matches snapshot', ({ variant }) => {
    const { container } = render(<Badge variant={variant}>Title</Badge>);

    expect(container).toMatchSnapshot();
  });

  it('size small — drops the vertical padding', () => {
    const { container } = render(<Badge size="small">Invited</Badge>);

    expect(container.firstChild).toHaveClass('px-2');
    expect(container.firstChild).not.toHaveClass('py-1');
  });

  it('size small — matches snapshot', () => {
    const { container } = render(<Badge size="small">Invited</Badge>);

    expect(container).toMatchSnapshot();
  });
});
