import { describe, it, expect, vi } from 'vitest';
import {
  executeSafeDirectorySave,
  executeSafeSave,
  isTransientActivationError,
  validateSaveFileName,
  writeFileHandleAtomically,
  type DirectoryHandleLike,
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

  it('Path A: checks existing non-destructively, resolves macro/EditorConfig with ACTUAL name, backs up before write, and replaces atomically', async () => {
    const events: string[] = [];
    let currentDiskContent = 'ORIGINAL_CONTENT';
    const existingHandle: FileHandleLike = {
      name: 'real-name.ts',
      getFile: vi.fn(async () => {
        events.push('getFile');
        return {
          name: 'real-name.ts',
          size: currentDiskContent.length,
          arrayBuffer: async () => new TextEncoder().encode(currentDiskContent).buffer,
        };
      }),
      createWritable: vi.fn(async (opts?: { keepExistingData?: boolean }) => {
        events.push(`createWritable:${opts?.keepExistingData === false ? 'replace' : 'keep'}`);
        let staged = '';
        return {
          write: vi.fn(async (data: Uint8Array) => {
            events.push('write');
            staged = new TextDecoder().decode(data);
          }),
          close: vi.fn(async () => {
            events.push('close');
            currentDiskContent = staged;
          }),
          abort: vi.fn(async () => {
            events.push('abort');
          }),
        };
      }),
    };
    const dirHandle: DirectoryHandleLike = {
      name: 'MyProject',
      getFileHandle: vi.fn(async (name, opts) => {
        events.push(`getFileHandle:${name}:create=${Boolean(opts?.create)}`);
        return existingHandle;
      }),
    };

    const result = await executeSafeDirectorySave({
      directoryHandle: dirHandle,
      fileName: 'real-name.ts',
      exportOnly: false,
      confirmOverwrite: (_h, name) => {
        events.push(`overwriteConfirm:${name}`);
        return true;
      },
      runMacros: async (actualName) => {
        events.push(`macro:${actualName}`);
        return { proceedSave: true };
      },
      buildTextToSave: (actualName) => {
        events.push(`editorConfig:${actualName}`);
        return { textToSave: 'NEW_CONTENT' };
      },
      confirmLossless: () => {
        events.push('lossyCheck');
        return true;
      },
      encode: (t) => {
        events.push('encode');
        return new TextEncoder().encode(t);
      },
      backupExistingTarget: async (h) => {
        await h.getFile();
        events.push('backupOriginal');
        return true;
      },
    });

    expect(result.saved).toBe(true);
    expect(result.via).toBe('directory');
    expect(currentDiskContent).toBe('NEW_CONTENT');
    expect(events).toEqual([
      'getFileHandle:real-name.ts:create=false',
      'overwriteConfirm:real-name.ts',
      'macro:real-name.ts',
      'editorConfig:real-name.ts',
      'lossyCheck',
      'encode',
      'getFile',
      'backupOriginal',
      'createWritable:replace',
      'write',
      'close',
    ]);
  });

  it('Path A: preserves original bytes on QuotaExceededError during write() or close() and aborts writable', async () => {
    for (const failAt of ['write', 'close'] as const) {
      const events: string[] = [];
      let currentDiskContent = 'KEEP_ORIGINAL';
      const existingHandle: FileHandleLike = {
        name: 'data.txt',
        getFile: vi.fn(async () => ({
          name: 'data.txt',
          size: currentDiskContent.length,
          arrayBuffer: async () => new TextEncoder().encode(currentDiskContent).buffer,
        })),
        createWritable: vi.fn(async () => {
          let staged = '';
          return {
            write: vi.fn(async (data: Uint8Array) => {
              events.push('write');
              if (failAt === 'write') {
                throw Object.assign(new Error('quota exceeded'), { name: 'QuotaExceededError' });
              }
              staged = new TextDecoder().decode(data);
            }),
            close: vi.fn(async () => {
              events.push('close');
              if (failAt === 'close') {
                throw Object.assign(new Error('quota exceeded on close'), { name: 'QuotaExceededError' });
              }
              currentDiskContent = staged;
            }),
            abort: vi.fn(async () => {
              events.push('abort');
            }),
          };
        }),
      };
      const dirHandle: DirectoryHandleLike = {
        name: 'DocsSub',
        getFileHandle: vi.fn(async () => existingHandle),
      };

      await expect(
        executeSafeDirectorySave({
          directoryHandle: dirHandle,
          fileName: 'data.txt',
          exportOnly: false,
          confirmOverwrite: () => true,
          buildTextToSave: () => ({ textToSave: 'REPLACED' }),
          confirmLossless: () => true,
          encode: (t) => new TextEncoder().encode(t),
        })
      ).rejects.toThrow(/quota exceeded/);

      expect(events).toContain('abort');
      expect(currentDiskContent).toBe('KEEP_ORIGINAL');
    }
  });

  it('Path A: does nothing when overwrite confirmation is declined or file does not exist and lossy is canceled', async () => {
    const events: string[] = [];
    const existingHandle = createMockHandle(events, 'exists.txt');
    const dirWithExisting: DirectoryHandleLike = {
      name: 'Sub',
      getFileHandle: vi.fn(async () => existingHandle),
    };

    const declined = await executeSafeDirectorySave({
      directoryHandle: dirWithExisting,
      fileName: 'exists.txt',
      exportOnly: false,
      confirmOverwrite: () => false,
      runMacros: async () => {
        events.push('macro');
        return { proceedSave: true };
      },
      buildTextToSave: () => ({ textToSave: 'X' }),
      confirmLossless: () => true,
      encode: (t) => new TextEncoder().encode(t),
    });
    expect(declined.saved).toBe(false);
    expect(declined.abortedAt).toBe('overwrite-declined');
    expect(events).toEqual([]);
    expect(existingHandle.createWritable).not.toHaveBeenCalled();

    const dirNewFile: DirectoryHandleLike = {
      name: 'Sub',
      getFileHandle: vi.fn(async (_name, opts) => {
        if (!opts?.create) {
          throw Object.assign(new Error('not found'), { name: 'NotFoundError' });
        }
        events.push('createNewFile');
        return createMockHandle(events, 'new.txt');
      }),
    };
    const canceledLossy = await executeSafeDirectorySave({
      directoryHandle: dirNewFile,
      fileName: 'new.txt',
      exportOnly: false,
      confirmOverwrite: () => true,
      buildTextToSave: () => ({ textToSave: '😀' }),
      confirmLossless: () => false,
      encode: () => new Uint8Array(),
    });
    expect(canceledLossy.saved).toBe(false);
    expect(canceledLossy.abortedAt).toBe('lossy');
    expect(events).toEqual([]);
  });

  it('Path A: validates filename to prevent path separators and traversal', () => {
    expect(validateSaveFileName('ok.txt').valid).toBe(true);
    expect(validateSaveFileName('').valid).toBe(false);
    expect(validateSaveFileName('..').valid).toBe(false);
    expect(validateSaveFileName('sub/file.txt').valid).toBe(false);
    expect(validateSaveFileName('a:b.txt').valid).toBe(false);
  });

  it('Path B: surfaces picker-activation-lost for transient activation SecurityError and retries cleanly with prePrepared payload', async () => {
    const gestureErr = Object.assign(
      new Error("Failed to execute 'showSaveFilePicker' on 'Window': Must be handling a user gesture to show a file picker."),
      { name: 'SecurityError' }
    );
    expect(isTransientActivationError(gestureErr)).toBe(true);
    expect(isTransientActivationError(Object.assign(new Error('blocked folder'), { name: 'SecurityError' }))).toBe(false);

    const events: string[] = [];
    const firstTry = await executeSafeSave({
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
        events.push('build');
        return { textToSave: 'PREPARED' };
      },
      confirmLossless: () => {
        events.push('lossy');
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
      pickSaveFile: async () => {
        events.push('picker');
        throw gestureErr;
      },
    });

    expect(firstTry.saved).toBe(false);
    expect(firstTry.abortedAt).toBe('picker-activation-lost');
    expect(firstTry.encoded).toBeDefined();

    // Retry with prePrepared payload skips slow macro/lossy/encode/backupWarn and calls picker immediately
    const retryEvents: string[] = [];
    const mockTarget = createMockHandle(retryEvents, 'picked.txt');
    const retryResult = await executeSafeSave({
      exportOnly: false,
      saveAs: true,
      isModified: true,
      saveWithoutChange: true,
      targetTitle: 'doc.txt',
      hasSaveFilePicker: true,
      prePrepared: { textToSave: firstTry.textToSave!, encoded: firstTry.encoded! },
      runMacros: async () => {
        retryEvents.push('macro');
        return { proceedSave: true };
      },
      buildTextToSave: () => {
        retryEvents.push('build');
        return { textToSave: 'SHOULD_NOT_RUN' };
      },
      confirmLossless: () => {
        retryEvents.push('lossy');
        return true;
      },
      encode: () => {
        retryEvents.push('encode');
        return new Uint8Array();
      },
      confirmSaveAsBackup: () => {
        retryEvents.push('backupWarn');
        return true;
      },
      pickSaveFile: async () => {
        retryEvents.push('picker');
        return mockTarget;
      },
    });

    expect(retryResult.saved).toBe(true);
    expect(retryResult.via).toBe('picker');
    expect(retryEvents).toEqual(['picker', 'createWritable:replace', 'write', 'close']);
  });
});
