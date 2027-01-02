import { describe, it, expect, vi } from 'vitest';
import appSrc from '../../../App.tsx?raw';
import {
  requiresSaveAsDialog,
  saveAllWithEntryRouting,
  saveDocumentWithEntryRouting,
  type SaveTargetLike,
} from '../SaveEntryCoordinator';

describe('SaveEntryCoordinator (unified SaveAsDialog routing)', () => {
  it('routes documents without fileHandle (Ctrl+S, FileSave, save-close, tab save) to SaveAsDialog and aborts on cancel', async () => {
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

    // Closing must NOT run when save returns false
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
    const focusTab = vi.fn();
    const promptSaveAsDialog = vi.fn(async () => true);
    const overwriteDirectly = vi.fn(async () => true);

    expect(requiresSaveAsDialog(savedDoc)).toBe(false);
    const ok = await saveDocumentWithEntryRouting(savedDoc, {
      focusTab,
      promptSaveAsDialog,
      overwriteDirectly,
    });

    expect(ok).toBe(true);
    expect(promptSaveAsDialog).not.toHaveBeenCalled();
    expect(overwriteDirectly).toHaveBeenCalledWith(savedDoc);
  });

  it('saveAll keeps earlier saved tabs, skips clean tabs, focuses untitled tabs, and stops remaining tabs on cancel', async () => {
    const events: string[] = [];
    const tabs: SaveTargetLike[] = [
      { id: 'u1', title: '(無題)1', isModified: true },
      { id: 's1', title: 'saved.txt', isModified: true, fileHandle: { name: 'saved.txt' } },
      { id: 'c1', title: 'clean.txt', isModified: false },
      { id: 'u2', title: '(無題)2', isModified: true },
      { id: 'u3', title: '(無題)3', isModified: true },
    ];

    const res = await saveAllWithEntryRouting(tabs, {
      focusTab: (id) => events.push(`focus:${id}`),
      promptSaveAsDialog: async (doc) => {
        events.push(`dialog:${doc.id}`);
        // User saves u1, cancels on u2
        return doc.id === 'u1';
      },
      overwriteDirectly: async (doc) => {
        events.push(`overwrite:${doc.id}`);
        return true;
      },
      onInterrupted: (doc) => events.push(`interrupted:${doc.id}`),
    });

    expect(res).toEqual({
      completed: false,
      savedTabIds: ['u1', 's1'],
      stoppedAtTabId: 'u2',
      stoppedAtTitle: '(無題)2',
    });
    expect(events).toEqual([
      'focus:u1',
      'dialog:u1',
      'overwrite:s1',
      'focus:u2',
      'dialog:u2',
      'interrupted:u2',
    ]);
  });

  it('saveAll completes cleanly when all dirty tabs succeed', async () => {
    const tabs: SaveTargetLike[] = [
      { id: 'u1', title: '(無題)1', isModified: true },
      { id: 's1', title: 'saved.txt', isModified: true, fileHandle: { name: 'saved.txt' } },
    ];
    const res = await saveAllWithEntryRouting(tabs, {
      promptSaveAsDialog: async () => true,
      overwriteDirectly: async () => true,
    });
    expect(res).toEqual({ completed: true, savedTabIds: ['u1', 's1'] });
  });

  it('guards App.tsx so no raw saveDocument(..., false) entry bypasses SaveEntryCoordinator', () => {
    const directCalls = appSrc.match(/saveDocument\([^)]*,\s*false\)/g) ?? [];
    // Only the two overwriteDirectly callbacks inside saveDocWithUnifiedRouting and handleSaveAll should call saveDocument(..., false)
    expect(directCalls).toEqual([
      'saveDocument(target, false)',
      'saveDocument(tab, false)',
    ]);
    // Ensure key entry points use unified routing
    expect(appSrc).toContain('saveDocWithUnifiedRouting(currentDoc)');
    expect(appSrc).toContain('saveAllWithEntryRouting(tabs');
    expect(appSrc.match(/saveDocWithUnifiedRouting\(targetDoc\)/g)?.length).toBeGreaterThanOrEqual(2);
    expect(appSrc.match(/saveDocWithUnifiedRouting\(tab\)/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
