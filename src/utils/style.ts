const linearize = (channel: number) => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

/**
 * Text in `hexcolor` on a translucent fill of it, as antd's dark tags are.
 * The theme uses the light algorithm, whose preset tags are light.
 */
export const tintedStyle = (hexcolor: string) => ({
  color: hexcolor,
  background: `${hexcolor}1f`,
  borderColor: `${hexcolor}59`,
});

/** Black or white, whichever has the higher WCAG contrast on `hexcolor`. */
export const getReadableTextColor = (
  hexcolor: `#${string}`,
): 'black' | 'white' => {
  const color = hexcolor.replace('#', '');

  if (color.length !== 6) {
    return 'white';
  }

  const [r, g, b] = [0, 2, 4].map((start) =>
    linearize(parseInt(color.substring(start, start + 2), 16)),
  );
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const contrastWithBlack = (luminance + 0.05) / 0.05;
  const contrastWithWhite = 1.05 / (luminance + 0.05);

  return contrastWithBlack >= contrastWithWhite ? 'black' : 'white';
};
