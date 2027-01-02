import { describe, it, expect, vi } from 'vitest';
import appSrc from '../../../App.tsx?raw';
import {
  createPendingSaveResolver,
  requiresSaveAsDialog,
  saveAllWithEntryRouting,
  saveDocumentWithEntryRouting,
  saveQuietWithEntryRouting,
  type SaveTargetLike,
} from '../SaveEntryCoordinator';

describe('SaveEntryCoordinator (v2.4.3 skip-untitled + unified individual saves)', () => {
  it('routes individual documents without fileHandle (Ctrl+S, FileSave, save-close, tab save) to SaveAsDialog and aborts on cancel', async () => {
    const untitled: SaveTargetLike = { id: 't1', title: '(無題)1', isModified: true };
    const focusTab = vi.fn();
    const promptSaveAsDialog = vi.fn(async () => false);
    const overwriteDirectly = vi.fn(async () => true);

    expect(requiresSaveAsDialog(untitled)).toBe(true);
    const ok = await saveDocumentWithEntryRouting(untitled, {
      focusTab,
      promptSaveAsDialog,
      overwriteDirectly,
    });

    expect(ok).toBe(false);
    expect(focusTab).toHaveBeenCalledWith('t1');
    expect(promptSaveAsDialog).toHaveBeenCalledWith(untitled);
    expect(overwriteDirectly).not.toHaveBeenCalled();

    const closeTab = vi.fn();
    if (ok) closeTab(untitled.id);
    expect(closeTab).not.toHaveBeenCalled();
  });

  it('overwrites documents with fileHandle directly without opening SaveAsDialog', async () => {
    const savedDoc: SaveTargetLike = {
      id: 't2',
      title: 'notes.txt',
      isModified: true,
      fileHandle: { name: 'notes.txt' },
    };
    const promptSaveAsDialog = vi.fn(async () => true);
    const overwriteDirectly = vi.fn(async () => true);

    expect(requiresSaveAsDialog(savedDoc)).toBe(false);
    const ok = await saveDocumentWithEntryRouting(savedDoc, {
      promptSaveAsDialog,
      overwriteDirectly,
    });

    expect(ok).toBe(true);
    expect(promptSaveAsDialog).not.toHaveBeenCalled();
    expect(overwriteDirectly).toHaveBeenCalledWith(savedDoc);
  });

  it('saveAll (FileSaveAll / save-all) skips untitled and read-only tabs without opening any dialog and reports skipped counts', async () => {
    const overwritten: string[] = [];
    const onComplete = vi.fn();
    const tabs: SaveTargetLike[] = [
      { id: 'u1', title: '(無題)1', isModified: true },
      { id: 's1', title: 'saved1.txt', isModified: true, fileHandle: { name: 'saved1.txt' } },
      { id: 'c1', title: 'clean.txt', isModified: false, fileHandle: { name: 'clean.txt' } },
      { id: 'r1', title: 'readonly.txt', isModified: true, isReadOnly: true, fileHandle: { name: 'readonly.txt' } },
      { id: 'u2', title: '(無題)2', isModified: true },
      { id: 's2', title: 'saved2.txt', isModified: true, fileHandle: { name: 'saved2.txt' } },
    ];

    const res = await saveAllWithEntryRouting(tabs, {
      overwriteDirectly: async (doc) => {
        overwritten.push(doc.id);
        return true;
      },
      onComplete,
    });

    expect(res).toEqual({
      completed: true,
      savedTabIds: ['s1', 's2'],
      skippedUntitledTabIds: ['u1', 'u2'],
      skippedReadOnlyTabIds: ['r1'],
    });
    expect(overwritten).toEqual(['s1', 's2']);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(res);
  });

  it('saveAll stops remaining handled tabs on failure while preserving earlier saved tabs and skipped counts', async () => {
    const overwritten: string[] = [];
    const onInterrupted = vi.fn();
    const tabs: SaveTargetLike[] = [
      { id: 'u1', title: '(無題)1', isModified: true },
      { id: 's1', title: 'saved1.txt', isModified: true, fileHandle: { name: 'saved1.txt' } },
      { id: 's2', title: 'saved2.txt', isModified: true, fileHandle: { name: 'saved2.txt' } },
      { id: 's3', title: 'saved3.txt', isModified: true, fileHandle: { name: 'saved3.txt' } },
    ];

    const res = await saveAllWithEntryRouting(tabs, {
      overwriteDirectly: async (doc) => {
        overwritten.push(doc.id);
        return doc.id !== 's2';
      },
      onInterrupted,
    });

    expect(res).toEqual({
      completed: false,
      savedTabIds: ['s1'],
      skippedUntitledTabIds: ['u1'],
      skippedReadOnlyTabIds: [],
      stoppedAtTabId: 's2',
      stoppedAtTitle: 'saved2.txt',
    });
    expect(overwritten).toEqual(['s1', 's2']);
    expect(onInterrupted).toHaveBeenCalledTimes(1);
  });

  it('saveQuiet (F_FILESAVE_QUIET / save-quiet) skips untitled and read-only docs with notice, and overwrites handled docs directly', async () => {
    const overwriteDirectly = vi.fn(async () => true);
    const onSkippedUntitled = vi.fn();
    const onSkippedReadOnly = vi.fn();

    const untitledRes = await saveQuietWithEntryRouting(
      { id: 'u1', title: '(無題)1', isModified: true },
      { overwriteDirectly, onSkippedUntitled, onSkippedReadOnly }
    );
    expect(untitledRes).toEqual({ saved: false, skippedUntitled: true, skippedReadOnly: false });
    expect(onSkippedUntitled).toHaveBeenCalledTimes(1);
    expect(overwriteDirectly).not.toHaveBeenCalled();

    const roRes = await saveQuietWithEntryRouting(
      { id: 'r1', title: 'ro.txt', isModified: true, isReadOnly: true, fileHandle: { name: 'ro.txt' } },
      { overwriteDirectly, onSkippedUntitled, onSkippedReadOnly }
    );
    expect(roRes).toEqual({ saved: false, skippedUntitled: false, skippedReadOnly: true });
    expect(onSkippedReadOnly).toHaveBeenCalledTimes(1);
    expect(overwriteDirectly).not.toHaveBeenCalled();

    const okRes = await saveQuietWithEntryRouting(
      { id: 's1', title: 'ok.txt', isModified: true, fileHandle: { name: 'ok.txt' } },
      { overwriteDirectly, onSkippedUntitled, onSkippedReadOnly }
    );
    expect(okRes).toEqual({ saved: true, skippedUntitled: false, skippedReadOnly: false });
    expect(overwriteDirectly).toHaveBeenCalledTimes(1);
  });

  it('pending save resolver unlocks cleanly on every close path so a subsequent Save As can open', async () => {
    const resolver = createPendingSaveResolver();
    const firstPromise = new Promise<boolean>((resolve) => resolver.begin(resolve));
    expect(resolver.isPending()).toBe(true);

    // Simulating overlay click / Esc / X / cancel calling the same cancel handler
    resolver.resolve(false);
    expect(await firstPromise).toBe(false);
    expect(resolver.isPending()).toBe(false);

    // Subsequent Save As can acquire and resolve cleanly
    const secondPromise = new Promise<boolean>((resolve) => resolver.begin(resolve));
    expect(resolver.isPending()).toBe(true);
    resolver.resolve(true);
    expect(await secondPromise).toBe(true);
    expect(resolver.isPending()).toBe(false);
  });

  it('guards App.tsx so retry modal closes via overlay/Esc/X/Cancel uniformly, save-quiet skips untitled, and no raw saveDocument(false) leaks', () => {
    const directCalls = appSrc.match(/saveDocument\([^)]*,\s*false\)/g) ?? [];
    // Only the three overwriteDirectly callbacks (saveDocWithUnifiedRouting, handleSaveAll, handleSaveQuiet)
    expect(directCalls).toEqual([
      'saveDocument(target, false)',
      'saveDocument(tab, false)',
      'saveDocument(target, false)',
    ]);

    // save-quiet must call handleSaveQuiet(), NOT handleSave(false)
    expect(appSrc).toContain("case 'save-quiet': void handleSaveQuiet(); break;");
    expect(appSrc).toContain('saveQuietWithEntryRouting(currentDoc');
    // Individual Ctrl+S / FileSave / save-close / tab save still route to SaveAsDialog
    expect(appSrc).toContain('saveDocWithUnifiedRouting(currentDoc)');
    expect(appSrc).toContain('saveAllWithEntryRouting(tabs');

    // Retry modal close paths: Esc (cancel-mode + onKeyDown), overlay onClick, X button, Cancel button
    const cancelHandlerRefs = appSrc.match(/handleCancelPendingPickerRetry/g) ?? [];
    // Definition + cancel-mode + overlay onClick + overlay Esc + X button + Cancel button = 6
    expect(cancelHandlerRefs.length).toBeGreaterThanOrEqual(6);

    // Both DialogErrorBoundary onReset blocks release pending SaveAs (and SaveConfirm) promises
    const saveAsBoundaryStart = appSrc.search(/<DialogErrorBoundary\s+onReset=/);
    expect(saveAsBoundaryStart).toBeGreaterThan(-1);
    const saveAsBoundarySlice = appSrc.slice(saveAsBoundaryStart, saveAsBoundaryStart + 1200);
    expect(saveAsBoundarySlice).toContain('resolvePendingSaveAs(false)');
    expect(saveAsBoundarySlice).toContain('setPendingPickerRetryState(null)');

    const confirmBoundaryStart = appSrc.indexOf('<DialogErrorBoundary', saveAsBoundaryStart + 1);
    expect(confirmBoundaryStart).toBeGreaterThan(-1);
    const confirmBoundarySlice = appSrc.slice(confirmBoundaryStart, confirmBoundaryStart + 700);
    expect(confirmBoundarySlice).toContain('resolvePendingSaveAs(false)');
    expect(confirmBoundarySlice).toContain('prev?.onCancel()');
    expect(confirmBoundarySlice).toContain('setPendingPickerRetryState(null)');
  });
});
