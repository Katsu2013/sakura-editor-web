import { describe, it, expect, vi } from 'vitest';
import {
  executeSafeSave,
  writeFileHandleAtomically,
  type FileHandleLike,
} from '../SafeSavePipeline';

function createMockHandle(
  events: string[],
  name: string,
  options?: { writeError?: Error }
): FileHandleLike {
  return {
    name,
    getFile: vi.fn(async () => {
      events.push('getFile');
      return {
        name,
        size: 4,
        arrayBuffer: async () => new TextEncoder().encode('ORIG').buffer,
      };
    }),
    createWritable: vi.fn(async (opts?: { keepExistingData?: boolean }) => {
      events.push(`createWritable:${opts?.keepExistingData === false ? 'replace' : 'keep'}`);
      return {
        write: vi.fn(async () => {
          events.push('write');
          if (options?.writeError) {
            throw options.writeError;
          }
        }),
        close: vi.fn(async () => {
          events.push('close');
        }),
        abort: vi.fn(async () => {
          events.push('abort');
        }),
      };
    }),
  };
}

describe('SafeSavePipeline (prevents showSaveFilePicker clearing existing files on abort)', () => {
  it('runs Save As happy path in strict non-destructive-first order', async () => {
    const events: string[] = [];
    const pickedHandle = createMockHandle(events, 'chosen.txt');
    let macroSawName = '';

    const result = await executeSafeSave({
      exportOnly: false,
      saveAs: true,
      isModified: true,
      saveWithoutChange: true,
      targetTitle: 'candidate.txt',
      hasSaveFilePicker: true,
      runMacros: async (proposedName) => {
        events.push('macro');
        macroSawName = proposedName;
        return { proceedSave: true };
      },
      buildTextToSave: (proposedName) => {
        events.push(`editorConfig:${proposedName}`);
        return {
          textToSave: 'HELLO',
          captureSnapshot: () => events.push('snapshot'),
        };
      },
      ensureEncodingLoaded: async () => {
        events.push('ensureEncoding');
      },
      confirmLossless: () => {
        events.push('lossyCheck');
        return true;
      },
      encode: (text) => {
        events.push('encode');
        return new TextEncoder().encode(text);
      },
      confirmSaveAsBackup: () => {
        events.push('backupWarn');
        return true;
      },
      pickSaveFile: async () => {
        events.push('picker');
        return pickedHandle;
      },
      backupSourceBytes: () => {
        events.push('backupSource');
      },
    });

    expect(result.saved).toBe(true);
    expect(result.via).toBe('picker');
    expect(macroSawName).toBe('candidate.txt');
    expect(events).toEqual([
      'macro',
      'editorConfig:candidate.txt',
      'snapshot',
      'ensureEncoding',
      'lossyCheck',
      'encode',
      'backupWarn',
      'picker',
      'backupSource',
      'createWritable:replace',
      'write',
      'close',
    ]);
  });

  it('aborts Save As on canceled lossy-encoding check BEFORE opening picker or writing', async () => {
    const events: string[] = [];
    const picker = vi.fn(async () => {
      events.push('picker');
      return createMockHandle(events, 'target.txt');
    });

    const result = await executeSafeSave({
      exportOnly: false,
      saveAs: true,
      isModified: true,
      saveWithoutChange: true,
      targetTitle: 'doc.txt',
      hasSaveFilePicker: true,
      runMacros: async () => {
        events.push('macro');
        return { proceedSave: true };
      },
      buildTextToSave: () => {
        events.push('editorConfig');
        return { textToSave: '😀' };
      },
      confirmLossless: () => {
        events.push('lossyCheck');
        return false; // User canceled lossy-encoding warning
      },
      encode: () => {
        events.push('encode');
        return new Uint8Array();
      },
      confirmSaveAsBackup: () => {
        events.push('backupWarn');
        return true;
      },
      pickSaveFile: picker,
    });

    expect(result.saved).toBe(false);
    expect(result.abortedAt).toBe('lossy');
    expect(picker).not.toHaveBeenCalled();
    expect(events).toEqual(['macro', 'editorConfig', 'lossyCheck']);
  });

  it('aborts Save As on macro error BEFORE EditorConfig, lossy check, picker, or write', async () => {
    const events: string[] = [];
    const picker = vi.fn(async () => {
      events.push('picker');
      return createMockHandle(events, 'target.txt');
    });

    const result = await executeSafeSave({
      exportOnly: false,
      saveAs: true,
      isModified: true,
      saveWithoutChange: true,
      targetTitle: 'doc.txt',
      hasSaveFilePicker: true,
      runMacros: async () => {
        events.push('macro');
        return { proceedSave: false, abortedMessage: 'macro failed' };
      },
      buildTextToSave: () => {
        events.push('editorConfig');
        return { textToSave: 'ABC' };
      },
      confirmLossless: () => {
        events.push('lossyCheck');
        return true;
      },
      encode: () => {
        events.push('encode');
        return new Uint8Array();
      },
      confirmSaveAsBackup: () => {
        events.push('backupWarn');
        return true;
      },
      pickSaveFile: picker,
    });

    expect(result.saved).toBe(false);
    expect(result.abortedAt).toBe('macro');
    expect(result.abortedMessage).toBe('macro failed');
    expect(picker).not.toHaveBeenCalled();
    expect(events).toEqual(['macro']);
  });

  it('aborts Save As when encoding throws BEFORE opening picker', async () => {
    const events: string[] = [];
    const picker = vi.fn(async () => {
      events.push('picker');
      return createMockHandle(events, 'target.txt');
    });

    await expect(
      executeSafeSave({
        exportOnly: false,
        saveAs: true,
        isModified: true,
        saveWithoutChange: true,
        targetTitle: 'doc.txt',
        hasSaveFilePicker: true,
        buildTextToSave: () => {
          events.push('editorConfig');
          return { textToSave: 'ABC' };
        },
        confirmLossless: () => {
          events.push('lossyCheck');
          return true;
        },
        encode: () => {
          events.push('encode');
          throw new Error('encode boom');
        },
        confirmSaveAsBackup: () => {
          events.push('backupWarn');
          return true;
        },
        pickSaveFile: picker,
      })
    ).rejects.toThrow('encode boom');

    expect(picker).not.toHaveBeenCalled();
    expect(events).toEqual(['editorConfig', 'lossyCheck', 'encode']);
  });

  it('aborts Save As when backup pre-warning is canceled BEFORE opening picker', async () => {
    const events: string[] = [];
    const picker = vi.fn(async () => {
      events.push('picker');
      return createMockHandle(events, 'target.txt');
    });

    const result = await executeSafeSave({
      exportOnly: false,
      saveAs: true,
      isModified: true,
      saveWithoutChange: true,
      targetTitle: 'doc.txt',
      hasSaveFilePicker: true,
      buildTextToSave: () => {
        events.push('editorConfig');
        return { textToSave: 'ABC' };
      },
      confirmLossless: () => {
        events.push('lossyCheck');
        return true;
      },
      encode: (t) => {
        events.push('encode');
        return new TextEncoder().encode(t);
      },
      confirmSaveAsBackup: () => {
        events.push('backupWarn');
        return false;
      },
      pickSaveFile: picker,
    });

    expect(result.saved).toBe(false);
    expect(result.abortedAt).toBe('backup-warning');
    expect(picker).not.toHaveBeenCalled();
    expect(events).toEqual(['editorConfig', 'lossyCheck', 'encode', 'backupWarn']);
  });

  it('backs up existing file BEFORE createWritable on normal overwrite, and aborts if backup cancel', async () => {
    const events: string[] = [];
    const existingHandle = createMockHandle(events, 'existing.txt');

    const okResult = await executeSafeSave({
      exportOnly: false,
      saveAs: false,
      existingHandle,
      isModified: true,
      saveWithoutChange: true,
      targetTitle: 'fallback.txt',
      hasSaveFilePicker: true,
      runMacros: async (name) => {
        events.push(`macro:${name}`);
        return { proceedSave: true };
      },
      buildTextToSave: (name) => {
        events.push(`editorConfig:${name}`);
        return { textToSave: 'UPDATED' };
      },
      confirmLossless: () => {
        events.push('lossyCheck');
        return true;
      },
      encode: (t) => {
        events.push('encode');
        return new TextEncoder().encode(t);
      },
      confirmSaveAsBackup: () => {
        events.push('backupWarn');
        return true;
      },
      backupExistingTarget: async (h) => {
        await h.getFile();
        events.push('backupOriginal');
        return true;
      },
    });

    expect(okResult.saved).toBe(true);
    expect(okResult.via).toBe('overwrite');
    expect(events).toEqual([
      'macro:existing.txt',
      'editorConfig:existing.txt',
      'lossyCheck',
      'encode',
      'getFile',
      'backupOriginal',
      'createWritable:replace',
      'write',
      'close',
    ]);

    // Backup failure + user cancel -> createWritable MUST NOT be called
    const cancelEvents: string[] = [];
    const cancelHandle = createMockHandle(cancelEvents, 'existing.txt');
    const cancelResult = await executeSafeSave({
      exportOnly: false,
      saveAs: false,
      existingHandle: cancelHandle,
      isModified: true,
      saveWithoutChange: true,
      targetTitle: 'existing.txt',
      hasSaveFilePicker: true,
      buildTextToSave: () => ({ textToSave: 'UPDATED' }),
      confirmLossless: () => true,
      encode: (t) => new TextEncoder().encode(t),
      confirmSaveAsBackup: () => true,
      backupExistingTarget: async () => {
        cancelEvents.push('backupOriginal:fail-cancel');
        return false;
      },
    });

    expect(cancelResult.saved).toBe(false);
    expect(cancelResult.abortedAt).toBe('overwrite-backup');
    expect(cancelHandle.createWritable).not.toHaveBeenCalled();
    expect(cancelEvents).toEqual(['backupOriginal:fail-cancel']);
  });

  it('calls writable.abort() when write fails in writeFileHandleAtomically', async () => {
    const events: string[] = [];
    const failingHandle = createMockHandle(events, 'broken.txt', {
      writeError: new Error('disk full'),
    });

    await expect(
      writeFileHandleAtomically(failingHandle, new TextEncoder().encode('DATA'))
    ).rejects.toThrow('disk full');

    expect(events).toEqual(['createWritable:replace', 'write', 'abort']);
  });

  it('skips unmodified normal overwrite when saveWithoutChange is false', async () => {
    const events: string[] = [];
    const existingHandle = createMockHandle(events, 'clean.txt');

    const result = await executeSafeSave({
      exportOnly: false,
      saveAs: false,
      existingHandle,
      isModified: false,
      saveWithoutChange: false,
      targetTitle: 'clean.txt',
      hasSaveFilePicker: true,
      runMacros: async () => {
        events.push('macro');
        return { proceedSave: true };
      },
      buildTextToSave: () => {
        events.push('editorConfig');
        return { textToSave: 'CLEAN' };
      },
      confirmLossless: () => true,
      encode: (t) => new TextEncoder().encode(t),
      confirmSaveAsBackup: () => true,
    });

    expect(result.saved).toBe(false);
    expect(result.abortedAt).toBe('skipped-unmodified');
    expect(events).toEqual([]);
    expect(existingHandle.createWritable).not.toHaveBeenCalled();
  });
});
