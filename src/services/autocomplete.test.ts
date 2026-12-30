import AutocompleteService from './autocomplete';

describe('AutocompleteService', () => {
  const service = new AutocompleteService([
    'Fake Out',
    'Fake Tears',
    'Flare Blitz',
    'Fake',
  ]);

  it('suggests every word with the prefix, ignoring case', () => {
    expect(service.getSuggestions('FAKE ').sort()).toEqual([
      'fake out',
      'fake tears',
    ]);
  });

  it('includes the prefix when it is a word itself', () => {
    expect(service.getSuggestions('fake').sort()).toEqual([
      'fake',
      'fake out',
      'fake tears',
    ]);
  });

  it('suggests every word for an empty prefix', () => {
    expect(service.getSuggestions('')).toHaveLength(4);
  });

  it('suggests nothing for an unknown prefix', () => {
    expect(service.getSuggestions('protect')).toEqual([]);
  });

  it('only knows complete words', () => {
    expect(service.hasWord('flare blitz')).toBe(true);
    expect(service.hasWord('Flare Blitz')).toBe(true);
    expect(service.hasWord('flare')).toBe(false);
    expect(service.hasWord('flare blitzz')).toBe(false);
  });
});
