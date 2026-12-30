import { fireEvent, render, screen } from '@testing-library/react';
import { App } from 'antd';

import { Training } from '@/src/types/api';
import { ImportBattlesFormData } from '@/src/types/form';
import { itShouldContainFormItems } from '@/src/utils/jest';
import { QueryClientWrap } from '@/src/utils/jest-ui';

import { importBattles } from '../actions';
import { ImportBattlesModal } from './ImportBattle';

jest.mock('@razr/formdata', () => ({
  encode: jest.fn(),
}));

jest.mock('../actions', () => ({
  importBattles: jest.fn(),
}));

const training: Training = {
  id: '',
  name: '',
  createdAt: '',
  description: '',
  isDefault: false,
  battles: [],
};

const Component = () => {
  return (
    <ImportBattlesModal
      isOpen={true}
      closeModal={() => {}}
      training={training}
    />
  );
};

describe('ImportBattle', () => {
  const formData: ImportBattlesFormData = {
    source: 'showdown-sim-protocol',
    trainingId: '',
    battles: [],
  };

  itShouldContainFormItems({
    formData,
    formName: 'importBattles',
    component: (
      <QueryClientWrap>
        <Component />
      </QueryClientWrap>
    ),
  });

  it('reports a file that is not a replay instead of importing it', async () => {
    render(
      <App>
        <QueryClientWrap>
          <Component />
        </QueryClientWrap>
      </App>,
    );
    const file = new File(['<p>Notes</p>'], 'notes.html', {
      type: 'text/html',
    });

    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await screen.findByText('notes.html');
    fireEvent.click(screen.getByText('Import'));

    expect(
      await screen.findByText('notes.html is not a Showdown replay'),
    ).toBeInTheDocument();
    expect(importBattles).not.toHaveBeenCalled();
  });

  // A required Select also puts aria-required on its wrapper, which has no role
  it('prefills the only source instead of marking it required', async () => {
    render(
      <App>
        <QueryClientWrap>
          <Component />
        </QueryClientWrap>
      </App>,
    );

    expect(await screen.findByTitle('Showdown')).toBeInTheDocument();
    expect(document.querySelector('[aria-required]')).toBeNull();
  });
});
