import { readFile } from './file';

describe('readFile', () => {
  it('reads the file as text', async () => {
    await expect(readFile(new Blob(['|turn|1\n|move|']))).resolves.toBe(
      '|turn|1\n|move|',
    );
  });

  it('rejects an empty file', async () => {
    await expect(readFile(new Blob([]))).rejects.toThrow('Failed to read file');
  });
});
