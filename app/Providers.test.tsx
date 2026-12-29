import { CheckOutlined } from '@ant-design/icons';
import { render } from '@testing-library/react';
import { Alert } from 'antd';

import Providers from './Providers';

// The app's icon package and the older one inside antd both write this element
// whenever one of their icons mounts.
const iconStyles = () =>
  document.head.querySelector('style[rc-util-key="@ant-design-icons"]')
    ?.textContent;

// Outside the layer, `.anticon { color: inherit }` overrides the status colors
// that antd gives its icons.
describe('Providers', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
  });

  it("puts the app's icon styles in the antd layer", () => {
    render(
      <Providers>
        <CheckOutlined />
      </Providers>,
    );

    expect(iconStyles()).toMatch(/^@layer antd\b/);
  });

  it("puts the styles of antd's own icons in the antd layer", () => {
    render(
      <Providers>
        <Alert type="error" message="Failed" showIcon />
      </Providers>,
    );

    expect(iconStyles()).toMatch(/^@layer antd\b/);
  });
});
