import { render } from '@testing-library/react';
import { ConfigProvider } from 'antd';

import { theme } from '../utils/theme';
import ResultsBar from './ResultsBar';

describe('ResultsBar', () => {
  it('draws results without an outcome last, in the neutral color', () => {
    const { container } = render(
      <ConfigProvider theme={theme}>
        <ResultsBar
          results={[
            { result: 'unknown', count: 1 },
            { result: 'win', count: 3 },
          ]}
        />
      </ConfigProvider>,
    );

    const segments = [
      ...container.querySelectorAll<HTMLDivElement>('div[title]'),
    ];
    expect(segments.map(({ title }) => title)).toEqual([
      'win: 3',
      'unknown: 1',
    ]);
    expect(segments[1].style.backgroundColor).toBe('rgb(217, 217, 217)');
  });
});
