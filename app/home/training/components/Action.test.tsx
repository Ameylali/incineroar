import { fireEvent, render, screen } from '@testing-library/react';
import { ConfigProvider } from 'antd';

import { type Action as ActionData } from '@/src/types/api';
import { theme } from '@/src/utils/theme';

import Action from './Action';
import Turn from './Turn';

const P1 = theme.token.colorPlayerP1;
const P2 = theme.token.colorPlayerP2;

const action = (overrides: Partial<ActionData> = {}): ActionData => ({
  index: 0,
  player: 'p1',
  type: 'move',
  name: 'Fake Out',
  user: 'p1:Incineroar',
  targets: [],
  ...overrides,
});

const renderThemed = (node: React.ReactNode) =>
  render(<ConfigProvider theme={theme}>{node}</ConfigProvider>);

// jest.setup.ts stubs getComputedStyle, so compare the inline style instead
const cssColor = (color: string) => {
  const element = document.createElement('span');
  element.style.color = color;
  return element.style.color;
};

const colorOf = (text: string) =>
  screen.getByText(text).closest<HTMLElement>('.ant-typography')?.style.color;

describe('Action', () => {
  it('numbers the action from one and capitalizes its type', () => {
    renderThemed(<Action action={action({ index: 2 })} />);

    expect(screen.getByText('3.')).toBeInTheDocument();
    expect(screen.getByText('Move')).toBeInTheDocument();
  });

  it('colors each Pokémon by the side in its tag before the acting player', () => {
    renderThemed(
      <Action action={action({ targets: ['p2:Rillaboom', 'Amoonguss'] })} />,
    );

    expect(colorOf('p1:Incineroar')).toBe(cssColor(P1));
    expect(colorOf('p2:Rillaboom')).toBe(cssColor(P2));
    expect(colorOf('Amoonguss')).toBe(cssColor(P1));
  });

  it('shows a dash when there is no user, and plain text when no side is known', () => {
    renderThemed(
      <Action
        action={action({ player: undefined, user: '', targets: ['Ditto'] })}
      />,
    );

    expect(screen.getByText('-')).toBeInTheDocument();
    expect(screen.getByText('Ditto').tagName).not.toBe('CODE');
  });

  it('highlights keywords and the value after a move, item or ability tag', () => {
    const { container } = renderThemed(
      <Action action={action({ name: 'damage from item: Leftovers' })} />,
    );

    expect(
      [...container.querySelectorAll('strong')].map((el) => el.textContent),
    ).toEqual(['damage']);
    expect(
      [...container.querySelectorAll('code')].map((el) => el.textContent),
    ).toEqual(['p1:Incineroar', 'Leftovers']);
  });

  it.each([
    ['used Z move', ['Z move']],
    [
      'ability changed to Intimidate due to unknown',
      ['ability changed', 'unknown'],
    ],
  ])('highlights multi-word keywords in "%s"', (name, keywords) => {
    const { container } = renderThemed(<Action action={action({ name })} />);

    expect(
      [...container.querySelectorAll('strong')].map((el) => el.textContent),
    ).toEqual(keywords);
  });
});

describe('Turn', () => {
  it('titles the turn from one and lists every action', () => {
    const { container } = renderThemed(
      <Turn
        turn={{
          index: 4,
          actions: [
            action(),
            action({ index: 1, user: 'p2:Amoonguss', name: 'Spore' }),
          ],
        }}
      />,
    );

    expect(screen.getByText('Turn 5')).toBeInTheDocument();
    expect(container).toHaveTextContent('1.p1:IncineroarMoveFake Out');
    expect(container).toHaveTextContent('2.p2:AmoongussMoveSpore');
  });

  it('calcs each move from its position, and nothing else', () => {
    const onCalc = jest.fn();
    renderThemed(
      <Turn
        turn={{
          index: 0,
          actions: [
            action({ type: 'switch', name: '' }),
            action({ index: 1, user: 'p2:Amoonguss', name: 'Spore' }),
          ],
        }}
        onCalc={onCalc}
      />,
    );

    expect(screen.getAllByLabelText(/^Calc /)).toHaveLength(1);
    fireEvent.click(screen.getByLabelText('Calc Spore from Amoonguss'));

    expect(onCalc).toHaveBeenCalledWith(1);
  });

  it('offers no calc without a calculator', () => {
    renderThemed(<Turn turn={{ index: 0, actions: [action()] }} />);

    expect(screen.queryByLabelText(/^Calc /)).toBeNull();
  });
});
