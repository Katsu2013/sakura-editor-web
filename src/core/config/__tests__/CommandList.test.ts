import { describe, it, expect } from 'vitest';
import { ALL_COMMANDS } from '../CommandList';
import appSrc from '../../../App.tsx?raw';

describe('CommandList parity with App.tsx handleExecuteCommand', () => {
  it('has unique IDs and matches all executable command groups bidirectionally', () => {
    const ids = ALL_COMMANDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ALL_COMMANDS.length).toBeGreaterThanOrEqual(133);

    const startIdx = appSrc.indexOf('const handleExecuteCommand = (cmdId: string) => {');
    expect(startIdx).toBeGreaterThan(-1);
    const endIdx = appSrc.indexOf('default:', startIdx);
    const bodyLines = appSrc.slice(startIdx, endIdx).split(/\r?\n/);

    const groups: string[][] = [];
    let cur: string[] = [];
    for (const line of bodyLines) {
      const m = line.match(/^\s*case\s+'([^']+)':\s*(.*)$/);
      if (m) {
        cur.push(m[1]);
        if (m[2].trim()) {
          groups.push(cur);
          cur = [];
        }
      } else if (cur.length > 0 && /break;|return;/.test(line)) {
        groups.push(cur);
        cur = [];
      }
    }

    const listSet = new Set(ids);
    const allAliasSet = new Set(groups.flat());

    // Every CommandList entry must be handled in handleExecuteCommand
    const dead = ids.filter((id) => !allAliasSet.has(id));
    expect(dead).toEqual([]);

    // Every executable command group must have at least one alias listed in CommandList
    const missing = groups.filter((g) => !g.some((a) => listSet.has(a)));
    expect(missing).toEqual([]);
  });
});
