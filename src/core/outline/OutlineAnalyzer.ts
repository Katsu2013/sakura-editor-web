import type { TextBuffer } from '../buffer/TextBuffer';
import { SearchEngine } from '../search/SearchEngine';

/**
 * 本家サクラエディタ 32bit Ver. 2.4.3.7173 の EOutlineType 列挙値と完全一致するアウトライン解析種別
 * (sakura_core/types/CType.h: enum EOutlineType)
 */
export const SAKURA_OUTLINE_TYPES = {
  C: 0,
  C_CPP: 1,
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
  CPP: 16,
  FILETREE: 20, // 本家 CType.h: OUTLINE_CODEMAX=17, OUTLINE_BOOKMARK=18, OUTLINE_PLUGIN=19, OUTLINE_FILETREE=20
} as const;

export type SakuraOutlineTypeId = (typeof SAKURA_OUTLINE_TYPES)[keyof typeof SAKURA_OUTLINE_TYPES];

/**
 * 本家 Ver. 2.4.3.7173「タイプ別設定 → スクリーン → アウトライン解析方法 → 標準ルール(B)」の選択肢
 * （Markdown 等の独自項目は追加せず、本家標準ルールのみを定義）
 */
export const SAKURA_STANDARD_OUTLINE_OPTIONS: ReadonlyArray<{ id: SakuraOutlineTypeId; key: string; label: string }> = [
  { id: SAKURA_OUTLINE_TYPES.C, key: 'c', label: 'C' },
  { id: SAKURA_OUTLINE_TYPES.C_CPP, key: 'c_cpp', label: 'C/C++' },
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
  { id: SAKURA_OUTLINE_TYPES.CPP, key: 'cpp', label: 'C++' },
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

export type OutlineRuleMode = 'normal' | 'regex' | 'regexReplace';

export interface ParsedRuleEntry {
  pattern: string;
  regex?: RegExp;
  replacement?: string;
  mode: OutlineRuleMode;
  groupName: string;
  level: number;
  hasExplicitLevel: boolean;
  isExcept?: boolean;
}

export interface ParsedRuleFile {
  isRegexMode: boolean;
  mode: OutlineRuleMode;
  rules: ParsedRuleEntry[];
  exceptRules: ParsedRuleEntry[];
}

function isSafeOutlineRegex(pattern: string): boolean {
  if (!pattern || pattern.length > 300) return false;
  return SearchEngine.validateRegexSafety(pattern).safe;
}

function parseGroupAndLevel(
  rawRight: string,
  groupLevelMap: Map<string, number>
): { groupName: string; level: number; hasExplicitLevel: boolean; isExcept: boolean } {
  let right = rawRight.trim();
  let explicitLevel: number | null = null;
  const lvMatch = right.match(/,\s*Lv\s*=\s*(\d+)\s*$/i);
  if (lvMatch) {
    explicitLevel = Math.max(1, Math.min(10, parseInt(lvMatch[1], 10)));
    right = right.slice(0, lvMatch.index).trim();
  }

  const isExcept = /^except$/i.test(right);
  const groupName = right || '見出し';
  if (isExcept) {
    return { groupName: 'Except', level: 1, hasExplicitLevel: false, isExcept: true };
  }

  let level: number;
  if (explicitLevel !== null) {
    level = explicitLevel;
  } else {
    if (!groupLevelMap.has(groupName)) {
      groupLevelMap.set(groupName, Math.min(10, groupLevelMap.size + 1));
    }
    level = groupLevelMap.get(groupName)!;
  }

  return { groupName, level, hasExplicitLevel: explicitLevel !== null, isExcept: false };
}

/**
 * 本家サクラエディタ互換のアウトラインルールファイル (.rule / .rul) をパースする
 * 書式 (HLP000074):
 *   ;Mode=Normal           (行頭一致モード、既定)
 *   ;Mode=Regex            (正規表現モード: パターン /// グループ名[,Lv=階層])
 *   ;Mode=RegexReplace     (正規表現置換モード: パターン /// 置換文字列 /// グループ名[,Lv=階層])
 *   // コメント / ; コメント
 *   除外ルール: グループ名に Except を指定（一致ルールより高優先で該当行を除外）
 */
export function parseOutlineRuleFile(ruleText: string): ParsedRuleFile {
  const cleaned = (ruleText || '').replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r\n|\r|\n/);

  let mode: OutlineRuleMode = 'normal';
  const rules: ParsedRuleEntry[] = [];
  const exceptRules: ParsedRuleEntry[] = [];
  const groupLevelMap = new Map<string, number>();

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (/^;\s*Mode\s*=\s*RegexReplace\b/i.test(trimmed)) {
      mode = 'regexReplace';
      continue;
    }
    if (/^;\s*Mode\s*=\s*Regex\b/i.test(trimmed)) {
      mode = 'regex';
      continue;
    }
    if (/^;\s*Mode\s*=\s*Normal\b/i.test(trimmed)) {
      mode = 'normal';
      continue;
    }
    if (trimmed.startsWith(';') || trimmed.startsWith('//')) {
      continue;
    }

    const sepIdx = rawLine.indexOf('///');
    if (sepIdx === -1) continue;

    if (mode === 'regexReplace') {
      const secondSepIdx = rawLine.indexOf('///', sepIdx + 3);
      const pattern = rawLine.slice(0, sepIdx).replace(/\s+$/, '').trim();
      if (!pattern || !isSafeOutlineRegex(pattern)) continue;

      let replacement: string | undefined;
      let rightRaw: string;
      let entryMode: OutlineRuleMode = 'regexReplace';

      if (secondSepIdx !== -1) {
        replacement = rawLine.slice(sepIdx + 3, secondSepIdx).trim();
        rightRaw = rawLine.slice(secondSepIdx + 3).trim();
      } else {
        // 2欄形式 (例: pattern /// Except) もフォールバック許容
        rightRaw = rawLine.slice(sepIdx + 3).trim();
        entryMode = 'regex';
      }

      const meta = parseGroupAndLevel(rightRaw, groupLevelMap);
      try {
        const regex = new RegExp(pattern);
        const entry: ParsedRuleEntry = {
          pattern,
          regex,
          replacement,
          mode: entryMode,
          groupName: meta.groupName,
          level: meta.level,
          hasExplicitLevel: meta.hasExplicitLevel,
          isExcept: meta.isExcept,
        };
        if (meta.isExcept) exceptRules.push(entry);
        else rules.push(entry);
      } catch {
        // 不正な正規表現行は無視
      }
      continue;
    }

    const pattern = rawLine.slice(0, sepIdx).replace(/\s+$/, '').trim();
    if (!pattern) continue;

    const rightRaw = rawLine.slice(sepIdx + 3).trim();
    const meta = parseGroupAndLevel(rightRaw, groupLevelMap);

    if (mode === 'regex') {
      if (!isSafeOutlineRegex(pattern)) continue;
      try {
        const regex = new RegExp(pattern);
        const entry: ParsedRuleEntry = {
          pattern,
          regex,
          mode: 'regex',
          groupName: meta.groupName,
          level: meta.level,
          hasExplicitLevel: meta.hasExplicitLevel,
          isExcept: meta.isExcept,
        };
        if (meta.isExcept) exceptRules.push(entry);
        else rules.push(entry);
      } catch {
        // 不正な正規表現行は無視
      }
    } else {
      const entry: ParsedRuleEntry = {
        pattern,
        mode: 'normal',
        groupName: meta.groupName,
        level: meta.level,
        hasExplicitLevel: meta.hasExplicitLevel,
        isExcept: meta.isExcept,
      };
      if (meta.isExcept) exceptRules.push(entry);
      else rules.push(entry);
    }
  }

  return {
    isRegexMode: mode === 'regex' || mode === 'regexReplace',
    mode,
    rules,
    exceptRules,
  };
}

function expandRegexReplacement(replacement: string, match: RegExpExecArray): string {
  return replacement.replace(/\$\$|\$&|\$(\d)|\\(\d)/g, (tok, d1, d2) => {
    if (tok === '$$') return '$';
    if (tok === '$&') return match[0] ?? '';
    const idx = parseInt(d1 ?? d2, 10);
    if (idx === 0) return match[0] ?? '';
    return match[idx] ?? '';
  });
}

function matchesRuleLine(rule: ParsedRuleEntry, line: string, trimmed: string): RegExpExecArray | boolean | null {
  if (rule.mode === 'normal') {
    return trimmed.startsWith(rule.pattern);
  }
  if (!rule.regex) return null;
  rule.regex.lastIndex = 0;
  return rule.regex.exec(line);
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

    // 1. Except 除外ルールを最優先評価（定義順に関わらず一致ルールより優先）
    let isExcluded = false;
    for (const exRule of parsed.exceptRules) {
      if (matchesRuleLine(exRule, line, trimmed)) {
        isExcluded = true;
        break;
      }
    }
    if (isExcluded) continue;

    // 2. 一致ルールを定義順に評価
    for (const rule of parsed.rules) {
      if (rule.mode === 'regexReplace' && rule.regex) {
        rule.regex.lastIndex = 0;
        const m = rule.regex.exec(line);
        if (!m) continue;

        const repl = rule.replacement ?? '';
        const replaced =
          line.slice(0, m.index) +
          expandRegexReplacement(repl, m) +
          line.slice(m.index + m[0].length);
        const displayText = replaced.trim();

        result.push({
          line: i + 1,
          level: rule.level,
          text: displayText || trimmed,
          kind: 'header',
          groupName: rule.groupName,
        });
        break;
      } else if (rule.mode === 'regex' && rule.regex) {
        rule.regex.lastIndex = 0;
        const m = rule.regex.exec(line);
        if (!m) continue;

        let displayText: string;
        if (/\$\d|\$&/.test(rule.groupName)) {
          displayText = rule.groupName
            .replace(/\$&|\$(\d)/g, (tok, idxStr) => {
              if (tok === '$&') return m[0] || '';
              return m[parseInt(idxStr, 10)] ?? '';
            })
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
      } else if (rule.mode === 'normal') {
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

const C_CONTROL_KEYWORDS = new Set([
  'if',
  'else',
  'while',
  'for',
  'switch',
  'catch',
  'do',
  'case',
  'return',
  'sizeof',
  'alignof',
  'decltype',
  'typeid',
  'new',
  'delete',
  'throw',
  'static_assert',
  'co_return',
  'co_yield',
  'typedef',
  'using',
]);

/**
 * 1行から C/C++ のブロックコメント・行コメント・文字列/文字リテラルを除去して
 * コード骨格のみを取り出す（ブロックコメント状態を跨行で維持）
 */
function stripCCommentsAndLiterals(
  line: string,
  state: { inBlockComment: boolean }
): string {
  const out: string[] = [];
  let i = 0;
  const len = line.length;

  while (i < len) {
    if (state.inBlockComment) {
      const closeIdx = line.indexOf('*/', i);
      if (closeIdx === -1) {
        return out.join('');
      }
      state.inBlockComment = false;
      out.push(' ');
      i = closeIdx + 2;
      continue;
    }

    const ch = line[i];
    const next = i + 1 < len ? line[i + 1] : '';

    if (ch === '/' && next === '*') {
      state.inBlockComment = true;
      out.push(' ');
      i += 2;
      continue;
    }

    if (ch === '/' && next === '/') {
      break;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      out.push(quote);
      i++;
      while (i < len) {
        if (line[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (line[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      out.push(quote);
      continue;
    }

    out.push(ch);
    i++;
  }

  return out.join('');
}

function findMatchingParenIndex(text: string, openIdx: number): { closeIdx: number; depth: number } {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') {
      depth--;
      if (depth === 0) return { closeIdx: i, depth: 0 };
    }
  }
  return { closeIdx: -1, depth };
}

function extractCFunctionName(headerBeforeParen: string): string | null {
  const trimmed = headerBeforeParen.trim();
  if (!trimmed) return null;
  if (/[=;{}?]/.test(trimmed)) return null;

  // operator() / operator[] / operator+ 等を優先判定
  const opMatch = trimmed.match(/((?:[a-zA-Z_][a-zA-Z0-9_]*::)*operator\s*(?:\(\)|\[\]|[^\s(]+))\s*$/);
  if (opMatch) {
    return opMatch[1].replace(/\s+/g, '');
  }

  const nameMatch = trimmed.match(/([a-zA-Z_~][a-zA-Z0-9_:~]*)\s*$/);
  if (!nameMatch) return null;

  const fullName = nameMatch[1];
  const baseName = fullName.includes('::')
    ? fullName.slice(fullName.lastIndexOf('::') + 2)
    : fullName;

  if (C_CONTROL_KEYWORDS.has(baseName)) return null;

  const beforeName = trimmed.slice(0, nameMatch.index).trim();
  if (beforeName) {
    const firstWord = beforeName.match(/^([a-zA-Z_][a-zA-Z0-9_]*)/)?.[1];
    if (firstWord && C_CONTROL_KEYWORDS.has(firstWord)) return null;
  }

  return fullName;
}

/**
 * C / C++ 標準アウトライン解析
 * - ブロックコメント・行コメント・文字列/文字リテラル内の疑似宣言を除外
 * - 1行インライン関数 (void f() {})、コンストラクタ/デストラクタ (MyClass::MyClass() {)、
 *   複数行引数宣言 (int f(\n  int a) {)、Allman スタイル改行 '{' を検出
 */
function analyzeCStyleOutline(buffer: TextBuffer): OutlineItem[] {
  const result: OutlineItem[] = [];
  const lineCount = buffer.getLineCount();
  const lexState = { inBlockComment: false };

  interface PendingFuncDecl {
    startLine: number;
    name: string;
    text: string;
    openParenIdx: number;
    waitingForBrace: boolean;
  }

  let pending: PendingFuncDecl | null = null;

  const checkCompleteDecl = (decl: PendingFuncDecl): 'emitted' | 'discard' | 'pending' => {
    const { closeIdx } = findMatchingParenIndex(decl.text, decl.openParenIdx);
    if (closeIdx === -1) {
      // 閉じ括弧未到達。文末 ';' が混入していたら破棄
      if (decl.text.includes(';') || decl.text.includes('{')) return 'discard';
      return 'pending';
    }

    const afterParen = decl.text.slice(closeIdx + 1).trim();
    const braceIdx = afterParen.indexOf('{');
    const semiIdx = afterParen.indexOf(';');

    if (braceIdx !== -1 && (semiIdx === -1 || braceIdx < semiIdx)) {
      result.push({
        line: decl.startLine,
        level: 2,
        text: `${decl.name}()`,
        kind: 'function',
      });
      return 'emitted';
    }

    if (semiIdx !== -1) {
      return 'discard';
    }

    // 閉じ括弧直後が const / noexcept / override / : init / -> Ret / 空 の場合は次行の '{' を待つ
    decl.waitingForBrace = true;
    return 'pending';
  };

  for (let i = 0; i < lineCount; i++) {
    const rawLine = buffer.getLine(i);
    const code = stripCCommentsAndLiterals(rawLine, lexState);
    const codeTrimmed = code.trim();

    if (!codeTrimmed || codeTrimmed.startsWith('#')) continue;

    // 保留中の複数行関数宣言 / 次行 '{' 待ちを継続評価
    if (pending) {
      if (pending.waitingForBrace) {
        const prevEndsWithComma = pending.text.trimEnd().endsWith(',');
        const isContinuation =
          prevEndsWithComma ||
          codeTrimmed.startsWith('{') ||
          codeTrimmed.startsWith(';') ||
          codeTrimmed.startsWith(':') ||
          codeTrimmed.startsWith(',') ||
          codeTrimmed.startsWith('->') ||
          /^(?:const|noexcept|override|final)\b/.test(codeTrimmed);
        if (isContinuation) {
          pending.text += ' ' + codeTrimmed;
          const status = checkCompleteDecl(pending);
          if (status === 'emitted' || status === 'discard') {
            pending = null;
          }
          continue;
        }
        // 次行が '{' / ';' / 初期化リスト / 後置修飾子のいずれでもなければ関数定義ではなかった
        pending = null;
      } else {
        pending.text += ' ' + codeTrimmed;
        const status = checkCompleteDecl(pending);
        if (status === 'emitted' || status === 'discard') {
          pending = null;
        }
        continue;
      }
    }

    // namespace / class / struct / enum 定義（前方宣言や戻り値型の struct Foo f() を除外）
    const nsOrClass = codeTrimmed.match(
      /^(?:template\s*<[^>]*>\s*)?(namespace|class|struct|enum(?:\s+(?:class|struct))?)\s+([a-zA-Z_][a-zA-Z0-9_:]*)(.*)$/
    );
    if (nsOrClass) {
      const keyword = nsOrClass[1];
      const name = nsOrClass[2];
      const tail = nsOrClass[3].trim();
      const isForwardDecl = tail.startsWith(';') || (tail.endsWith(';') && !tail.includes('{'));
      const looksLikeFuncReturnType = !tail.startsWith('{') && !tail.startsWith(':') && tail.includes('(');
      if (!isForwardDecl && !looksLikeFuncReturnType) {
        result.push({
          line: i + 1,
          level: keyword === 'namespace' ? 1 : 2,
          text: `${keyword} ${name}`,
          kind: keyword.startsWith('struct') ? 'struct' : 'class',
        });
        continue;
      }
    }

    // 関数・コンストラクタ・デストラクタ候補の検出
    const openParenIdx = codeTrimmed.indexOf('(');
    if (openParenIdx === -1) continue;

    // operator() の場合は operator() の次の '(' を引数開始とみなす
    let paramParenIdx = openParenIdx;
    const opCallMatch = codeTrimmed.match(/operator\s*\(\)\s*\(/);
    if (opCallMatch && opCallMatch.index !== undefined) {
      paramParenIdx = opCallMatch.index + opCallMatch[0].length - 1;
    }

    const beforeParen = codeTrimmed.slice(0, paramParenIdx);
    const funcName = extractCFunctionName(beforeParen);
    if (!funcName) continue;

    const candidate: PendingFuncDecl = {
      startLine: i + 1,
      name: funcName,
      text: codeTrimmed,
      openParenIdx: paramParenIdx,
      waitingForBrace: false,
    };

    const status = checkCompleteDecl(candidate);
    if (status === 'pending') {
      pending = candidate;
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

  // ファイルツリー (OUTLINE_FILETREE = 20): テキスト見出し解析へフォールバックしない
  if (outlineTypeId === SAKURA_OUTLINE_TYPES.FILETREE) {
    return [];
  }

  // C / C++ / C_CPP: コメント・文字列追跡＋複数行宣言・インライン・コンストラクタ対応パーサ
  if (
    outlineTypeId === SAKURA_OUTLINE_TYPES.C ||
    outlineTypeId === SAKURA_OUTLINE_TYPES.CPP ||
    outlineTypeId === SAKURA_OUTLINE_TYPES.C_CPP
  ) {
    return analyzeCStyleOutline(buffer);
  }

  const result: OutlineItem[] = [];
  const lineCount = buffer.getLineCount();

  for (let i = 0; i < lineCount; i++) {
    const line = buffer.getLine(i);
    const trimmed = line.trim();
    if (!trimmed) continue;

    switch (outlineTypeId) {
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
