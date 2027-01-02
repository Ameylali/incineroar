import { ReloadOutlined } from '@ant-design/icons';
import { Alert, Button, Skeleton } from 'antd';
import dynamic from 'next/dynamic';
import { Component, ReactNode } from 'react';

import type { DamageCalculatorProps } from './types';

// The calculator's data is large, so pages load it when they show it
const load = () => import('./DamageCalculator');

/** Starts loading the calculator, e.g. when the user hovers what opens it */
export const preloadDamageCalculator = () => {
  load().catch(() => undefined);
};

const LazyDamageCalculator = dynamic(load, {
  loading: () => <Skeleton active paragraph={{ rows: 8 }} />,
});

interface BoundaryState {
  failed: boolean;
}

/** A failed import stays failed, so it offers to reload the page */
export class CalculatorErrorBoundary extends Component<
  { children: ReactNode },
  BoundaryState
> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Alert
        type="error"
        showIcon
        message="Couldn't load the damage calculator"
        action={
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => window.location.reload()}
          >
            Reload
          </Button>
        }
      />
    );
  }
}

const DamageCalculator = (props: DamageCalculatorProps) => (
  <CalculatorErrorBoundary>
    <LazyDamageCalculator {...props} />
  </CalculatorErrorBoundary>
);

export default DamageCalculator;
export * from './types';
