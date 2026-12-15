import { ext } from './browser';

const PRIVACY: chrome.permissions.Permissions = { permissions: ['privacy'] };

const settle = async (run: () => unknown) => {
  try {
    await run();
  } catch {
    return;
  }
};

export const hasPrivacyAccess = () => ext.permissions.contains(PRIVACY).catch(() => false);

export const requestPrivacyAccess = () => ext.permissions.request(PRIVACY).catch(() => false);

export async function disableBuiltinPasswords() {
  if (!(await hasPrivacyAccess())) return false;
  await settle(() => ext.privacy.services.passwordSavingEnabled.set({ value: false }));
  return true;
}

export async function restoreBuiltinPasswords() {
  if (await hasPrivacyAccess()) await settle(() => ext.privacy.services.passwordSavingEnabled.clear({}));
  await ext.permissions.remove(PRIVACY).catch(() => false);
}
