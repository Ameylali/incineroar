import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';

import useCopyToClipboard from './useCopyToClipboard';

const writeText = jest.fn();

const CopyButton = ({ text }: { text: string }) => {
  const copy = useCopyToClipboard();
  return <button onClick={() => void copy(text, 'Copied!')}>Copy</button>;
};

const renderButton = (text = 'Incineroar @ Sitrus Berry') =>
  render(
    <App>
      <CopyButton text={text} />
    </App>,
  );

describe('useCopyToClipboard', () => {
  beforeEach(() => {
    writeText.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
  });

  it('copies the text and confirms it', async () => {
    writeText.mockResolvedValue(undefined);
    renderButton();

    fireEvent.click(screen.getByText('Copy'));

    expect(await screen.findByText('Copied!')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('Incineroar @ Sitrus Berry');
  });

  it('reports when the browser refuses to copy', async () => {
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    renderButton();

    fireEvent.click(screen.getByText('Copy'));

    expect(
      await screen.findByText('Could not copy to the clipboard'),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Copied!')).toBeNull());
  });

  it('reports when the clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    renderButton();

    fireEvent.click(screen.getByText('Copy'));

    expect(
      await screen.findByText('Could not copy to the clipboard'),
    ).toBeInTheDocument();
  });
});
