import { render, screen } from '@testing-library/react';

import Welcome from './Welcome';

describe('Welcome', () => {
  it('links to sign in only when asked', () => {
    const { rerender } = render(<Welcome />);
    expect(screen.queryByText('Enter')).toBeNull();

    rerender(<Welcome showEnter />);
    expect(screen.getByText('Enter').closest('a')).toHaveAttribute(
      'href',
      '/auth',
    );
  });
});
