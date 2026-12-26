import { parseFile } from './parseFile';

describe('parseFile', () => {
  it('matches the username in the battle log regardless of case', () => {
    const { playerTag } = parseFile(
      '<div class="battle-log-data">|player|p2|PikaChu</div>',
      'pikachu',
    );

    expect(playerTag).toBe('p2');
  });
});
