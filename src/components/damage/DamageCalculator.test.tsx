import { fireEvent, render, screen, within } from '@testing-library/react';

import {
  CalcField,
  CalcPokemon,
  DamageServiceFactory,
} from '../../services/pokemon/damage';
import { SpreadHelperFactory } from '../../services/pokemon/spread-helper';
import { combinedLine } from './CombinedDamage';
import DamageCalculator, { prepare } from './DamageCalculator';
import { fieldSummary } from './FieldPanel';
import { CalcOption, CalcScenario, DamageCalculatorProps } from './types';

jest.mock('../../hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: () => ({ data: undefined }),
}));

const service = DamageServiceFactory.forStatSystem('evs');
const DOUBLES: CalcField = {
  doubles: true,
  attackerSide: {},
  defenderSide: {},
};

const INCINEROAR: CalcOption = {
  key: 'incineroar',
  name: 'Incineroar',
  set: {
    species: 'Incineroar',
    nature: 'Adamant',
    ability: 'Intimidate',
    item: 'Safety Goggles',
    evs: { hp: 252, atk: 252, spd: 4 },
    teraType: 'Ghost',
    moves: ['Fake Out', 'Flare Blitz', 'Knock Off', 'Parting Shot'],
  },
  sources: { spread: 'team', item: 'team' },
  moveSources: ['team', 'team', 'team', 'team'],
};
const RILLABOOM: CalcOption = {
  key: 'rillaboom',
  name: 'Rillaboom',
  set: {
    species: 'Rillaboom',
    nature: 'Adamant',
    ability: 'Grassy Surge',
    item: 'Assault Vest',
    evs: { hp: 252, atk: 252, spd: 4 },
    moves: ['Fake Out', 'Wood Hammer', 'Grassy Glide', 'U-turn'],
  },
};
const FLUTTER_MANE: CalcOption = {
  key: 'flutter',
  name: 'Flutter Mane',
  set: {
    species: 'Flutter Mane',
    ability: 'Protosynthesis',
    spread: 'auto',
    moves: ['Moonblast', 'Shadow Ball', 'Protect'],
  },
  sources: { item: 'revealed' },
  moveSources: ['revealed', 'revealed', 'revealed'],
};
const URSHIFU: CalcOption = {
  key: 'urshifu',
  name: 'Urshifu',
  set: {
    species: 'Urshifu-Rapid-Strike',
    spread: 'auto',
    moves: ['Surging Strikes', 'Close Combat'],
  },
};

const OPTIONS = {
  mine: [INCINEROAR, RILLABOOM],
  theirs: [FLUTTER_MANE, URSHIFU],
};

const onAddToNotes = jest.fn();

const renderCalculator = (props: Partial<DamageCalculatorProps> = {}) =>
  render(
    <DamageCalculator
      statSystem="evs"
      options={OPTIONS}
      onAddToNotes={onAddToNotes}
      {...props}
    />,
  );

const hit = (
  attacker: CalcOption,
  defender: CalcOption,
  move: string,
  changes: {
    attacker?: Partial<CalcPokemon>;
    defender?: Partial<CalcPokemon>;
  } = {},
  field: CalcField = DOUBLES,
  crit = false,
) =>
  service.calculate(
    { ...prepare(attacker, service), ...changes.attacker },
    { ...prepare(defender, service), ...changes.defender },
    move,
    field,
    { crit },
  )!;

const results = (title: string) =>
  screen.getByText(title).closest('.ant-card') as HTMLElement;

const choose = (select: string, option: string, search?: string) => {
  const input = screen.getByLabelText(select, { selector: 'input' });
  fireEvent.mouseDown(input);
  if (search) fireEvent.change(input, { target: { value: search } });
  const item = [
    ...document.querySelectorAll('.ant-select-item-option-content'),
  ].find((each) => each.textContent === option);
  fireEvent.click(item!);
};

// Each panel's editor is behind its build summary
const openBuilds = () => {
  for (const build of screen.getAllByText('Build')) fireEvent.click(build);
};

beforeEach(() => {
  onAddToNotes.mockClear();
});

describe('DamageCalculator', () => {
  it('calculates both ways between the first Pokémon of each side', () => {
    renderCalculator();

    const mine = results('Incineroar → Flutter Mane');
    expect(
      within(mine).getByText(hit(INCINEROAR, FLUTTER_MANE, 'Flare Blitz').desc),
    ).toBeInTheDocument();
    expect(
      within(mine).getByText(hit(INCINEROAR, FLUTTER_MANE, 'Knock Off').desc),
    ).toBeInTheDocument();
    // a Ghost takes nothing from Fake Out
    expect(within(mine).getByText('No damage')).toBeInTheDocument();
    expect(within(mine).queryByText('Parting Shot')).not.toBeInTheDocument();

    const theirs = results('Flutter Mane → Incineroar');
    expect(
      within(theirs).getByText(hit(FLUTTER_MANE, INCINEROAR, 'Moonblast').desc),
    ).toBeInTheDocument();
    expect(within(theirs).queryByText('Protect')).not.toBeInTheDocument();
    expect(
      within(theirs).getAllByRole('img', { hidden: true })[0],
    ).toHaveAttribute(
      'aria-label',
      expect.stringMatching(/^Leaves \d+–\d+% HP$/),
    );
  });

  it('shows where the build came from until the user changes it', () => {
    renderCalculator();
    openBuilds();
    const label = (text: string) =>
      screen.queryAllByText(
        (_, node) => node?.tagName === 'SPAN' && node.textContent === text,
      );
    expect(label('ItemTeam')).toHaveLength(1);
    expect(label('ItemRevealed')).toHaveLength(1);

    choose('Your item', 'Sitrus Berry', 'sitrus');

    expect(label('ItemTeam')).toHaveLength(0);
    expect(label('ItemRevealed')).toHaveLength(1);
    expect(screen.getByText(/· Sitrus Berry ·/)).toBeInTheDocument();
  });

  it("calls the automatic spread the best case in yours, the worst in a rival's", () => {
    renderCalculator({
      options: { mine: [{ ...URSHIFU, key: 'mine' }], theirs: [FLUTTER_MANE] },
    });
    expect(screen.getByText(/^· Best case/)).toBeInTheDocument();
    expect(screen.getByText(/^· Worst case/)).toBeInTheDocument();

    openBuilds();
    const spreads = [
      ...document.querySelectorAll('.ant-select-selection-item'),
    ].map((each) => each.textContent);
    expect(spreads).toEqual(
      expect.arrayContaining(['Best case', 'Worst case']),
    );
  });

  it('calculates with the Pokémon picked from the roster or any Pokémon', () => {
    renderCalculator();

    choose('Your Pokémon', 'Rillaboom');
    expect(
      screen.getByText(hit(RILLABOOM, FLUTTER_MANE, 'Wood Hammer').desc),
    ).toBeInTheDocument();

    choose('Their Pokémon', 'Amoonguss', 'amoong');
    expect(screen.getByText('Rillaboom → Amoonguss')).toBeInTheDocument();
    const amoonguss: CalcOption = {
      key: 'any',
      name: 'Amoonguss',
      set: { species: 'Amoonguss', spread: 'auto' },
    };
    expect(
      screen.getByText(hit(RILLABOOM, amoonguss, 'Wood Hammer').desc),
    ).toBeInTheDocument();
  });

  it('recalculates with an edited spread, and resets it', () => {
    renderCalculator();
    openBuilds();

    fireEvent.change(screen.getByLabelText('Your Atk EVs'), {
      target: { value: '0' },
    });

    const edited = hit(INCINEROAR, FLUTTER_MANE, 'Flare Blitz', {
      attacker: { evs: { hp: 252, atk: 0, spd: 4 } },
    });
    expect(screen.getByText(edited.desc)).toBeInTheDocument();
    expect(screen.getByText('256 of 510 EVs')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Reset your Pokémon'));
    expect(
      screen.getByText(hit(INCINEROAR, FLUTTER_MANE, 'Flare Blitz').desc),
    ).toBeInTheDocument();
  });

  it('edits a preset into a custom spread', () => {
    renderCalculator();
    openBuilds();

    choose('Their spread', 'Max special attack');
    fireEvent.change(screen.getByLabelText('Their HP EVs'), {
      target: { value: '100' },
    });

    const { evs, nature } = service.presetSpread(
      'special-attack',
      FLUTTER_MANE.set,
    );
    expect(
      screen.getByText(
        hit(FLUTTER_MANE, INCINEROAR, 'Moonblast', {
          attacker: { spread: undefined, evs: { ...evs, hp: 100 }, nature },
        }).desc,
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Custom/).length).toBeGreaterThan(0);
  });

  it('opens a move as it was used: its state, field and crit', () => {
    const scenario: CalcScenario = {
      id: 'turn-3',
      attackerSide: 'theirs',
      attacker: 'urshifu',
      defender: 'rillaboom',
      move: 'wickedblow',
      attackerState: { boosts: { atk: 1 }, terastallized: false },
      defenderState: { hpPercent: 60, status: 'brn' },
      field: {
        doubles: true,
        weather: 'Rain',
        attackerSide: {},
        defenderSide: { reflect: true },
      },
      crit: true,
    };
    renderCalculator({ scenario });

    const theirs = results('Urshifu → Rillaboom');
    expect(within(theirs).getByText('This move')).toBeInTheDocument();
    const expected = hit(
      URSHIFU,
      RILLABOOM,
      'Wicked Blow',
      {
        attacker: { boosts: { atk: 1 }, terastallized: false },
        defender: { hpPercent: 60, status: 'brn' },
      },
      {
        doubles: true,
        weather: 'Rain',
        attackerSide: {},
        defenderSide: { reflect: true },
      },
      true,
    );
    expect(within(theirs).getByText(expected.desc)).toBeInTheDocument();
    expect(expected.desc).toContain('+1');
    expect(within(theirs).getByLabelText('Wicked Blow crits')).toBeChecked();
    expect(
      screen.getByText(/Doubles · Rain · Reflect \(your side\)/),
    ).toBeInTheDocument();
  });

  it('lists a status move only when it is the move opened', () => {
    renderCalculator({
      scenario: {
        id: 'turn-1',
        attackerSide: 'mine',
        attacker: 'incineroar',
        defender: 'flutter',
        move: 'partingshot',
      },
    });

    const mine = results('Incineroar → Flutter Mane');
    expect(within(mine).getByText('Parting Shot')).toBeInTheDocument();
    expect(within(mine).getByText('This move')).toBeInTheDocument();
    expect(
      within(mine).getByText('A status move: it does no damage'),
    ).toBeInTheDocument();
    expect(within(mine).queryByLabelText('Parting Shot crits')).toBeNull();
    expect(
      within(results('Flutter Mane → Incineroar')).queryByText('Protect'),
    ).toBeNull();
  });

  it('applies the field to both directions', () => {
    renderCalculator();
    fireEvent.click(screen.getByText('Field'));

    choose('Weather', 'Sun');
    fireEvent.click(screen.getByLabelText('Reflect on their side'));

    expect(
      screen.getByText(
        hit(
          INCINEROAR,
          FLUTTER_MANE,
          'Flare Blitz',
          {},
          {
            doubles: true,
            weather: 'Sun',
            attackerSide: {},
            defenderSide: { reflect: true },
          },
        ).desc,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        hit(
          FLUTTER_MANE,
          INCINEROAR,
          'Moonblast',
          {},
          {
            doubles: true,
            weather: 'Sun',
            attackerSide: { reflect: true },
            defenderSide: {},
          },
        ).desc,
      ),
    ).toBeInTheDocument();
  });

  it('calculates a crit when asked', () => {
    renderCalculator();

    fireEvent.click(screen.getByLabelText('Flare Blitz crits'));

    expect(
      screen.getByText(
        hit(INCINEROAR, FLUTTER_MANE, 'Flare Blitz', {}, DOUBLES, true).desc,
      ),
    ).toBeInTheDocument();
  });

  it('adds a result to the notes', () => {
    renderCalculator();

    fireEvent.click(screen.getByLabelText('Add Flare Blitz to notes'));

    expect(onAddToNotes).toHaveBeenCalledWith(
      hit(INCINEROAR, FLUTTER_MANE, 'Flare Blitz').desc,
    );
  });

  it('has no notes buttons without notes to add to', () => {
    renderCalculator({ onAddToNotes: undefined });

    expect(
      screen.queryByLabelText('Add Flare Blitz to notes'),
    ).not.toBeInTheDocument();
  });

  it("says when it doesn't know a Pokémon or a move", () => {
    renderCalculator({
      options: {
        mine: [
          {
            ...INCINEROAR,
            set: { ...INCINEROAR.set, moves: ['Flare Blitz', 'Made Up Move'] },
          },
        ],
        theirs: [
          { key: 'x', name: 'Missingno', set: { species: 'Missingno' } },
        ],
      },
    });

    expect(
      screen.getByText("The calculator doesn't know Missingno in this format"),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("The calculator doesn't know one of these Pokémon"),
    ).toHaveLength(2);

    choose('Their Pokémon', 'Amoonguss', 'amoong');
    expect(
      screen.getByText("The calculator doesn't know Made Up Move"),
    ).toBeInTheDocument();
  });

  it('starts empty when it knows no Pokémon', () => {
    renderCalculator({ options: { mine: [], theirs: [] } });

    expect(
      screen.getByText(
        'No known Pokémon yet: pick any Pokémon to calculate with',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Pick your Pokémon')).toBeInTheDocument();
    expect(screen.getAllByText('Pick both Pokémon')).toHaveLength(2);
  });

  it('says when a Pokémon has no damaging moves', () => {
    renderCalculator({
      options: {
        mine: [
          {
            ...INCINEROAR,
            set: { ...INCINEROAR.set, moves: ['Parting Shot'] },
          },
        ],
        theirs: [FLUTTER_MANE],
      },
    });

    expect(
      screen.getByText('Incineroar has no damaging moves'),
    ).toBeInTheDocument();
  });

  it('applies a spread from the spread helper', () => {
    renderCalculator();

    fireEvent.click(screen.getByLabelText('Spread helper for Moonblast'));
    expect(screen.getByText('Spreads for Moonblast')).toBeInTheDocument();

    const [suggestion] = SpreadHelperFactory.forStatSystem('evs').minToSurvive(
      prepare(FLUTTER_MANE, service),
      prepare(INCINEROAR, service),
      'Moonblast',
      { field: DOUBLES },
    );
    const drawer = document.querySelector('.ant-drawer') as HTMLElement;
    fireEvent.click(within(drawer).getAllByText('Apply')[0]);

    expect(
      screen.getByText(
        hit(FLUTTER_MANE, INCINEROAR, 'Moonblast', {
          defender: { evs: suggestion.evs, nature: suggestion.nature },
        }).desc,
      ),
    ).toBeInTheDocument();
  });

  it('adds two attacks together', () => {
    renderCalculator();
    fireEvent.click(screen.getByText('Combined damage'));

    choose('First move', 'Flare Blitz');
    choose('Second attacker', 'Rillaboom');
    choose('Second move', 'Wood Hammer');

    const combined = service.combined(
      [
        {
          attacker: prepare(INCINEROAR, service),
          move: 'Flare Blitz',
          options: { crit: false },
        },
        { attacker: prepare(RILLABOOM, service), move: 'Wood Hammer' },
      ],
      prepare(FLUTTER_MANE, service),
      DOUBLES,
    )!;
    expect(screen.getByText(combined.koText)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Add combined damage to notes'));
    expect(onAddToNotes).toHaveBeenCalledWith(combinedLine(combined));
    expect(combinedLine(combined)).toMatch(
      /^252\+ Atk .*Incineroar Flare Blitz \+ 252\+ Atk .*Rillaboom Wood Hammer vs\. .*Flutter Mane: \d+-\d+ \(/,
    );
  });

  it('holds the Mega Stone of the Mega the battle showed', () => {
    const charizard: CalcOption = {
      key: 'charizard',
      name: 'Charizard',
      set: { species: 'Charizard', spread: 'auto', moves: ['Heat Wave'] },
      megaForme: 'Charizard-Mega-Y',
    };
    renderCalculator({
      statSystem: 'sp',
      options: { mine: [INCINEROAR], theirs: [charizard] },
    });

    expect(
      prepare(charizard, DamageServiceFactory.forStatSystem('sp')),
    ).toMatchObject({ item: 'Charizardite Y', mega: true });
    expect(
      screen.getByText(/ Charizard-Mega-Y Heat Wave vs\. /),
    ).toBeInTheDocument();
    expect(screen.getByText('Charizard → Incineroar')).toBeInTheDocument();
  });
});

describe('fieldSummary', () => {
  it('lists what is on the field', () => {
    expect(
      fieldSummary({
        doubles: false,
        terrain: 'Psychic',
        gravity: true,
        sides: {
          mine: { lightScreen: true },
          theirs: { tailwind: true } as never,
        },
      }),
    ).toBe('Singles · Psychic Terrain · Gravity · Light Screen (your side)');
  });
});

describe('the lazy calculator', () => {
  it('loads the calculator', async () => {
    const { default: LazyCalculator } = await import('./index');
    render(<LazyCalculator statSystem="evs" options={OPTIONS} />);

    expect(
      await screen.findByText('Incineroar → Flutter Mane'),
    ).toBeInTheDocument();
  });

  it('offers to reload when the calculator fails to load', async () => {
    const { CalculatorErrorBoundary } = await import('./index');
    const Broken = () => {
      throw new Error('ChunkLoadError');
    };
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    render(
      <CalculatorErrorBoundary>
        <Broken />
      </CalculatorErrorBoundary>,
    );

    expect(
      screen.getByText("Couldn't load the damage calculator"),
    ).toBeInTheDocument();
    expect(screen.getByText('Reload')).toBeInTheDocument();
  });
});
