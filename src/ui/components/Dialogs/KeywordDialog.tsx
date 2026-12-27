import React, { useState, useEffect, useRef } from 'react';
import { SakuraIni } from '../../../core/config/SakuraIni';
import { DEFAULT_COMMON_SETTINGS } from '../../../core/config/CommonSettingsModel';
import { checkConfigFileSize } from '../../../core/platform/FileLimits';

export interface KeywordSetEntry {
  id: number;
  name: string;
  caseSensitive: boolean;
  keywords: string[];
}

interface KeywordDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onApply?: (keywordSet: string) => void;
  /** S31: CommonSettingsModel.keyword.sets を単一情報源として共有するための任意 props */
  commonKeywordSets?: KeywordSetEntry[];
  onUpdateCommonKeywordSets?: (sets: KeywordSetEntry[]) => void;
}

interface KeywordSetData {
  keywords: string[];
  matchCase: boolean;
}

const DEFAULT_KEYWORD_SETS: Record<string, KeywordSetData> = {
  JavaScript: {
    matchCase: true,
    keywords: [
      'above', 'abs', 'acos', 'action', 'activeElement', 'addFavorite', 'alert', 'alinkColor', 'all', 'altKey',
      'anchor', 'anchors', 'appCodeName', 'appendChild', 'apply', 'appMinorVersion', 'appName', 'appVersion',
      'arguments', 'arity', 'Array', 'asin', 'assign', 'atan', 'atan2', 'atob', 'back', 'background',
      'below', 'bgColor', 'big', 'blink', 'blur', 'bold', 'Boolean', 'border', 'bottom', 'break',
      'browserLanguage', 'btoa', 'button', 'call', 'caller', 'cancelBubble', 'captureEvents', 'case', 'catch',
      'ceil', 'char', 'charAt', 'charCodeAt', 'charset', 'checked', 'childNodes', 'className', 'clear',
      'clearInterval', 'clearTimeout', 'click', 'clientInformation', 'clientX', 'clientY', 'close', 'closed',
      'colorDepth', 'complete', 'confirm', 'constructor', 'contains', 'cookie', 'cos', 'createComment',
      'createDocumentFragment', 'createElement', 'createTextNode', 'current', 'data', 'Date', 'debugger',
      'default', 'defaultCharset', 'defaultChecked', 'defaultSelected', 'defaultStatus', 'defaultValue',
      'delete', 'description', 'dir', 'disabled', 'do', 'document', 'documentElement', 'domain', 'elements',
      'else', 'embeds', 'enabledPlugin', 'encoding', 'escape', 'eval', 'event', 'exp', 'export', 'extends',
      'fgColor', 'filename', 'finally', 'find', 'fixed', 'floor', 'focus', 'fontcolor', 'fontsize', 'for',
      'form', 'forms', 'forward', 'frames', 'fromCharCode', 'Function', 'function', 'getComputedStyle',
      'getDate', 'getDay', 'getFullYear', 'getHours', 'getMilliseconds', 'getMinutes', 'getMonth', 'getSeconds',
      'getTime', 'getTimezoneOffset', 'getYear', 'global', 'go', 'handleEvent', 'hasChildNodes', 'hash',
      'height', 'history', 'home', 'host', 'hostname', 'href', 'hspace', 'if', 'ignoreCase', 'images', 'import',
      'in', 'indexOf', 'Infinity', 'innerHeight', 'innerWidth', 'input', 'insertAdjacentHTML', 'insertAdjacentText',
      'insertBefore', 'instanceof', 'isFinite', 'isNaN', 'italics', 'java', 'JavaArray', 'JavaClass',
      'JavaObject', 'JavaPackage', 'join', 'key', 'keyCode', 'lang', 'language', 'lastIndex', 'lastIndexOf',
      'lastModified', 'layers', 'length', 'let', 'link', 'linkColor', 'links', 'LN10', 'LN2', 'load', 'location',
      'log', 'LOG10E', 'LOG2E', 'lowsrc', 'match', 'Math', 'max', 'MAX_VALUE', 'menubar', 'method', 'mimeTypes',
      'min', 'MIN_VALUE', 'moveBy', 'moveTo', 'multiline', 'name', 'NaN', 'navigate', 'navigator', 'netscape',
      'new', 'next', 'Number', 'Object', 'offscreenBuffering', 'onabort', 'onafterprint', 'onbeforeprint',
      'onbeforeunload', 'onblur', 'onchange', 'onclick', 'ondblclick', 'onerror', 'onfocus', 'onhelp',
      'onkeydown', 'onkeypress', 'onkeyup', 'onload', 'onmousedown', 'onmousemove', 'onmouseout', 'onmouseover',
      'onmouseup', 'onreset', 'onresize', 'onscroll', 'onselect', 'onsubmit', 'onunload', 'open', 'opener',
      'opsProfile', 'Option', 'options', 'outerHeight', 'outerWidth', 'Packages', 'pageOffset', 'pageXOffset',
      'pageYOffset', 'parent', 'parseFloat', 'parseInt', 'pathname', 'personalbar', 'PI', 'pixelDepth',
      'platform', 'plugins', 'pop', 'port', 'pos', 'pow', 'preference', 'previous', 'print', 'prompt', 'protocol',
      'prototype', 'push', 'random', 'referrer', 'RegExp', 'releaseEvents', 'reload', 'replace', 'reset',
      'resizeBy', 'resizeTo', 'return', 'reverse', 'right', 'round', 'routeEvent', 'round', 'screen', 'screenX',
      'screenY', 'scroll', 'scrollbars', 'scrollBy', 'scrollTo', 'search', 'select', 'selected', 'selectedIndex',
      'self', 'shift', 'sin', 'slice', 'small', 'sort', 'source', 'splice', 'split', 'sqrt', 'SQRT1_2', 'SQRT2',
      'status', 'statusbar', 'stop', 'strike', 'String', 'sub', 'submit', 'substr', 'substring', 'sun', 'sup',
      'super', 'switch', 'tags', 'taint', 'taintEnabled', 'tan', 'target', 'test', 'text', 'this', 'throw',
      'title', 'toGMTString', 'toLocaleString', 'toLowerCase', 'toolbar', 'top', 'toString', 'toUpperCase',
      'toUTCString', 'try', 'typeof', 'undefined', 'unescape', 'unshift', 'untaint', 'unwatch', 'userAgent',
      'userLanguage', 'userProfile', 'UTC', 'value', 'valueOf', 'var', 'visibility', 'vlinkColor', 'void',
      'vspace', 'watch', 'while', 'width', 'window', 'with', 'yield'
    ],
  },
  'C/C++': {
    matchCase: true,
    keywords: [...(DEFAULT_COMMON_SETTINGS.keyword.sets.find((s) => s.name === 'C/C++')?.keywords || [])],
  },
  HTML: {
    matchCase: false,
    keywords: [...(DEFAULT_COMMON_SETTINGS.keyword.sets.find((s) => s.name === 'HTML')?.keywords || [])],
  },
  Python: {
    matchCase: true,
    keywords: [
      'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class',
      'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global',
      'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise',
      'return', 'try', 'while', 'with', 'yield'
    ],
  },
  SQL: {
    matchCase: false,
    keywords: [
      'ADD', 'ALL', 'ALTER', 'AND', 'AS', 'ASC', 'BETWEEN', 'BY', 'CASE', 'CHECK',
      'COLUMN', 'CONSTRAINT', 'CREATE', 'DATABASE', 'DEFAULT', 'DELETE', 'DESC', 'DISTINCT', 'DROP', 'ELSE',
      'END', 'EXEC', 'EXISTS', 'FOREIGN', 'FROM', 'GROUP', 'HAVING', 'IN', 'INDEX',
      'INNER', 'INSERT', 'INTO', 'IS', 'JOIN', 'KEY', 'LEFT', 'LIKE', 'LIMIT', 'NOT',
      'NULL', 'OR', 'ORDER', 'OUTER', 'PRIMARY', 'RIGHT', 'SELECT', 'SET', 'TABLE', 'THEN',
      'UNION', 'UNIQUE', 'UPDATE', 'VALUES', 'VIEW', 'WHEN', 'WHERE'
    ],
  },
  Java: {
    matchCase: true,
    keywords: [
      'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const',
      'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float',
      'for', 'goto', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native',
      'new', 'null', 'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'strictfp',
      'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'true', 'false', 'try',
      'void', 'volatile', 'while', 'var', 'record', 'sealed', 'permits', 'yield'
    ],
  },
  'C#': {
    matchCase: true,
    keywords: [
      'abstract', 'as', 'base', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked', 'class',
      'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double', 'else', 'enum', 'event',
      'explicit', 'extern', 'false', 'finally', 'fixed', 'float', 'for', 'foreach', 'goto', 'if',
      'implicit', 'in', 'int', 'interface', 'internal', 'is', 'lock', 'long', 'namespace', 'new', 'null',
      'object', 'operator', 'out', 'override', 'params', 'private', 'protected', 'public', 'readonly',
      'ref', 'return', 'sbyte', 'sealed', 'short', 'sizeof', 'stackalloc', 'static', 'string', 'struct',
      'switch', 'this', 'throw', 'true', 'try', 'typeof', 'uint', 'ulong', 'unchecked', 'unsafe',
      'ushort', 'using', 'virtual', 'void', 'volatile', 'while', 'async', 'await', 'var', 'yield',
      'record', 'init', 'get', 'set', 'value'
    ],
  },
  PHP: {
    matchCase: false,
    keywords: [
      'echo', 'print', 'function', 'class', 'interface', 'trait', 'public', 'protected', 'private',
      'static', 'final', 'abstract', 'const', 'return', 'if', 'else', 'elseif', 'while', 'do', 'for',
      'foreach', 'as', 'break', 'continue', 'switch', 'case', 'default', 'try', 'catch', 'finally',
      'throw', 'new', 'clone', 'instanceof', 'use', 'namespace', 'require', 'require_once', 'include',
      'include_once', 'yield', 'fn', 'match', 'true', 'false', 'null', 'array', 'isset', 'empty',
      'die', 'exit', 'var', 'global', 'extends', 'implements', 'self', 'parent'
    ],
  },
  Ruby: {
    matchCase: true,
    keywords: [
      'alias', 'and', 'begin', 'break', 'case', 'class', 'def', 'defined?', 'do', 'else', 'elsif',
      'end', 'ensure', 'false', 'for', 'if', 'in', 'module', 'next', 'nil', 'not', 'or', 'redo',
      'rescue', 'retry', 'return', 'self', 'super', 'then', 'true', 'undef', 'unless', 'until',
      'when', 'while', 'yield', 'attr_accessor', 'attr_reader', 'attr_writer', 'require', 'require_relative',
      'include', 'extend', 'puts', 'print', 'raise'
    ],
  },
  Go: {
    matchCase: true,
    keywords: [
      'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'fallthrough', 'for',
      'func', 'go', 'goto', 'if', 'import', 'interface', 'map', 'package', 'range', 'return', 'select',
      'struct', 'switch', 'type', 'var', 'nil', 'true', 'false', 'iota', 'make', 'new', 'append',
      'len', 'cap', 'copy', 'delete', 'panic', 'recover', 'string', 'int', 'int8', 'int16', 'int32',
      'int64', 'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'float32', 'float64', 'bool', 'byte',
      'rune', 'error'
    ],
  },
  Rust: {
    matchCase: true,
    keywords: [
      'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum', 'extern',
      'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub',
      'ref', 'return', 'self', 'Self', 'static', 'struct', 'super', 'trait', 'true', 'type', 'unsafe',
      'use', 'where', 'while', 'yield', 'i8', 'i16', 'i32', 'i64', 'i128', 'isize', 'u8', 'u16',
      'u32', 'u64', 'u128', 'usize', 'f32', 'f64', 'bool', 'char', 'str', 'String', 'Vec', 'Option',
      'Result', 'Some', 'None', 'Ok', 'Err', 'println', 'format', 'vec'
    ],
  },
  CSS: {
    matchCase: false,
    keywords: [
      'color', 'background', 'background-color', 'border', 'margin', 'padding', 'width', 'height',
      'font', 'font-family', 'font-size', 'font-weight', 'line-height', 'display', 'flex', 'grid',
      'position', 'top', 'bottom', 'left', 'right', 'z-index', 'overflow', 'opacity', 'cursor',
      'transition', 'transform', 'animation', 'none', 'block', 'inline', 'inline-block', 'relative',
      'absolute', 'fixed', 'sticky', '!important'
    ],
  },
  'Shell Script': {
    matchCase: true,
    keywords: [
      'if', 'then', 'else', 'elif', 'fi', 'case', 'esac', 'for', 'while', 'until', 'do', 'done',
      'in', 'function', 'select', 'time', 'echo', 'export', 'source', 'exit', 'local', 'return',
      'read', 'set', 'unset', 'alias', 'test', 'cd', 'pwd', 'mkdir', 'rm', 'cp', 'mv', 'cat', 'grep'
    ],
  },
  PowerShell: {
    matchCase: false,
    keywords: [
      'if', 'else', 'elseif', 'switch', 'foreach', 'for', 'while', 'do', 'until', 'break', 'continue',
      'return', 'function', 'filter', 'param', 'begin', 'process', 'end', 'try', 'catch', 'finally',
      'throw', 'trap', 'class', 'enum', 'using', 'Write-Host', 'Write-Output', 'Get-ChildItem',
      'exit', 'true', 'false', 'null'
    ],
  },
  'MS-DOSバッチファイル': {
    matchCase: false,
    keywords: [
      '@echo', 'echo', 'off', 'on', 'set', 'if', 'else', 'goto', 'call', 'exit', 'pause', 'for',
      'in', 'do', 'shift', 'choice', 'errorlevel', 'exist', 'not', 'start', 'title', 'cls', 'cd',
      'dir', 'copy', 'del', 'md', 'rd', 'type', 'find', 'findstr', 'ren', 'move', 'xcopy', 'robocopy'
    ],
  },
  INI: {
    matchCase: false,
    keywords: ['true', 'false', 'yes', 'no', 'on', 'off', 'enabled', 'disabled'],
  },
  Markdown: {
    matchCase: false,
    keywords: ['http', 'https', 'ftp', 'mailto'],
  },
  Perl: {
    matchCase: true,
    keywords: [
      'my', 'our', 'local', 'sub', 'if', 'unless', 'else', 'elsif', 'while', 'until', 'for',
      'foreach', 'do', 'next', 'last', 'redo', 'return', 'print', 'use', 'require', 'package',
      'die', 'warn', 'strict', 'warnings'
    ],
  },
  'Visual Basic': {
    matchCase: false,
    keywords: [
      'dim', 'as', 'public', 'private', 'protected', 'sub', 'function', 'end', 'if', 'then',
      'else', 'elseif', 'for', 'to', 'step', 'next', 'each', 'in', 'while', 'wend', 'do',
      'loop', 'until', 'select', 'case', 'with', 'exit', 'return', 'new', 'set', 'call',
      'const', 'true', 'false', 'nothing', 'string', 'integer', 'boolean', 'long', 'double', 'date'
    ],
  },
  Pascal: {
    matchCase: false,
    keywords: [
      'program', 'unit', 'interface', 'implementation', 'uses', 'var', 'const', 'type',
      'procedure', 'function', 'begin', 'end', 'if', 'then', 'else', 'case', 'of', 'for',
      'to', 'downto', 'do', 'while', 'repeat', 'until', 'with', 'try', 'except', 'finally',
      'raise', 'class', 'record', 'array', 'string', 'integer', 'boolean', 'true', 'false', 'nil'
    ],
  },
  COBOL: {
    matchCase: false,
    keywords: [
      'identification', 'division', 'program-id', 'environment', 'data', 'working-storage',
      'section', 'procedure', 'display', 'stop', 'run', 'move', 'to', 'compute', 'perform',
      'varying', 'until', 'if', 'else', 'end-if', 'end-perform', 'pic', 'picture', 'value', 'occurs'
    ],
  },
  TeX: {
    matchCase: true,
    keywords: [
      'begin', 'end', 'documentclass', 'usepackage', 'section', 'subsection', 'subsubsection',
      'paragraph', 'subparagraph', 'title', 'author', 'date', 'maketitle', 'tableofcontents',
      'label', 'ref', 'cite', 'input', 'include', 'newcommand', 'renewcommand'
    ],
  },
  Assembler: {
    matchCase: false,
    keywords: [
      'mov', 'push', 'pop', 'add', 'sub', 'inc', 'dec', 'mul', 'div', 'jmp', 'je', 'jne',
      'jz', 'jnz', 'cmp', 'call', 'ret', 'nop', 'int', 'lea', 'xor', 'and', 'or', 'not',
      'eax', 'ebx', 'ecx', 'edx', 'esi', 'edi', 'ebp', 'esp', 'rax', 'rbx', 'rcx', 'rdx',
      'section', 'data', 'text', 'global', 'extern'
    ],
  },
  AWK: {
    matchCase: true,
    keywords: [
      'BEGIN', 'END', 'if', 'else', 'while', 'do', 'for', 'in', 'break', 'continue',
      'delete', 'exit', 'function', 'return', 'print', 'printf', 'getline', 'next',
      'FS', 'RS', 'OFS', 'ORS', 'NF', 'NR', 'FNR', 'FILENAME', 'length', 'substr', 'split'
    ],
  },
  JSON: {
    matchCase: true,
    keywords: ['true', 'false', 'null'],
  },
  設定ファイル: {
    matchCase: false,
    keywords: ['true', 'false', 'yes', 'no', 'on', 'off', 'enabled', 'disabled'],
  },
};

const STORAGE_KEY = 'sakura_keyword_sets_data';

export const KeywordDialog: React.FC<KeywordDialogProps> = ({
  isOpen,
  onClose,
  onApply,
  commonKeywordSets,
  onUpdateCommonKeywordSets,
}) => {
  const buildMergedSets = (): Record<string, KeywordSetData> => {
    const merged: Record<string, KeywordSetData> = { ...DEFAULT_KEYWORD_SETS };
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        Object.assign(merged, JSON.parse(saved));
      }
    } catch {
      // fallback
    }
    if (commonKeywordSets && commonKeywordSets.length > 0) {
      for (const ks of commonKeywordSets) {
        merged[ks.name] = {
          matchCase: ks.caseSensitive,
          keywords: [...ks.keywords],
        };
      }
    }
    return merged;
  };

  const [sets, setSets] = useState<Record<string, KeywordSetData>>(() => buildMergedSets());

  useEffect(() => {
    if (isOpen) {
      setSets(buildMergedSets());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, commonKeywordSets]);

  const [selectedSet, setSelectedSet] = useState<string>('JavaScript');
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [keywordScrollTop, setKeywordScrollTop] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keywordScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sets[selectedSet]) {
      const firstKey = Object.keys(sets)[0] || 'JavaScript';
      setSelectedSet(firstKey);
    }
  }, [sets, selectedSet]);

  if (!isOpen) return null;

  const currentSetData: KeywordSetData = sets[selectedSet] || {
    matchCase: true,
    keywords: [],
  };

  const keywords = currentSetData.keywords;

  // 4カラム形式にグリッド配置 (P32: 10,000語でも滑らかに描画できるよう仮想スクロール)
  const columnsCount = 4;
  const rowsCount = Math.ceil(keywords.length / columnsCount);
  const ROW_HEIGHT = 21;
  const VIEWPORT_HEIGHT = 240;
  const OVERSCAN = 4;
  const startRow = Math.max(0, Math.floor(keywordScrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleRowCount = Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2;
  const endRow = Math.min(rowsCount, startRow + visibleRowCount);
  const topSpacerHeight = startRow * ROW_HEIGHT;
  const bottomSpacerHeight = Math.max(0, (rowsCount - endRow) * ROW_HEIGHT);

  // セット名の変更
  const handleRenameSet = () => {
    const newName = window.prompt('新しいセット名を入力してください:', selectedSet);
    if (!newName || newName.trim() === '' || newName === selectedSet) return;
    const trimmed = newName.trim();
    if (sets[trimmed]) {
      alert(`「${trimmed}」というセット名は既に存在します。`);
      return;
    }
    const updatedSets = { ...sets };
    updatedSets[trimmed] = updatedSets[selectedSet];
    delete updatedSets[selectedSet];
    setSets(updatedSets);
    setSelectedSet(trimmed);
  };

  // セット追加
  const handleAddSet = () => {
    const newName = window.prompt('追加するセット名を入力してください:', '');
    if (!newName || newName.trim() === '') return;
    const trimmed = newName.trim();
    if (sets[trimmed]) {
      alert(`「${trimmed}」というセット名は既に存在します。`);
      return;
    }
    setSets({
      ...sets,
      [trimmed]: {
        matchCase: true,
        keywords: [],
      },
    });
    setSelectedSet(trimmed);
    setSelectedWord(null);
  };

  // セット削除
  const handleDeleteSet = () => {
    const keys = Object.keys(sets);
    if (keys.length <= 1) {
      alert('最後のセットは削除できません。');
      return;
    }
    if (!window.confirm(`セット「${selectedSet}」を削除しますか？`)) return;
    const updatedSets = { ...sets };
    delete updatedSets[selectedSet];
    setSets(updatedSets);
    setSelectedSet(Object.keys(updatedSets)[0]);
    setSelectedWord(null);
  };

  // 単語追加
  const handleAddWord = () => {
    const input = window.prompt('追加する強調キーワードを入力してください (スペース区切りで複数可):', '');
    if (!input || input.trim() === '') return;
    const newWords = input
      .split(/[\s,]+/)
      .map((w) => w.trim())
      .filter((w) => w.length > 0 && w.length <= 100);

    if (newWords.length === 0) return;

    const existingSet = new Set(keywords);
    const appended: string[] = [];
    for (const w of newWords) {
      if (!existingSet.has(w)) {
        existingSet.add(w);
        appended.push(w);
      }
    }

    if (appended.length === 0) {
      alert('指定されたキーワードは既に登録されています。');
      return;
    }

    const updatedKeywords = [...keywords, ...appended];
    setSets({
      ...sets,
      [selectedSet]: {
        ...currentSetData,
        keywords: updatedKeywords,
      },
    });
    setSelectedWord(appended[0]);
  };

  // 単語編集
  const handleEditWord = () => {
    if (!selectedWord) return;
    const newWord = window.prompt('キーワードの編集:', selectedWord);
    if (!newWord || newWord.trim() === '' || newWord.trim() === selectedWord) return;
    const trimmed = newWord.trim();
    const idx = keywords.indexOf(selectedWord);
    if (idx === -1) return;

    const updatedKeywords = [...keywords];
    updatedKeywords[idx] = trimmed;
    setSets({
      ...sets,
      [selectedSet]: {
        ...currentSetData,
        keywords: updatedKeywords,
      },
    });
    setSelectedWord(trimmed);
  };

  // 単語削除
  const handleDeleteWord = () => {
    if (!selectedWord) return;
    const updatedKeywords = keywords.filter((w) => w !== selectedWord);
    setSets({
      ...sets,
      [selectedSet]: {
        ...currentSetData,
        keywords: updatedKeywords,
      },
    });
    setSelectedWord(null);
  };

  // 整理 (アルファベット順ソート & 重複除去)
  const handleSortAndClean = () => {
    const unique = Array.from(new Set(keywords));
    unique.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    setSets({
      ...sets,
      [selectedSet]: {
        ...currentSetData,
        keywords: unique,
      },
    });
  };

  // 大文字小文字の区別トグル
  const handleToggleCase = (checked: boolean) => {
    setSets({
      ...sets,
      [selectedSet]: {
        ...currentSetData,
        matchCase: checked,
      },
    });
  };

  // インポート (本家サクラエディタ .kwd 形式・Shift_JIS/UTF-8 自動判別)
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!checkConfigFileSize(file)) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    try {
      const text = await SakuraIni.readConfigFileText(file);
      const parsed = SakuraIni.parseKwdFile(text);
      const setWords = new Set(keywords);
      const imported = parsed.keywords.filter((w) => !setWords.has(w));
      const nextMatchCase =
        parsed.caseSensitive !== undefined ? parsed.caseSensitive : currentSetData.matchCase;

      if (imported.length > 0 || parsed.caseSensitive !== undefined) {
        setSets({
          ...sets,
          [selectedSet]: {
            ...currentSetData,
            matchCase: nextMatchCase,
            keywords: imported.length > 0 ? [...keywords, ...imported] : keywords,
          },
        });
        if (imported.length > 0) {
          alert(`${imported.length} 個のキーワード (.kwd) をインポートしました。`);
        } else {
          alert('大文字・小文字の区別設定のみ更新しました（新しいキーワードはありませんでした）。');
        }
      } else {
        alert('インポート可能な新しいキーワードは見つかりませんでした。');
      }
    } catch {
      alert('キーワードファイルの読み込みに失敗しました。');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // エクスポート (本家サクラエディタ .kwd 形式: '// <セット名> キーワード定義ファイル' + '// CASE=True|False' UTF-8 BOM + CRLF)
  const handleExportFile = () => {
    const content = SakuraIni.exportKeywordsToKwd(selectedSet, keywords, currentSetData.matchCase);
    const blob = SakuraIni.createConfigBlob(content);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = SakuraIni.sanitizeConfigFileName(selectedSet);
    a.download = `${safeName}.kwd`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // OK (保存) - S31: commonKeywordSets がある場合は単一情報源へ書き戻して二系統分裂を防ぐ
  const handleOk = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sets));
    } catch {
      // ignore
    }
    if (onUpdateCommonKeywordSets) {
      const nextList: KeywordSetEntry[] = (commonKeywordSets || []).map((s) => ({ ...s }));
      for (const [name, data] of Object.entries(sets)) {
        const idx = nextList.findIndex(
          (s) => s.name.trim().toLowerCase() === name.trim().toLowerCase()
        );
        if (idx >= 0) {
          nextList[idx] = {
            ...nextList[idx],
            caseSensitive: data.matchCase,
            keywords: [...data.keywords],
          };
        } else {
          const maxId = nextList.reduce((m, s) => Math.max(m, s.id), 0);
          nextList.push({
            id: maxId + 1,
            name,
            caseSensitive: data.matchCase,
            keywords: [...data.keywords],
          });
        }
      }
      onUpdateCommonKeywordSets(nextList);
    }
    onApply?.(selectedSet);
    onClose();
  };

  return (
    <div className="sakura-dialog-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="sakura-dialog-window"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '580px',
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: 'calc(100vh - 24px)',
          fontFamily: 'var(--sakura-ui-font)',
          fontSize: '12px',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
        }}
      >
        {/* タイトルバー */}
        <div className="sakura-dialog-titlebar" style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>共通設定 - 強調キーワード</span>
          <div style={{ display: 'flex', gap: '2px' }}>
            <span
              style={{ cursor: 'pointer', padding: '0 4px', fontSize: '11px' }}
              title="ヘルプ"
              onClick={() => setIsHelpOpen((prev) => !prev)}
            >
              ?
            </span>
            <span style={{ cursor: 'pointer', padding: '0 4px', fontSize: '11px' }} onClick={onClose}>✕</span>
          </div>
        </div>

        <div className="sakura-dialog-body" style={{ padding: '8px 10px', flex: 1, minHeight: 0, overflowY: 'auto' }}>
          {/* 上部: セット名行 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
            <label style={{ flexShrink: 0 }}>セット名(N):</label>
            <select
              value={selectedSet}
              onChange={(e) => {
                setSelectedSet(e.target.value);
                setSelectedWord(null);
                setKeywordScrollTop(0);
                if (keywordScrollRef.current) keywordScrollRef.current.scrollTop = 0;
              }}
              style={{
                flex: '1 1 120px',
                minWidth: '100px',
                padding: '2px 4px',
                border: '1px solid #7f9db9',
                backgroundColor: '#ffffff',
                fontSize: '12px',
              }}
            >
              {Object.keys(sets).map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <button className="sakura-dialog-btn" onClick={handleRenameSet}>
              変更(H)
            </button>
            <button className="sakura-dialog-btn" onClick={handleAddSet}>
              セット追加(M)...
            </button>
            <button className="sakura-dialog-btn" onClick={handleDeleteSet}>
              セット削除(R)...
            </button>
          </div>

          {/* 強調キーワード(K) グループボックス */}
          <fieldset
            className="win32-groupbox"
            style={{ padding: '6px 8px', marginBottom: '8px', display: 'flex', flexDirection: 'column' }}
          >
            <legend>強調キーワード(K)</legend>

            {/* 4カラム マルチカラムリストボックス (P32: 固定行高21pxの仮想スクロール) */}
            <div
              ref={keywordScrollRef}
              onScroll={(e) => setKeywordScrollTop(e.currentTarget.scrollTop)}
              style={{
                height: `${VIEWPORT_HEIGHT}px`,
                backgroundColor: '#ffffff',
                border: '2px inset #d0d0d0',
                overflowY: 'auto',
                overflowX: 'hidden',
                boxSizing: 'border-box',
              }}
            >
              {keywords.length === 0 ? (
                <div style={{ padding: '24px 12px', textAlign: 'center', color: '#888888', fontSize: '12px' }}>
                  登録されたキーワードはありません。「追加(A)...」または「インポート(I)...」から登録してください。
                </div>
              ) : (
                <div style={{ padding: '0 4px', boxSizing: 'border-box' }}>
                  {topSpacerHeight > 0 && <div style={{ height: `${topSpacerHeight}px` }} />}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                      gridAutoRows: `${ROW_HEIGHT}px`,
                      alignContent: 'start',
                      columnGap: '4px',
                      fontSize: '12px',
                      boxSizing: 'border-box',
                    }}
                  >
                    {Array.from({ length: Math.max(0, endRow - startRow) }).map((_, offset) => {
                      const rowIdx = startRow + offset;
                      return (
                        <React.Fragment key={rowIdx}>
                          {Array.from({ length: columnsCount }).map((__, colIdx) => {
                            const idx = colIdx * rowsCount + rowIdx;
                            const word = idx < keywords.length ? keywords[idx] : '';
                            if (!word) return <div key={colIdx} style={{ height: `${ROW_HEIGHT}px` }} />;
                            const isSelected = selectedWord === word;

                            return (
                              <div
                                key={colIdx}
                                onClick={() => setSelectedWord(word)}
                                onDoubleClick={handleEditWord}
                                title={word}
                                style={{
                                  height: `${ROW_HEIGHT}px`,
                                  lineHeight: `${ROW_HEIGHT}px`,
                                  padding: '0 4px',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  cursor: 'default',
                                  userSelect: 'none',
                                  boxSizing: 'border-box',
                                  backgroundColor: isSelected ? '#000080' : 'transparent',
                                  color: isSelected ? '#ffffff' : '#000000',
                                }}
                              >
                                {word}
                              </div>
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </div>
                  {bottomSpacerHeight > 0 && <div style={{ height: `${bottomSpacerHeight}px` }} />}
                </div>
              )}
            </div>

            {/* キーワード編集・オプション行 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px', flexWrap: 'wrap' }}>
              <button className="sakura-dialog-btn" onClick={handleAddWord}>
                追加(A)...
              </button>
              <button
                className="sakura-dialog-btn"
                onClick={handleEditWord}
                disabled={!selectedWord}
              >
                編集(E)...
              </button>
              <button
                className="sakura-dialog-btn"
                onClick={handleDeleteWord}
                disabled={!selectedWord}
              >
                削除(D)
              </button>

              <label style={{ display: 'flex', alignItems: 'center', gap: '3px', marginLeft: '6px', fontSize: '11px' }}>
                <input
                  type="checkbox"
                  checked={currentSetData.matchCase}
                  onChange={(e) => handleToggleCase(e.target.checked)}
                />
                英大文字小文字区別(C)
              </label>

              <button className="sakura-dialog-btn" style={{ marginLeft: 'auto' }} onClick={handleSortAndClean}>
                整理(O)
              </button>
            </div>

            {/* 下段情報 & インポート/エクスポート */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: '6px',
                fontSize: '11px',
                flexWrap: 'wrap',
                gap: '4px',
              }}
            >
              <span style={{ color: '#555555' }}>
                (最大 100 文字, 登録数 {keywords.length} / 10000 個)
              </span>
              <div style={{ display: 'flex', gap: '4px' }}>
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  accept=".kwd,.txt,.ini"
                  onChange={handleImportFile}
                />
                <button
                  className="sakura-dialog-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  インポート(I)...
                </button>
                <button
                  className="sakura-dialog-btn"
                  onClick={handleExportFile}
                  disabled={keywords.length === 0}
                >
                  エクスポート(X)...
                </button>
              </div>
            </div>
          </fieldset>

          {/* ヘルプモーダル */}
          {isHelpOpen && (
            <div
              style={{
                marginBottom: '8px',
                padding: '8px 10px',
                backgroundColor: '#ffffef',
                border: '1px solid #d0d090',
                borderRadius: '2px',
                fontSize: '11px',
                lineHeight: '1.5',
              }}
            >
              <b>【強調キーワード機能について】</b><br />
              ・セットごとに複数の強調キーワード（最大10,000個）を登録し、シンタックスハイライトに利用できます。<br />
              ・「整理(O)」を実行すると、キーワードが昇順に整列され重複が除去されます。<br />
              ・「インポート(I)」でテキストファイル（.kwd, .txt）から単語を一括登録できます。<br />
              ・「エクスポート(X)」で現在のセットを.kwdファイルとして保存できます。
            </div>
          )}

          {/* 最下部モーダルボタン */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '8px' }}>
            <button
              className="sakura-dialog-btn primary"
              style={{ minWidth: '70px', fontWeight: 'bold' }}
              onClick={handleOk}
            >
              OK
            </button>
            <button className="sakura-dialog-btn" style={{ minWidth: '70px' }} onClick={onClose}>
              キャンセル
            </button>
            <button
              className="sakura-dialog-btn"
              style={{ minWidth: '70px' }}
              onClick={() => setIsHelpOpen((prev) => !prev)}
            >
              ヘルプ(H)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
