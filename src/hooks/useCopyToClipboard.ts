import { App } from 'antd';
import { useCallback } from 'react';

const useCopyToClipboard = () => {
  const { message } = App.useApp();

  return useCallback(
    async (text: string, successMessage: string) => {
      try {
        // navigator.clipboard is undefined outside secure contexts
        await navigator.clipboard.writeText(text);
        void message.success(successMessage);
        return true;
      } catch {
        void message.error('Could not copy to the clipboard');
        return false;
      }
    },
    [message],
  );
};

export default useCopyToClipboard;
