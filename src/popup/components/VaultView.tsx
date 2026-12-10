import { useEffect, useMemo, useState } from 'react';
import type { ItemType } from '../../../../app/src/core/index.js';
import { ApiError, errorMessage } from '../../../../app/src/api';
import { confirmAction, ConfirmHost } from '../../../../app/src/components/Confirm';
import type { EditorValue } from '../../../../app/src/components/ItemEditor';
import { t } from '../../../../app/src/i18n';
import { ext } from '../../shared/browser';
import { hostMatches } from '../../shared/match';
import type { TabRequest } from '../../shared/messages';
import { s } from '../../shared/strings';
import { can, canFill, type Entry } from '../../vault/entries';
import type { VaultSession } from '../../vault/session';
import { blankValue, copyText, deleteEntry, editorValueOf, fillTab, saveValue, setFavorite } from '../actions';
import { ALL_FOLDERS, applyFilters, initialFilters, isDefault, suggestedFor, type Filters } from '../filters';
import { useActiveTab } from '../hooks/useActiveTab';
import { captureTab, QR_DRAFT_KEY, QR_RESULT_KEY, QR_SHOT_KEY, scanShot, type QrShot } from '../../shared/qr';
import { useVault } from '../hooks/useVault';
import { DetailPane, type Mode } from './DetailPane';
import { ItemList } from './ItemList';
import { TopBar } from './TopBar';

const TOAST_MS = 2600;

export function VaultView({ session, onLock }: { session: VaultSession; onLock: () => void }) {
  const tab = useActiveTab();
  const { vault, error, offline, reload, setVault } = useVault(session, onLock);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const entries = vault?.entries ?? [];
  const folders = vault?.folders ?? [];
  const creatable = folders.filter((f) => can(f, 'create'));
  const scope = useMemo(() => (filters.folder === ALL_FOLDERS ? entries : entries.filter((e) => e.project.id === filters.folder)), [entries, filters.folder]);
  const shown = useMemo(() => applyFilters(entries, filters), [entries, filters]);
  const suggested = useMemo(() => (isDefault(filters) ? suggestedFor(entries, tab.host) : []), [entries, filters, tab.host]);
  const selected = entries.find((e) => e.item.id === selectedId) ?? (mode.kind === 'view' && !selectedId ? (suggested[0] ?? shown[0] ?? null) : null);
  const knownTags = useMemo(() => [...new Set(entries.flatMap((e) => e.item.meta.tags ?? []))].sort(), [entries]);
  const fillableHere = (e: Entry) => tab.tabId !== null && canFill(e) && hostMatches(e.host, tab.host);

  function flash(text: string, isError = false) {
    setToast({ text, error: isError });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), TOAST_MS);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onLock();
      flash(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }

  const fill = (e: Entry) =>
    run(async () => {
      const problem = await fillTab(session, e, tab.tabId!);
      if (problem) flash(problem, true);
      else window.close();
    });

  const create = (type: ItemType) => {
    const preferred = creatable.find((f) => f.project.id === filters.folder) ?? creatable[0];
    if (preferred) setMode({ kind: 'new', value: blankValue(type), folderId: preferred.project.id });
  };

  const edit = (e: Entry) =>
    run(async () => {
      const value = await editorValueOf(session, e);
      setSelectedId(e.item.id);
      setMode({ kind: 'edit', value });
    });

  useEffect(() => {
    ext.storage.session.get([QR_DRAFT_KEY, QR_RESULT_KEY]).then((stored) => {
      const draft = stored[QR_DRAFT_KEY] as Exclude<Mode, { kind: 'view' }> | undefined;
      const result = stored[QR_RESULT_KEY] as string | undefined;
      ext.storage.session.remove([QR_DRAFT_KEY, QR_RESULT_KEY]);
      if (!draft) return;
      const value = result ? { ...draft.value, secret: { ...draft.value.secret, fields: { ...draft.value.secret.fields, totp: result } } } : draft.value;
      if (draft.kind === 'edit') setSelectedId(value.id);
      setMode({ ...draft, value });
      if (result) flash(s('qrApplied'));
    });
  }, []);

  const scanTotp = async (draft: EditorValue) => {
    const shot = await captureTab();
    if (!shot) {
      flash(s('qrFailed'), true);
      return null;
    }
    const found = await scanShot(shot);
    if (found.kind === 'totp') return found.value;
    if (tab.tabId === null || mode.kind === 'view') {
      flash(s('qrFailed'), true);
      return null;
    }
    await ext.storage.session.set({ [QR_DRAFT_KEY]: { ...mode, value: draft } });
    const started = await ext.tabs.sendMessage(tab.tabId, { type: 'qr-select', locale: session.locale } satisfies TabRequest, { frameId: 0 }).catch(() => null);
    if (!started) {
      const current = await ext.tabs.get(tab.tabId);
      await ext.storage.session.set({ [QR_SHOT_KEY]: { shot, tabId: tab.tabId, locale: session.locale } satisfies QrShot });
      await ext.tabs.create({ url: ext.runtime.getURL('qr.html'), index: current.index + 1, windowId: current.windowId });
    }
    window.close();
    return null;
  };

  const save = (value: EditorValue, rotated: boolean) =>
    run(async () => {
      const isNew = mode.kind === 'new';
      const folder = isNew ? creatable.find((f) => f.project.id === (mode as Extract<Mode, { kind: 'new' }>).folderId) : entries.find((e) => e.item.id === value.id);
      if (!folder) throw new Error(s('saveFailed'));
      const pending = await saveValue(session, folder, value, isNew, rotated);
      setMode({ kind: 'view' });
      await reload();
      if (!(pending && isNew)) setSelectedId(value.id);
      flash(pending ? s('sentForApproval') : s('savedItem'));
    });

  const remove = (e: Entry) =>
    run(async () => {
      if (!(await confirmAction(t('project.deleteItemText', { name: e.item.meta.name }), { title: t('project.deleteItemTitle') }))) return;
      const pending = await deleteEntry(session, e);
      if (!pending) setSelectedId(null);
      await reload();
      flash(pending ? s('sentForApproval') : s('deletedItem'));
    });

  const toggleFavorite = (e: Entry) =>
    run(async () => {
      const on = !vault!.favorites.has(e.item.id);
      await setFavorite(session, e, on);
      const favorites = new Set(vault!.favorites);
      if (on) favorites.add(e.item.id);
      else favorites.delete(e.item.id);
      setVault({ ...vault!, favorites });
      flash(on ? s('favoriteAdded') : s('favoriteRemoved'));
    });

  return (
    <div className="vault">
      <TopBar
        email={session.email}
        folders={folders}
        folder={filters.folder}
        query={filters.query}
        canCreate={creatable.length > 0 && !offline}
        offline={offline}
        onFolder={(folder) => setFilters({ ...filters, folder })}
        onQuery={(query) => setFilters({ ...filters, query })}
        onCreate={create}
        onOpenWeb={() => ext.tabs.create({ url: session.server })}
        onLock={onLock}
      />
      <div className="vault__body">
        {vault ? (
          <>
            <ItemList
              scope={scope}
              shown={shown}
              suggested={suggested}
              host={tab.host}
              filters={filters}
              selectedId={mode.kind === 'view' ? (selected?.item.id ?? null) : null}
              favorites={vault.favorites}
              busy={busy}
              canFill={fillableHere}
              onFilters={setFilters}
              onSelect={(e) => {
                setMode({ kind: 'view' });
                setSelectedId(e.item.id);
              }}
              onFill={fill}
            />
            <DetailPane
              session={session}
              mode={mode}
              entry={selected}
              favorite={!!selected && vault.favorites.has(selected.item.id)}
              fillHost={selected && fillableHere(selected) ? tab.host : null}
              creatable={creatable}
              knownTags={knownTags}
              busy={busy}
              readOnly={offline}
              onMode={setMode}
              onFill={() => selected && fill(selected)}
              onEdit={() => selected && edit(selected)}
              onDelete={() => selected && remove(selected)}
              onFavorite={() => selected && toggleFavorite(selected)}
              onSave={save}
              onScanTotp={scanTotp}
              onCopy={(text, label) => run(async () => flash(await copyText(text, label)))}
            />
          </>
        ) : (
          <p className="vault__note">{error ?? s('loading')}</p>
        )}
      </div>
      {toast && <div className={`toast${toast.error ? ' toast--error' : ''}`}>{toast.text}</div>}
      <ConfirmHost />
    </div>
  );
}
