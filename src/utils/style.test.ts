import { getReadableTextColor } from './style';

describe('getReadableTextColor', () => {
  // YIQ put white on this blue, which is only 3.9:1
  it('picks the text colour with the higher WCAG contrast', () => {
    expect(getReadableTextColor('#2980EF')).toBe('black');
    expect(getReadableTextColor('#624D4E')).toBe('white');
  });

  it('falls back to white for colours that are not 6-digit hex', () => {
    expect(getReadableTextColor('#fff')).toBe('white');
  });
});
