import { act, renderHook } from '@testing-library/react';

import { usePagination } from './usePagination';

describe('usePagination', () => {
  it('starts on the first page', () => {
    const { result } = renderHook(() => usePagination(25));

    expect(result.current.paginationParams).toEqual({ limit: 25, offset: 0 });
  });

  it('turns table page changes into an offset', () => {
    const { result } = renderHook(() => usePagination());

    act(() =>
      result.current.handleTableChange?.({ current: 3, pageSize: 20 }, {}, [], {
        action: 'paginate',
        currentDataSource: [],
      }),
    );

    expect(result.current.paginationParams).toEqual({ limit: 20, offset: 40 });
    expect(result.current.paginationProps).toMatchObject({
      current: 3,
      pageSize: 20,
    });
  });
});
