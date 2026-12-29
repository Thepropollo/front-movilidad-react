import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Without Vitest globals Testing Library can't unmount on its own between tests.
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});
