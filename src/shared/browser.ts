export const ext: typeof chrome = (globalThis as { browser?: typeof chrome }).browser ?? chrome;
