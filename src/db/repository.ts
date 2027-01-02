export interface BaseRepository<T, CreatTData = T> {
  getById(id: string): Promise<T>;
  create(model: CreatTData): Promise<T>;
}

export interface CRUDRepository<T> extends BaseRepository<T> {
  updateById(id: string, model: Partial<T>): Promise<T>;
  deleteById(id: string): Promise<void>;
}

/**
 * Runs a later step of a write, undoing the earlier ones if it fails. Writes
 * aren't in transactions, as those need a replica set.
 */
export const orUndo = async (
  step: () => PromiseLike<unknown>,
  undo: () => PromiseLike<unknown>,
) => {
  try {
    await step();
  } catch (error) {
    try {
      await undo();
    } catch (undoError) {
      console.error('Failed to undo a partial write', undoError);
    }
    throw error;
  }
};
