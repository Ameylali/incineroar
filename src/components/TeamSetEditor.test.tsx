import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

import { SetChanges } from '../services/pokemon/set-changes';
import SpeedService from '../services/pokemon/speed';
import { StatSystem } from '../types/api';
import TeamSetEditor, { TeamMember } from './TeamSetEditor';

jest.mock('../hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: () => ({ data: undefined }),
}));

const mockItemsRefetch = jest.fn();
let mockItems: { data?: string[]; isLoading?: boolean; isError?: boolean } = {};
jest.mock('../hooks/pokemon-queries', () => ({
  useAllItemsQuery: () => ({ refetch: mockItemsRefetch, ...mockItems }),
}));

const GARCHOMP: TeamMember = {
  key: '0-garchomp',
  name: 'garchomp',
  form: 'garchomp',
  set: {
    species: 'garchomp',
    item: 'Choice Scarf',
    ability: 'Rough Skin',
    nature: 'Jolly',
    evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 4, spe: 252 },
  },
  abilities: ['sand-veil', 'rough-skin'],
  readouts: [{ label: 'Speed', now: 253, was: 253 }],
};

const METAGROSS: TeamMember = {
  key: '1-metagross',
  name: 'metagross',
  form: 'metagross',
  set: {
    species: 'metagross',
    item: 'Metagrossite',
    ability: 'Clear Body',
    nature: 'Jolly',
    evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 4, spe: 252 },
  },
  abilities: ['clear-body', 'light-metal'],
  readouts: [
    { label: 'Speed', now: 134, was: 134 },
    { label: 'Mega', now: 178, was: 178 },
  ],
};

interface HarnessProps {
  members?: TeamMember[];
  statSystem?: StatSystem;
  initial?: Record<string, SetChanges>;
  saving?: boolean;
}

const onChange = jest.fn<void, [Record<string, SetChanges>]>();
const onSave = jest.fn();

// Keeps the changes, as SpeedTiers does
const Harness = ({
  members = [GARCHOMP, METAGROSS],
  statSystem = 'evs',
  initial = {},
  saving = false,
}: HarnessProps) => {
  const [changes, setChanges] = useState(initial);
  return (
    <TeamSetEditor
      members={members}
      changes={changes}
      service={new SpeedService(statSystem)}
      statSystem={statSystem}
      onChange={(next) => {
        onChange(next);
        setChanges(next);
      }}
      onSave={onSave}
      saving={saving}
    />
  );
};

const open = () =>
  fireEvent.click(screen.getByText('Try changes to your team'));

const input = (label: string) =>
  screen.getByLabelText(label, { selector: 'input' });

// The hidden accessibility list repeats option values, so pick the visible one
const choose = (select: string, option: string, search?: string) => {
  fireEvent.mouseDown(input(select));
  if (search) fireEvent.change(input(select), { target: { value: search } });
  const item = [
    ...document.querySelectorAll('.ant-select-item-option-content'),
  ].find((each) => each.textContent === option);
  fireEvent.click(item!);
};

const optionsOf = (select: string) => {
  fireEvent.mouseDown(input(select));
  return [
    ...document.querySelectorAll(
      '.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item',
    ),
  ].map((each) => each.textContent);
};

const lastChanges = () => onChange.mock.lastCall?.[0];

describe('TeamSetEditor', () => {
  beforeEach(() => {
    onChange.mockClear();
    onSave.mockClear();
    mockItems = { data: ['sitrus-berry', 'choice-scarf', 'iron-ball'] };
  });

  it('is collapsed until opened', () => {
    render(<Harness />);
    expect(screen.queryByLabelText('garchomp Speed EVs')).toBeNull();
    open();
    expect(input('garchomp Speed EVs')).toHaveValue('252');
    expect(input('garchomp Speed IV')).toHaveValue('31');
    expect(screen.getAllByText('Jolly (+Spe, −SpA)')).toHaveLength(2);
    expect(screen.getAllByText('Choice Scarf').length).toBeGreaterThan(0);
    expect(screen.getByText('Rough Skin')).toBeInTheDocument();
    expect(screen.getAllByText('508 of 510 EVs in all stats')).toHaveLength(2);
  });

  it("doesn't show for a team without Pokémon", () => {
    render(<Harness members={[]} />);
    expect(screen.queryByText('Try changes to your team')).toBeNull();
  });

  it('changes the Speed investment and IV', () => {
    render(<Harness />);
    open();
    fireEvent.change(input('garchomp Speed EVs'), { target: { value: '100' } });
    expect(lastChanges()).toEqual({ '0-garchomp': { evs: { spe: 100 } } });
    fireEvent.change(input('garchomp Speed IV'), { target: { value: '0' } });
    expect(lastChanges()).toEqual({
      '0-garchomp': { evs: { spe: 100 }, ivs: { spe: 0 } },
    });
    expect(screen.getByText('356 of 510 EVs in all stats')).toBeInTheDocument();
  });

  it('changes every stat, keeping the changes to the others', () => {
    render(<Harness />);
    open();
    expect(input('garchomp HP EVs')).toHaveValue('0');
    expect(input('garchomp Sp. Def EVs')).toHaveValue('4');

    fireEvent.change(input('garchomp Attack EVs'), { target: { value: '0' } });
    fireEvent.change(input('garchomp HP EVs'), { target: { value: '100' } });
    fireEvent.change(input('garchomp Attack IV'), { target: { value: '0' } });

    expect(lastChanges()).toEqual({
      '0-garchomp': { evs: { atk: 0, hp: 100 }, ivs: { atk: 0 } },
    });
    expect(screen.getByText('356 of 510 EVs in all stats')).toBeInTheDocument();
  });

  it('changes the Tera type, which Champions has none of', () => {
    const { unmount } = render(<Harness />);
    open();
    choose('garchomp Tera type', 'Stellar', 'stel');
    expect(lastChanges()).toEqual({ '0-garchomp': { teraType: 'Stellar' } });
    unmount();

    render(<Harness statSystem="sp" />);
    open();
    expect(screen.queryByLabelText('garchomp Tera type')).toBeNull();
  });

  it('moves the Speed investment with the slider, in steps of 4 EVs', () => {
    render(<Harness />);
    open();
    fireEvent.keyDown(screen.getByLabelText('garchomp Speed EVs slider'), {
      key: 'ArrowLeft',
      keyCode: 37,
    });
    expect(lastChanges()).toEqual({ '0-garchomp': { evs: { spe: 248 } } });
  });

  it('drops a change that gives the set back', () => {
    render(<Harness />);
    open();
    fireEvent.change(input('garchomp Speed EVs'), { target: { value: '100' } });
    fireEvent.change(input('garchomp Speed EVs'), { target: { value: '252' } });
    expect(lastChanges()).toEqual({});
  });

  it('warns when the set invests more than it can', () => {
    const set = {
      ...GARCHOMP.set,
      evs: { hp: 252, atk: 252, def: 0, spa: 0, spd: 4, spe: 0 },
    };
    render(<Harness members={[{ ...GARCHOMP, set }]} />);
    open();
    expect(screen.getByText('508 of 510 EVs in all stats')).toBeInTheDocument();
    fireEvent.change(input('garchomp Speed EVs'), { target: { value: '252' } });
    expect(
      screen.getByText('760 of 510 EVs in all stats, 250 over'),
    ).toBeInTheDocument();
  });

  it('groups the natures by what they do to Speed', () => {
    render(<Harness />);
    open();
    const options = optionsOf('garchomp nature');
    expect(options.slice(0, 6)).toEqual([
      'Raise Speed',
      'Timid (+Spe, −Atk)',
      'Hasty (+Spe, −Def)',
      'Jolly (+Spe, −SpA)',
      'Naive (+Spe, −SpD)',
      'Keep Speed',
    ]);
    choose('garchomp nature', 'Brave (+Atk, −Spe)', 'brave');
    expect(lastChanges()).toEqual({ '0-garchomp': { nature: 'Brave' } });
  });

  it('offers no item, its own, the Speed items, then every item', () => {
    render(<Harness />);
    open();
    expect(optionsOf('garchomp item')).toEqual([
      'No item',
      'Choice Scarf',
      'Change Speed',
      'Iron Ball',
      'All items',
      'Sitrus Berry',
    ]);
    choose('garchomp item', 'No item');
    expect(lastChanges()).toEqual({ '0-garchomp': { item: '' } });
    choose('garchomp item', 'Sitrus Berry', 'sitrus');
    expect(lastChanges()).toEqual({ '0-garchomp': { item: 'Sitrus Berry' } });
  });

  it('says when the items are loading, or failed to', () => {
    mockItems = { isLoading: true };
    const { unmount } = render(<Harness />);
    open();
    fireEvent.mouseDown(input('garchomp item'));
    fireEvent.change(input('garchomp item'), { target: { value: 'sitrus' } });
    expect(screen.getByText('Loading items…')).toBeInTheDocument();
    unmount();

    mockItems = { isError: true };
    render(<Harness />);
    open();
    fireEvent.mouseDown(input('garchomp item'));
    fireEvent.change(input('garchomp item'), { target: { value: 'sitrus' } });
    expect(screen.getByText("Couldn't load the items")).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(mockItemsRefetch).toHaveBeenCalled();
  });

  it('says when no item matches', () => {
    render(<Harness />);
    open();
    fireEvent.mouseDown(input('garchomp item'));
    fireEvent.change(input('garchomp item'), { target: { value: 'zzz' } });
    expect(screen.getByText('No item matches')).toBeInTheDocument();
  });

  it('offers the abilities it can have, its own as the set spells it', () => {
    render(<Harness />);
    open();
    expect(optionsOf('garchomp ability')).toEqual(['Rough Skin', 'Sand Veil']);
    choose('garchomp ability', 'Sand Veil');
    expect(lastChanges()).toEqual({ '0-garchomp': { ability: 'Sand Veil' } });
  });

  it('shows the Speeds, and what they were once edited', () => {
    const edited = {
      ...METAGROSS,
      readouts: [
        { label: 'Speed', now: 109, was: 134 },
        { label: 'Mega', now: 145, was: 178 },
      ],
    };
    render(
      <Harness
        members={[GARCHOMP, edited]}
        initial={{ '1-metagross': { nature: 'Brave' } }}
      />,
    );
    expect(screen.getByText('1 edited')).toBeInTheDocument();
    open();
    expect(screen.queryByText('(was 253)')).toBeNull();
    expect(screen.getByText('(was 134)')).toBeInTheDocument();
    expect(screen.getByText('(was 178)')).toBeInTheDocument();
    expect(screen.getByText('Brave (+Atk, −Spe)')).toBeInTheDocument();
  });

  it('resets one Pokémon, or all of them', () => {
    render(
      <Harness
        initial={{
          '0-garchomp': { item: '' },
          '1-metagross': { nature: 'Brave' },
        }}
      />,
    );
    open();
    expect(screen.getByLabelText('Reset garchomp')).toBeEnabled();
    fireEvent.click(screen.getByLabelText('Reset garchomp'));
    expect(lastChanges()).toEqual({ '1-metagross': { nature: 'Brave' } });
    expect(screen.getByLabelText('Reset garchomp')).toBeDisabled();
    fireEvent.click(screen.getByText('Reset all'));
    expect(lastChanges()).toEqual({});
    expect(screen.getByText('Reset all').closest('button')).toBeDisabled();
  });

  it('invests stat points, without IVs, in the stat point system', () => {
    const set = {
      ...GARCHOMP.set,
      evs: { hp: 2, atk: 32, def: 0, spa: 0, spd: 0, spe: 32 },
    };
    render(<Harness members={[{ ...GARCHOMP, set }]} statSystem="sp" />);
    open();
    expect(input('garchomp Speed SP')).toHaveValue('32');
    expect(screen.queryByLabelText('garchomp Speed IV')).toBeNull();
    expect(screen.getByText('66 of 66 SP in all stats')).toBeInTheDocument();
    expect(input('garchomp Speed SP')).toHaveAttribute('aria-valuemax', '32');
    fireEvent.change(input('garchomp Speed SP'), { target: { value: '20' } });
    expect(lastChanges()).toEqual({ '0-garchomp': { evs: { spe: 20 } } });
  });

  describe('updating the team', () => {
    const updateButton = () =>
      screen.getByText('Update team').closest('button');

    it('saves the changes once you confirm', () => {
      render(<Harness />);
      open();
      expect(updateButton()).toBeDisabled();
      choose('garchomp nature', 'Brave (+Atk, −Spe)', 'brave');

      fireEvent.click(updateButton()!);
      expect(screen.getByText('Update the team?')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText('Save version'));

      expect(onSave).toHaveBeenCalledTimes(1);
    });

    it("shows it is saving, and can't be reset meanwhile", () => {
      render(<Harness initial={{ '0-garchomp': { item: '' } }} saving />);
      open();

      expect(updateButton()).toHaveClass('ant-btn-loading');
      expect(screen.getByText('Reset all').closest('button')).toBeDisabled();
    });
  });
});
