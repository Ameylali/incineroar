import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from 'antd';

import { DeepRequired } from '@/src/types';
import { Battle, Team } from '@/src/types/api';
import { EditBattleFormData } from '@/src/types/form';
import { itShouldContainFormItems } from '@/src/utils/jest';
import { QueryClientWrap } from '@/src/utils/jest-ui';
import {
  itemClient,
  moveClient,
  pokemonClient,
} from '@/src/utils/query-clients';

import { editBattle } from '../actions';
import EditBattle from './EditBattle';

jest.mock('@razr/formdata', () => ({
  encode: jest.fn(),
}));

jest.mock('../actions', () => ({
  editBattle: jest.fn(),
}));

jest.mock('../../../../src/hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: () => ({ data: undefined }),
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

const team = (name: string, version: number): Team => ({
  id: name.toLowerCase(),
  name,
  data: '',
  season: 2026,
  format: '',
  tags: [],
  description: '',
  parsedTeam: [],
  statSystem: 'evs',
  createdAt: '',
  version,
});

// The hidden accessibility list repeats option values, so pick the visible one
const choose = (select: string, option: string) => {
  fireEvent.mouseDown(screen.getByLabelText(select, { selector: 'input' }));
  const item = [
    ...document.querySelectorAll('.ant-select-item-option-content'),
  ].find((each) => each.textContent === option);
  fireEvent.click(item!);
};

const Component = ({
  isQuickEdit = false,
  result,
  teams = [],
  ...battleData
}: {
  isQuickEdit?: boolean;
  result?: Battle['result'];
  teams?: Team[];
} & Partial<Pick<Battle, 'team' | 'teamVersion' | 'turns' | 'notes'>>) => {
  return (
    <QueryClientWrap>
      <App>
        <EditBattle
          battle={{ ...battle, ...battleData, result }}
          teams={teams}
          onCancel={() => {}}
          trainingId=""
          onSuccess={() => {}}
          isQuickEdit={isQuickEdit}
        />
      </App>
    </QueryClientWrap>
  );
};

const flareBlitz: Battle['turns'] = [
  {
    index: 0,
    actions: [
      {
        index: 0,
        player: 'p1',
        user: 'p1:Incineroar',
        type: 'move',
        name: 'Flare Blitz',
        targets: ['p2:Flutter Mane'],
      },
      {
        index: 1,
        player: 'p2',
        user: 'p2:Flutter Mane',
        type: 'effect',
        name: 'Protosynthesis',
        targets: [],
      },
    ],
  },
];

const notes = () =>
  screen.getByPlaceholderText<HTMLTextAreaElement>('Notes').value;

describe('EditBattle', () => {
  const formData: DeepRequired<EditBattleFormData> = {
    id: '',
    name: 'notes',
    season: 0,
    format: '',
    result: 'win',
    notes: '',
    teamId: '',
    teamVersion: 1,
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

  it("offers the team's versions, and a new team's current one", () => {
    const teams = [team('Sun', 3), team('Rain', 2)];
    render(<Component teams={teams} team={teams[0]} />);

    // battles saved before team versions were played with the first one
    expect(screen.getByTitle('v1')).toBeInTheDocument();
    fireEvent.mouseDown(
      screen.getByLabelText('team version select', { selector: 'input' }),
    );
    expect(
      [...document.querySelectorAll('.ant-select-item-option-content')].map(
        (option) => option.textContent,
      ),
    ).toEqual(['v3 (current)', 'v2', 'v1']);

    choose('teams select', 'Rain');

    expect(screen.getByTitle('v2 (current)')).toBeInTheDocument();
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

  describe('damage calculator', () => {
    it("opens above the notes with the form's turns", async () => {
      render(<Component turns={flareBlitz} />);

      const panel = screen.getByText('Damage calculator');
      expect(
        panel.compareDocumentPosition(screen.getByPlaceholderText('Notes')) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      fireEvent.click(panel);

      expect(
        await screen.findByText('Incineroar → Flutter Mane'),
      ).toBeInTheDocument();
    });

    it('adds a result to the notes as a list item, without saving', async () => {
      render(<Component turns={flareBlitz} notes="Lost the speed tie" />);
      fireEvent.click(screen.getByText('Damage calculator'));

      fireEvent.click(await screen.findByLabelText('Add Flare Blitz to notes'));

      expect(notes()).toMatch(
        /^Lost the speed tie\n- .*Incineroar Flare Blitz vs\. .*Flutter Mane/,
      );
      expect(editBattle).not.toHaveBeenCalled();
    });

    it('calcs a move of the turns being edited', async () => {
      render(<Component turns={flareBlitz} />);

      expect(
        screen.queryByLabelText('Calc Protosynthesis from Flutter Mane'),
      ).toBeNull();
      fireEvent.click(
        screen.getByLabelText('Calc Flare Blitz from Incineroar'),
      );

      expect(await screen.findByText('This move')).toBeInTheDocument();
    });

    it('keeps Enter in its inputs from saving the battle', async () => {
      render(<Component turns={flareBlitz} />);
      fireEvent.click(screen.getByText('Damage calculator'));
      await screen.findByText('Incineroar → Flutter Mane');
      for (const build of screen.getAllByText('Build')) fireEvent.click(build);

      const evs = screen.getByLabelText('Your Atk EVs');
      expect(fireEvent.keyDown(evs, { key: 'Enter' })).toBe(false);
      expect(
        fireEvent.keyDown(screen.getByPlaceholderText('Name'), {
          key: 'Enter',
        }),
      ).toBe(true);
    });
  });
});
