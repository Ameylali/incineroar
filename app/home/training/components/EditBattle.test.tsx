import { fireEvent, render, screen, within } from '@testing-library/react';

import { DeepRequired } from '@/src/types';
import { Battle } from '@/src/types/api';
import { EditBattleFormData } from '@/src/types/form';
import { itShouldContainFormItems } from '@/src/utils/jest';
import { QueryClientWrap } from '@/src/utils/jest-ui';
import {
  itemClient,
  moveClient,
  pokemonClient,
} from '@/src/utils/query-clients';

import EditBattle from './EditBattle';

jest.mock('@razr/formdata', () => ({
  encode: jest.fn(),
}));

jest.mock('../actions', () => ({
  editBattle: jest.fn(),
}));

const battle: Battle = {
  id: '',
  name: '',
  notes: '',
  turns: [
    {
      index: 0,
      actions: [
        {
          index: 0,
          user: '',
          type: 'effect',
          name: '',
          targets: [],
        },
      ],
    },
  ],
  createdAt: '',
};

const Component = ({
  isQuickEdit = false,
  result,
}: {
  isQuickEdit?: boolean;
  result?: Battle['result'];
}) => {
  return (
    <QueryClientWrap>
      <EditBattle
        battle={{ ...battle, result }}
        teams={[]}
        onCancel={() => {}}
        trainingId=""
        onSuccess={() => {}}
        isQuickEdit={isQuickEdit}
      />
    </QueryClientWrap>
  );
};

describe('EditBattle', () => {
  const formData: DeepRequired<EditBattleFormData> = {
    id: '',
    name: 'notes',
    season: 0,
    format: '',
    result: 'win',
    notes: '',
    teamId: '',
    trainingId: '',
    turns: [
      {
        index: 0,
        actions: [
          {
            index: 0,
            player: 'p1',
            user: '',
            type: 'effect',
            name: '',
            targets: [],
          },
        ],
      },
    ],
  };

  beforeEach(() => {
    jest
      .spyOn(pokemonClient, 'listPokemons')
      .mockResolvedValue({ results: [], count: 0, next: '', previous: '' });
    jest
      .spyOn(moveClient, 'listMoves')
      .mockResolvedValue({ results: [], count: 0, next: '', previous: '' });
    jest
      .spyOn(itemClient, 'listItems')
      .mockResolvedValue({ results: [], count: 0, next: '', previous: '' });
    jest
      .spyOn(pokemonClient, 'listAbilities')
      .mockResolvedValue({ results: [], count: 0, next: '', previous: '' });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  itShouldContainFormItems({
    formData,
    formName: 'editBattle',
    component: <Component />,
  });

  itShouldContainFormItems({
    formData,
    formName: 'editBattle',
    component: <Component isQuickEdit={true} />,
  });

  it('shows a stored "loose" result as a loss', () => {
    render(<Component result="loose" />);

    expect(screen.getByTitle('loss')).toBeInTheDocument();
  });

  // A tab list may only contain tabs, so screen readers can count its turns
  it('adds turns from a button outside the tab list', () => {
    const { container } = render(<Component />);
    const tablist = container.querySelector<HTMLElement>('[role="tablist"]')!;

    expect(within(tablist).queryAllByLabelText(/add/i)).toHaveLength(0);

    fireEvent.click(screen.getByLabelText('Add turn'));

    expect(within(tablist).getByText('Turn 2')).toBeInTheDocument();
  });
});
