/** The label players see. Stored results keep their original spelling. */
export const battleResultLabel = (result: string) =>
  result === 'loose' ? 'loss' : result;
