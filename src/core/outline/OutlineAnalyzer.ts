import type { TextBuffer } from '../buffer/TextBuffer';

/**
 * 本家サクラエディタ 32bit Ver. 2.4.3.7173 の EOutlineType 列挙値と完全一致するアウトライン解析種別
 * (sakura_core/types/CType.h: enum EOutlineType)
 */
export const SAKURA_OUTLINE_TYPES = {
  C: 0,
  CPP: 1,
  PLSQL: 2,
  TEXT: 3,
  JAVA: 4,
  COBOL: 5,
  ASM: 6,
  PERL: 7,
  VB: 8,
  WZTXT: 9,
  HTML: 10,
  TEX: 11,
  FILE: 12,      // ルールファイル(D)
  PYTHON: 13,
  ERLANG: 14,
  XML: 15,
  C_CPP: 16,
  FILETREE: 17,
} as const;

export type SakuraOutlineTypeId = (typeof SAKURA_OUTLINE_TYPES)[keyof typeof SAKURA_OUTLINE_TYPES];

/**
 * 本家 Ver. 2.4.3.7173「タイプ別設定 → スクリーン → アウトライン解析方法 → 標準ルール(B)」の選択肢
 * （Markdown 等の独自項目は追加せず、本家標準ルールのみを定義）
 */
export const SAKURA_STANDARD_OUTLINE_OPTIONS: ReadonlyArray<{ id: SakuraOutlineTypeId; key: string; label: string }> = [
  { id: SAKURA_OUTLINE_TYPES.C, key: 'c', label: 'C' },
  { id: SAKURA_OUTLINE_TYPES.CPP, key: 'cpp', label: 'C++' },
  { id: SAKURA_OUTLINE_TYPES.PLSQL, key: 'plsql', label: 'PL/SQL' },
  { id: SAKURA_OUTLINE_TYPES.TEXT, key: 'text', label: 'テキスト' },
  { id: SAKURA_OUTLINE_TYPES.JAVA, key: 'java', label: 'Java' },
  { id: SAKURA_OUTLINE_TYPES.COBOL, key: 'cobol', label: 'COBOL' },
  { id: SAKURA_OUTLINE_TYPES.ASM, key: 'asm', label: 'アセンブラ' },
  { id: SAKURA_OUTLINE_TYPES.PERL, key: 'perl', label: 'Perl' },
  { id: SAKURA_OUTLINE_TYPES.VB, key: 'vb', label: 'Visual Basic' },
  { id: SAKURA_OUTLINE_TYPES.WZTXT, key: 'wztxt', label: 'WZ階層付きテキスト' },
  { id: SAKURA_OUTLINE_TYPES.HTML, key: 'html', label: 'HTML' },
  { id: SAKURA_OUTLINE_TYPES.TEX, key: 'tex', label: 'TeX' },
  { id: SAKURA_OUTLINE_TYPES.PYTHON, key: 'python', label: 'Python' },
  { id: SAKURA_OUTLINE_TYPES.ERLANG, key: 'erlang', label: 'Erlang' },
  { id: SAKURA_OUTLINE_TYPES.XML, key: 'xml', label: 'XML' },
  { id: SAKURA_OUTLINE_TYPES.C_CPP, key: 'c_cpp', label: 'C/C++' },
  { id: SAKURA_OUTLINE_TYPES.FILETREE, key: 'filetree', label: 'ファイルツリー' },
];

export function outlineKeyToId(key: string | undefined, fallback: number = SAKURA_OUTLINE_TYPES.TEXT): number {
  const normalized = (key || '').trim().toLowerCase();
  if (normalized === 'file' || normalized === 'rule') return SAKURA_OUTLINE_TYPES.FILE;
  const found = SAKURA_STANDARD_OUTLINE_OPTIONS.find((o) => o.key === normalized);
  return found ? found.id : fallback;
}

export function outlineIdToKey(id: number | undefined): string {
  if (id === SAKURA_OUTLINE_TYPES.FILE) return 'file';
  const found = SAKURA_STANDARD_OUTLINE_OPTIONS.find((o) => o.id === id);
  return found ? found.key : 'text';
}

export function outlineIdToLabel(id: number | undefined): string {
  if (id === SAKURA_OUTLINE_TYPES.FILE) return 'ルールファイル';
  const found = SAKURA_STANDARD_OUTLINE_OPTIONS.find((o) => o.id === id);
  return found ? found.label : 'テキスト';
}

/**
 * Markdown 用 本家サクラエディタ互換アウトラインルールファイル (.rule)
 * 本家 Ver. 2.4.3.7173 のルールファイル書式 (;Mode=Regex + " /// " + ",Lv=N") に完全準拠
 */
export const DEFAULT_MARKDOWN_OUTLINE_RULE = [
  ';Mode=Regex',
  '// Markdown 見出しアウトライン解析ルール (サクラエディタ互換)',
  '^######\\s+(.*)$ /// $1,Lv=6',
  '^#####\\s+(.*)$ /// $1,Lv=5',
  '^####\\s+(.*)$ /// $1,Lv=4',
  '^###\\s+(.*)$ /// $1,Lv=3',
  '^##\\s+(.*)$ /// $1,Lv=2',
  '^#\\s+(.*)$ /// $1,Lv=1',
].join('\r\n') + '\r\n';

export interface OutlineItem {
  line: number;
  level: number;
  text: string;
  kind: 'header' | 'function' | 'class' | 'struct' | 'topic';
  groupName?: string;
}

export interface ParsedRuleEntry {
  pattern: string;
  regex?: RegExp;
  groupName: string;
  level: number;
  hasExplicitLevel: boolean;
}

export interface ParsedRuleFile {
  isRegexMode: boolean;
  rules: ParsedRuleEntry[];
}

function isSafeOutlineRegex(pattern: string): boolean {
  if (!pattern || pattern.length > 300) return false;
  // ネスト量指定子など極端な ReDoS パターンを防止
  if (/\([^)]*[+*][^)]*\)[+*?]/.test(pattern)) return false;
  return true;
}

/**
 * 本家サクラエディタ互換のアウトラインルールファイル (.rule / .rul) をパースする
 * 書式:
 *   ;Mode=Regex            (正規表現モード有効化、省略時は行頭一致モード)
 *   // コメント / ; コメント
 *   見出し文字列 /// グループ名[,Lv=階層]
 */
export function parseOutlineRuleFile(ruleText: string): ParsedRuleFile {
  const cleaned = (ruleText || '').replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r\n|\r|\n/);

  let isRegexMode = false;
  const rules: ParsedRuleEntry[] = [];
  const groupLevelMap = new Map<string, number>();

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (/^;\s*Mode\s*=\s*Regex\b/i.test(trimmed)) {
      isRegexMode = true;
      continue;
    }
    if (/^;\s*Mode\s*=\s*Normal\b/i.test(trimmed)) {
      isRegexMode = false;
      continue;
    }
    if (trimmed.startsWith('//') || trimmed.startsWith(';')) {
      continue;
    }

    const sepIdx = rawLine.indexOf('///');
    if (sepIdx === -1) continue;

    // 左辺: パターン（末尾の区切りスペースは除去するが、先頭スペースや意図的パターンは保持）
    const leftRaw = rawLine.slice(0, sepIdx).replace(/\s+$/, '');
    const pattern = isRegexMode ? leftRaw.trim() : leftRaw.trim();
    if (!pattern) continue;

    // 右辺: グループ名[,Lv=N]
    let rightRaw = rawLine.slice(sepIdx + 3).trim();
    let explicitLevel: number | null = null;
    const lvMatch = rightRaw.match(/,\s*Lv\s*=\s*(\d+)\s*$/i);
    if (lvMatch) {
      explicitLevel = Math.max(1, Math.min(10, parseInt(lvMatch[1], 10)));
      rightRaw = rightRaw.slice(0, lvMatch.index).trim();
    }

    const groupName = rightRaw || '見出し';
    let level: number;
    if (explicitLevel !== null) {
      level = explicitLevel;
    } else {
      if (!groupLevelMap.has(groupName)) {
        groupLevelMap.set(groupName, Math.min(10, groupLevelMap.size + 1));
      }
      level = groupLevelMap.get(groupName)!;
    }

    if (isRegexMode) {
      if (!isSafeOutlineRegex(pattern)) continue;
      try {
        const regex = new RegExp(pattern);
        rules.push({ pattern, regex, groupName, level, hasExplicitLevel: explicitLevel !== null });
      } catch {
        // 不正な正規表現行は無視
      }
    } else {
      rules.push({ pattern, groupName, level, hasExplicitLevel: explicitLevel !== null });
    }
  }

  return { isRegexMode, rules };
}

/**
 * ルールファイル (.rule / .rul) を使ってドキュメントをアウトライン解析する
 */
export function analyzeOutlineWithRuleFile(buffer: TextBuffer, ruleText: string): OutlineItem[] {
  const parsed = parseOutlineRuleFile(ruleText);
  if (parsed.rules.length === 0) return [];

  const result: OutlineItem[] = [];
  const lineCount = buffer.getLineCount();

  for (let i = 0; i < lineCount; i++) {
    const line = buffer.getLine(i);
    const trimmed = line.trim();
    if (!trimmed) continue;

    for (const rule of parsed.rules) {
      if (parsed.isRegexMode && rule.regex) {
        const m = rule.regex.exec(line);
        if (!m) continue;

        let displayText: string;
        if (/\$\d|\$&/.test(rule.groupName)) {
          displayText = rule.groupName
            .replace(/\$&/g, m[0] || '')
            .replace(/\$(\d)/g, (_, idxStr) => m[parseInt(idxStr, 10)] ?? '')
            .trim();
        } else {
          displayText = (m[1] ?? trimmed).trim();
        }
        result.push({
          line: i + 1,
          level: rule.level,
          text: displayText || trimmed,
          kind: 'header',
          groupName: rule.groupName,
        });
        break;
      } else if (!parsed.isRegexMode) {
        if (trimmed.startsWith(rule.pattern)) {
          result.push({
            line: i + 1,
            level: rule.level,
            text: trimmed,
            kind: 'topic',
            groupName: rule.groupName,
          });
          break;
        }
      }
    }
  }

  return result;
}

/**
 * 本家サクラエディタ Ver. 2.4.3.7173 の標準ルール (EOutlineType) またはルールファイルで解析する
 */
export function analyzeOutline(
  buffer: TextBuffer,
  outlineTypeId: number,
  ruleFileContent?: string
): OutlineItem[] {
  // ルールファイル (OUTLINE_FILE = 12)
  if (outlineTypeId === SAKURA_OUTLINE_TYPES.FILE) {
    return ruleFileContent ? analyzeOutlineWithRuleFile(buffer, ruleFileContent) : [];
  }

  const result: OutlineItem[] = [];
  const lineCount = buffer.getLineCount();

  for (let i = 0; i < lineCount; i++) {
    const line = buffer.getLine(i);
    const trimmed = line.trim();
    if (!trimmed) continue;

    switch (outlineTypeId) {
      case SAKURA_OUTLINE_TYPES.C:
      case SAKURA_OUTLINE_TYPES.CPP:
      case SAKURA_OUTLINE_TYPES.C_CPP: {
        const nsOrClass = trimmed.match(/^(namespace|class|struct|enum(?:\s+class)?)\s+([a-zA-Z_][a-zA-Z0-9_:]*)/);
        if (nsOrClass) {
          result.push({
            line: i + 1,
            level: nsOrClass[1] === 'namespace' ? 1 : 2,
            text: `${nsOrClass[1]} ${nsOrClass[2]}`,
            kind: nsOrClass[1].startsWith('struct') ? 'struct' : 'class',
          });
          break;
        }
        const funcMatch = trimmed.match(/^([a-zA-Z0-9_&*:<>\s]+?)\s+([a-zA-Z_~][a-zA-Z0-9_:~]*)\s*\(([^;]*)\)\s*(const)?\s*\{?$/);
        if (
          funcMatch &&
          !trimmed.endsWith(';') &&
          !/^(if|while|for|switch|catch|return|else)\b/.test(trimmed)
        ) {
          result.push({
            line: i + 1,
            level: 2,
            text: `${funcMatch[2]}()`,
            kind: 'function',
          });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.JAVA: {
        const cls = trimmed.match(/^(?:public|private|protected|abstract|final|static|\s)*(class|interface|enum|record)\s+([a-zA-Z_][a-zA-Z0-9_]*)/);
        if (cls) {
          result.push({ line: i + 1, level: 1, text: `${cls[1]} ${cls[2]}`, kind: 'class' });
          break;
        }
        const mtd = trimmed.match(/^(?:public|private|protected|static|final|synchronized|abstract|\s)+[a-zA-Z0-9_<>[\]]+\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\([^;]*\)\s*(?:throws\s+[^{]+)?\{?$/);
        if (mtd && !/^(if|while|for|switch|catch)\b/.test(mtd[1])) {
          result.push({ line: i + 1, level: 2, text: `${mtd[1]}()`, kind: 'function' });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.PLSQL: {
        const sql = trimmed.match(/^(?:CREATE\s+(?:OR\s+REPLACE\s+)?)?(PROCEDURE|FUNCTION|PACKAGE(?:\s+BODY)?|TRIGGER)\s+([a-zA-Z0-9_."$#]+)/i);
        if (sql) {
          result.push({ line: i + 1, level: 1, text: `${sql[1].toUpperCase()} ${sql[2]}`, kind: 'function' });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.COBOL: {
        const cob = trimmed.match(/^([A-Z0-9-]+)\s+(DIVISION|SECTION)\b/i);
        if (cob) {
          result.push({
            line: i + 1,
            level: cob[2].toUpperCase() === 'DIVISION' ? 1 : 2,
            text: `${cob[1]} ${cob[2]}`,
            kind: 'header',
          });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.ASM: {
        const proc = trimmed.match(/^([a-zA-Z_.$@?][a-zA-Z0-9_.$@?]*)\s+(PROC|MACRO)\b/i);
        if (proc) {
          result.push({ line: i + 1, level: 1, text: `${proc[1]} (${proc[2]})`, kind: 'function' });
          break;
        }
        const lbl = line.match(/^([a-zA-Z_.$@?][a-zA-Z0-9_.$@?]*):/);
        if (lbl) {
          result.push({ line: i + 1, level: 2, text: `${lbl[1]}:`, kind: 'topic' });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.PERL: {
        const pkg = trimmed.match(/^package\s+([a-zA-Z0-9_:]+)/);
        if (pkg) {
          result.push({ line: i + 1, level: 1, text: `package ${pkg[1]}`, kind: 'class' });
          break;
        }
        const sub = trimmed.match(/^sub\s+([a-zA-Z_][a-zA-Z0-9_]*)/);
        if (sub) {
          result.push({ line: i + 1, level: 2, text: `sub ${sub[1]}`, kind: 'function' });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.VB: {
        const vb = trimmed.match(/^(?:Public|Private|Friend|Protected|Static|\s)*(Class|Module|Interface|Sub|Function|Property)\s+([a-zA-Z_][a-zA-Z0-9_]*)/i);
        if (vb) {
          const isContainer = /^(class|module|interface)$/i.test(vb[1]);
          result.push({
            line: i + 1,
            level: isContainer ? 1 : 2,
            text: `${vb[1]} ${vb[2]}`,
            kind: isContainer ? 'class' : 'function',
          });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.WZTXT: {
        // 本家 WZ 階層付きテキスト: 行頭のピリオド数 (., .., ...) が階層レベル
        const wz = line.match(/^(\.{1,10})\s*(.+)$/);
        if (wz) {
          result.push({
            line: i + 1,
            level: wz[1].length,
            text: wz[2].trim(),
            kind: 'header',
          });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.HTML: {
        const h = trimmed.match(/<h([1-6])\b[^>]*>(.*?)<\/h\1>/i);
        if (h) {
          result.push({
            line: i + 1,
            level: parseInt(h[1], 10),
            text: `<h${h[1]}> ${h[2].replace(/<[^>]+>/g, '').trim()}`,
            kind: 'header',
          });
          break;
        }
        const title = trimmed.match(/<title\b[^>]*>(.*?)<\/title>/i);
        if (title) {
          result.push({
            line: i + 1,
            level: 1,
            text: `<title> ${title[1].trim()}`,
            kind: 'header',
          });
          break;
        }
        const idTag = trimmed.match(/<(section|article|header|footer|nav|main|div|form)\b[^>]*\bid=["']([^"']+)["']/i);
        if (idTag) {
          result.push({
            line: i + 1,
            level: 2,
            text: `<${idTag[1]}#${idTag[2]}>`,
            kind: 'topic',
          });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.TEX: {
        const tex = trimmed.match(/^\\(part|chapter|section|subsection|subsubsection|paragraph)\*?\{([^}]*)\}/);
        if (tex) {
          const lvlMap: Record<string, number> = {
            part: 1, chapter: 1, section: 2, subsection: 3, subsubsection: 4, paragraph: 5,
          };
          result.push({
            line: i + 1,
            level: lvlMap[tex[1]] || 1,
            text: tex[2].trim() || `\\${tex[1]}`,
            kind: 'header',
          });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.PYTHON: {
        const py = line.match(/^(\s*)(?:async\s+)?(def|class)\s+([a-zA-Z_][a-zA-Z0-9_]*)/);
        if (py) {
          const level = Math.floor(py[1].length / 4) + 1;
          result.push({
            line: i + 1,
            level,
            text: py[2] === 'class' ? `class ${py[3]}` : `def ${py[3]}()`,
            kind: py[2] === 'class' ? 'class' : 'function',
          });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.ERLANG: {
        const mod = trimmed.match(/^-module\(([^)]+)\)/);
        if (mod) {
          result.push({ line: i + 1, level: 1, text: `-module(${mod[1]})`, kind: 'class' });
          break;
        }
        const erlFn = line.match(/^([a-z][a-zA-Z0-9_@]*)\s*\([^)]*\)\s*(?:when\s+[^-]+)?->/);
        if (erlFn) {
          result.push({ line: i + 1, level: 2, text: `${erlFn[1]}()`, kind: 'function' });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.XML: {
        const xml = line.match(/^(\s*)<([a-zA-Z_][\w:.-]*)(?:\s[^>]*)?>/);
        if (xml && !trimmed.startsWith('</') && !trimmed.startsWith('<?') && !trimmed.startsWith('<!')) {
          const level = Math.min(10, Math.floor(xml[1].length / 2) + 1);
          result.push({ line: i + 1, level, text: `<${xml[2]}>`, kind: 'topic' });
        }
        break;
      }

      case SAKURA_OUTLINE_TYPES.TEXT:
      case SAKURA_OUTLINE_TYPES.FILETREE:
      default: {
        // 本家「テキスト」トピック解析: 見出し記号・章番号・括弧見出し（Markdown # はルールファイル側で扱う）
        if (/^[■◆●◎▼▽★☆□◇○]/.test(trimmed)) {
          result.push({ line: i + 1, level: 1, text: trimmed, kind: 'topic' });
        } else if (/^【[^】]+】/.test(trimmed)) {
          result.push({ line: i + 1, level: 1, text: trimmed, kind: 'topic' });
        } else if (/^第[0-9０-９一二三四五六七八九十]+[章節部編項]/.test(trimmed)) {
          result.push({ line: i + 1, level: 1, text: trimmed, kind: 'header' });
        } else if (/^(?:[0-9]{1,2}\.[0-9]{1,2}(?:\.[0-9]{1,2})?|[（(][0-9０-９]+[)）]|[①-⑳])\s*\S/.test(trimmed)) {
          const dots = (trimmed.match(/^[0-9.]+/)?.[0].match(/\./g) || []).length;
          result.push({ line: i + 1, level: Math.min(4, Math.max(1, dots + 1)), text: trimmed, kind: 'topic' });
        } else if (/^\[[^\]]+\]\s*$/.test(trimmed)) {
          result.push({ line: i + 1, level: 1, text: trimmed, kind: 'topic' });
        }
        break;
      }
    }
  }

  return result;
}
