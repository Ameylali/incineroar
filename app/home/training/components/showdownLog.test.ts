import { getPlayerTag, toShowdownId } from './showdownLog';

const log = [
  '|j|☆Pika Chu',
  '|player|p1|Raichu Fan|169|1051',
  '|player|p2|Pika Chu|pokekid|1040',
].join('\r\n');

describe('toShowdownId', () => {
  it('keeps only lowercase letters and digits', () => {
    expect(toShowdownId(' Pika Chu-99! ')).toBe('pikachu99');
  });
});

describe('getPlayerTag', () => {
  it('finds p2 by Showdown ID, ignoring case and spaces', () => {
    expect(getPlayerTag(log, 'pikachu')).toBe('p2');
    expect(getPlayerTag(log, 'PIKA CHU')).toBe('p2');
  });

  it('does not match a username that only starts the same way', () => {
    expect(getPlayerTag(log, 'pika')).toBe('p1');
  });

  it('defaults to p1 for p1, other players and no username', () => {
    expect(getPlayerTag(log, 'raichufan')).toBe('p1');
    expect(getPlayerTag(log, 'someone')).toBe('p1');
    expect(getPlayerTag(log, '')).toBe('p1');
    expect(getPlayerTag(log)).toBe('p1');
  });

  it('reads logs with LF line endings', () => {
    expect(getPlayerTag(log.replaceAll('\r\n', '\n'), 'pikachu')).toBe('p2');
  });
});
