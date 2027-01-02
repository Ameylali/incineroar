import { fireEvent, render, screen } from '@testing-library/react';

import SpriteImage from './SpriteImage';

describe('SpriteImage', () => {
  it('shows a labelled placeholder without a sprite', () => {
    render(
      <SpriteImage src={null} title="Incineroar" width={40} height={40} />,
    );

    expect(screen.getByLabelText('Incineroar')).toBeInTheDocument();
    expect(screen.queryByAltText('Incineroar')).toBeNull();
  });

  it('shows the sprite', () => {
    render(
      <SpriteImage
        src="https://example.com/incineroar.png"
        title="Incineroar"
        width={40}
        height={40}
      />,
    );

    expect(screen.getByAltText('Incineroar')).toBeInTheDocument();
  });

  it('falls back to the placeholder when the sprite fails to load', () => {
    render(
      <SpriteImage
        src="https://example.com/missing.png"
        title="Incineroar"
        width={40}
        height={40}
      />,
    );

    fireEvent.error(screen.getByAltText('Incineroar'));

    expect(screen.queryByAltText('Incineroar')).toBeNull();
    expect(screen.getByLabelText('Incineroar')).toBeInTheDocument();
  });
});
