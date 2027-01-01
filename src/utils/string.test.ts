import { toId } from './string';

describe('toId', () => {
  it.each([
    ['Choice Scarf', 'choicescarf'],
    ['choice-scarf', 'choicescarf'],
    ['choicescarf', 'choicescarf'],
    ['Farfetch’d', 'farfetchd'],
    ['Porygon-Z', 'porygonz'],
    ['Mr. Mime', 'mrmime'],
  ])('reads %s as %s', (name, id) => {
    expect(toId(name)).toBe(id);
  });

  it('reads nothing as an empty id', () => {
    expect(toId(undefined)).toBe('');
  });
});
