import { InvalidJsonError } from './errors';

export const readJsonBody = async (req: Request): Promise<unknown> => {
  try {
    return (await req.json()) as unknown;
  } catch {
    throw new InvalidJsonError();
  }
};
