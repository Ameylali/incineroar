import { parseFile } from './parseFile';

describe('parseFile', () => {
  it('matches the username in the battle log regardless of case', () => {
    const { playerTag } = parseFile(
      '<div class="battle-log-data">|player|p2|PikaChu</div>',
      'pikachu',
    );

    expect(playerTag).toBe('p2');
  });

  it('does not match a username that only starts like the player name', () => {
    const { playerTag } = parseFile(
      '<div class="battle-log-data">|player|p2|PikaChu</div>',
      'pika',
    );

    expect(playerTag).toBe('p1');
  });

  it('rejects a page that is not a replay', () => {
    expect(() => parseFile('<p>Notes</p>')).toThrow('Not a Showdown replay');
  });
});
