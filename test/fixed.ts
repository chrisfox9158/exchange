import { DEFAULT_CONFIG, FIXED_VARIETY, type Config } from '../src/engine/config';

/** The rules tests run on a game with no setup variety and no market drift. */
export const FIXED: Config = { ...DEFAULT_CONFIG, variety: FIXED_VARIETY };
