import { fireEvent, render, screen } from '@testing-library/react';

import { PokemonAnalytics } from '../types/api';
import PokemonUsageCard from './PokemonUsageCard';

jest.mock('../hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: () => ({ data: undefined }),
}));

const analytics: PokemonAnalytics = {
  species: 'Incineroar',
  usage: 12,
  abilities: [
    { value: 'Blaze', percentage: 0.25 },
    { value: 'Intimidate', percentage: 0.75 },
  ],
  items: [{ value: 'Sitrus Berry', percentage: 0.5 }],
  moves: [{ value: 'Fake Out', percentage: 1 }],
  teraTypes: [{ value: 'Ghost', percentage: 0.4 }],
  evs: [
    { stat: 'hp', values: [{ value: 252, percentage: 0.9 }], average: 230 },
  ],
};

describe('PokemonUsageCard', () => {
  it('shows usage with the most used abilities and items first', () => {
    const { container } = render(<PokemonUsageCard pokemon={analytics} />);

    expect(screen.getByText('Used in 12 teams')).toBeInTheDocument();
    const text = container.textContent ?? '';
    expect(text.indexOf('Intimidate75.00%')).toBeGreaterThan(-1);
    expect(text.indexOf('Intimidate75.00%')).toBeLessThan(
      text.indexOf('Blaze25.00%'),
    );
    expect(analytics.abilities.map(({ value }) => value)).toEqual([
      'Blaze',
      'Intimidate',
    ]);
    expect(screen.getByText('Sitrus Berry')).toBeInTheDocument();
    expect(screen.getByLabelText('Incineroar')).toBeInTheDocument();
  });

  it('shows tera types, moves and EV spreads on demand', () => {
    render(<PokemonUsageCard pokemon={analytics} />);
    expect(screen.queryByText('Ghost')).toBeNull();

    fireEvent.click(screen.getByText('teraTypes'));
    fireEvent.click(screen.getByText('moves'));
    fireEvent.click(screen.getByText('Evs'));
    fireEvent.click(screen.getByText('hp'));

    expect(screen.getByText('Ghost')).toBeInTheDocument();
    expect(screen.getByText('40.00%')).toBeInTheDocument();
    expect(screen.getByText('Fake Out')).toBeInTheDocument();
    expect(screen.getByText('252')).toBeInTheDocument();
    expect(screen.getByText('90.00%')).toBeInTheDocument();
  });

  it('shows stat points and no tera types for Pokémon Champions', () => {
    render(
      <PokemonUsageCard
        statSystem="sp"
        pokemon={{
          ...analytics,
          teraTypes: [],
          evs: [
            { stat: 'hp', values: [{ value: 32, percentage: 1 }], average: 32 },
          ],
        }}
      />,
    );
    expect(screen.queryByText('teraTypes')).toBeNull();
    expect(screen.queryByText('Evs')).toBeNull();

    fireEvent.click(screen.getByText('SP'));
    fireEvent.click(screen.getByText('hp'));

    expect(screen.getByText('32')).toBeInTheDocument();
    expect(screen.getByText('100.00%')).toBeInTheDocument();
  });
});
