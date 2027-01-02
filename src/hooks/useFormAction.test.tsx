import { act, renderHook, waitFor } from '@testing-library/react';

import { FormActionState } from '../types/form';
import { OptimisticUpdate } from '../utils/optimistic-update';
import useFormAction from './useFormAction';

jest.mock('@razr/formdata', () => ({ encode: () => new FormData() }));
jest.mock('antd/es/form/Form', () => ({
  useForm: () => [{ setFields: jest.fn() }],
}));

type Values = { name: string };

describe('optimistic form actions', () => {
  it.each([true, false])(
    'settles optimistic changes after server success=%s',
    async (success) => {
      let resolve!: (state: FormActionState<Values>) => void;
      const response = new Promise<FormActionState<Values>>((done) => {
        resolve = done;
      });
      const action = jest.fn(() => response);
      const settle = jest.fn().mockResolvedValue(undefined);
      const update: OptimisticUpdate = { patch: jest.fn(), settle };
      const optimistic = jest.fn(() => Promise.resolve(update));
      const { result } = renderHook(() =>
        useFormAction<Values>(
          { success: false, data: { name: '' } },
          action,
          optimistic,
        ),
      );
      act(() => result.current.onFinish({ name: 'Submitted' }));
      await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
      expect(optimistic).toHaveBeenCalledWith({ name: 'Submitted' });
      expect(result.current.isPending).toBe(true);
      expect(settle).not.toHaveBeenCalled();
      await act(async () => {
        resolve(
          success
            ? { success: true }
            : {
                success: false,
                data: { name: 'Submitted' },
                errors: { name: { errors: ['Invalid'] } },
              },
        );
        await response;
      });
      expect(settle).toHaveBeenCalledWith(success);
      expect(result.current.state.success).toBe(success);
      expect(result.current.isPending).toBe(false);
    },
  );
});
