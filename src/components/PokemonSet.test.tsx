import { render, screen } from '@testing-library/react';

import PokemonSet from './PokemonSet';
import TeamPreview from './TeamPreview';

jest.mock('../hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: (name?: string) => ({
    data: name
      ? { sprites: { front_default: `https://sprites.test/${name}.png` } }
      : undefined,
  }),
}));
jest.mock('../hooks/useItemQuery', () => ({
  __esModule: true,
  default: (item?: string) => ({
    data: item
      ? { sprites: { default: `https://sprites.test/${item}.png` } }
      : undefined,
  }),
}));

describe('PokemonSet', () => {
  it('shows the set', () => {
    render(
      <PokemonSet
        pokemon={{
          species: 'Incineroar',
          ability: 'Intimidate',
          item: 'Sitrus Berry',
          nature: 'Careful',
          teraType: 'Ghost',
          moves: ['Fake Out', 'Parting Shot'],
          evs: { hp: 252, atk: 4, def: 0, spa: 0, spd: 252, spe: 0 },
        }}
      />,
    );

    expect(screen.getByText('Ability: Intimidate')).toBeInTheDocument();
    expect(screen.getByText('Item: Sitrus Berry')).toBeInTheDocument();
    expect(screen.getByText('Nature: Careful')).toBeInTheDocument();
    expect(screen.getByText('Ghost')).toBeInTheDocument();
    expect(screen.getByText('Fake Out')).toBeInTheDocument();
    expect(screen.getByText('Parting Shot')).toBeInTheDocument();
    expect(screen.getByAltText('Incineroar')).toBeInTheDocument();
    expect(screen.getByAltText('Sitrus Berry')).toBeInTheDocument();
    expect(screen.getByLabelText('hp EVs')).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
    expect(screen.getByLabelText('def EVs')).toHaveAttribute(
      'aria-valuenow',
      '0',
    );
  });

  it('shows stat points and no tera type for a Pokémon Champions set', () => {
    render(
      <PokemonSet
        statSystem="sp"
        pokemon={{
          species: 'Incineroar',
          teraType: 'Ghost',
          evs: { hp: 32, atk: 16, def: 0, spa: 0, spd: 18, spe: 0 },
        }}
      />,
    );

    expect(screen.getByText('SP:')).toBeInTheDocument();
    expect(screen.queryByText('Evs:')).toBeNull();
    expect(screen.getByLabelText('hp SP')).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
    expect(screen.getByLabelText('atk SP')).toHaveAttribute(
      'aria-valuenow',
      '50',
    );
    expect(screen.queryByText(/Tera type/)).toBeNull();
    expect(screen.queryByText('Ghost')).toBeNull();
  });

  it('handles a set with only a species', () => {
    render(<PokemonSet pokemon={{ species: 'Ditto' }} />);

    expect(screen.getByText('Ditto')).toBeInTheDocument();
    expect(screen.getByText('unknown')).toBeInTheDocument();
    expect(screen.queryByLabelText(/EVs$/)).toBeNull();
  });
});

describe('TeamPreview', () => {
  it('shows a sprite per team member, even unknown ones', () => {
    render(
      <TeamPreview
        team={[{ species: 'Incineroar' }, {}, { species: 'Rillaboom' }]}
      />,
    );

    expect(screen.getByAltText('Incineroar')).toBeInTheDocument();
    expect(screen.getByAltText('Rillaboom')).toBeInTheDocument();
    expect(screen.getByLabelText('unknown')).toBeInTheDocument();
  });
});
