// Long simulations never pause, so on a slow machine the runner can't report back in time and calls the run failed.
// A breath between tests lets it catch up.
import { afterEach } from 'vitest';

afterEach(() => new Promise<void>((done) => setTimeout(done)));
