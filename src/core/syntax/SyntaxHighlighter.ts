import type { TypeSettingItem } from '../config/TypeSettingsModel';
import { SearchEngine } from '../search/SearchEngine';

export type TokenType =
  | 'text'
  | 'keyword'
  | 'keyword2'
  | 'keyword3'
  | 'keyword4'
  | 'keyword5'
  | 'keyword6'
  | 'keyword7'
  | 'keyword8'
  | 'keyword9'
  | 'keyword10'
  | 'regex1'
  | 'regex2'
  | 'regex3'
  | 'regex4'
  | 'regex5'
  | 'regex6'
  | 'regex7'
  | 'regex8'
  | 'regex9'
  | 'regex10'
  | 'comment'
  | 'string'
  | 'doubleString'
  | 'number'
  | 'operator'
  | 'url';

export interface Token {
  type: TokenType;
  start: number; // 文字列内の開始インデックス (inclusive)
  end: number;   // 終了インデックス (exclusive)
}

export interface SyntaxLineState {
  blockCommentEnd?: string;
  multilineStringDelimiter?: string;
}

export interface BlockCommentRule {
  start: string;
  end: string;
}

export interface KeywordSetRule {
  index: number; // 1 to 10
  keywords: Set<string>;
  caseSensitive?: boolean;
  /** 英数字/アンダースコア以外の文字を含むキーワード（記号・日本語等、長い順） */
  nonWordKeywords?: string[];
}

export interface RegexKeywordRule {
  regex: RegExp;
  tokenType: TokenType;
}

export interface SyntaxRule {
  name: string;
  caseSensitive?: boolean;
  keywords: Set<string>;
  keywords2?: Set<string>;
  keywordSets?: KeywordSetRule[];
  regexKeywords?: RegexKeywordRule[];
  highlightNumbers?: boolean;
  lineComments?: string[];
  /** 各 lineComments 要素に対応する 0-based 開始桁制限 (-1 または未指定は任意桁) */
  lineCommentColumns?: number[];
  blockComments?: BlockCommentRule[];
  stringDelimiters?: string[];
  multilineStrings?: string[];
  /** 文字列エスケープ方式: 'backslash' (C/C++風 \), 'double' (PL/SQL風 "" / ''), 'none' (なし) */
  stringEscapeMode?: 'backslash' | 'double' | 'none';
  /** 文字列は行内のみ (bStringLineOnly) */
  stringLineOnly?: boolean;
  /** 終了文字がない場合行末まで色分け (bStringEndLine) */
  stringEndLine?: boolean;
  /** buildRuleForType 時に事前計算する最適化キャッシュ */
  allowHyphenInWord?: boolean;
  hasNonWordKeywords?: boolean;
  preprocessorPrefix?: string;
  variablePrefixes?: string[];
  // Backwards compatibility with previous simple rule structure
  lineComment?: string;
  blockCommentStart?: string;
  blockCommentEnd?: string;
}

export const C_CPP_RULES: SyntaxRule = {
  name: 'C/C++',
  caseSensitive: true,
  lineComments: ['//'],
  blockComments: [{ start: '/*', end: '*/' }],
  stringDelimiters: ['"', "'"],
  preprocessorPrefix: '#',
  keywords: new Set([
    'alignas', 'alignof', 'and', 'and_eq', 'asm', 'atomic_cancel', 'atomic_commit', 'atomic_noexcept',
    'auto', 'bitand', 'bitor', 'bool', 'break', 'case', 'catch', 'char', 'char8_t', 'char16_t',
    'char32_t', 'class', 'compl', 'concept', 'const', 'consteval', 'constexpr', 'constinit',
    'const_cast', 'continue', 'co_await', 'co_return', 'co_yield', 'decltype', 'default', 'delete',
    'do', 'double', 'dynamic_cast', 'else', 'enum', 'explicit', 'export', 'extern', 'false', 'float',
    'for', 'friend', 'goto', 'if', 'inline', 'int', 'long', 'mutable', 'namespace', 'new', 'noexcept',
    'not', 'not_eq', 'nullptr', 'operator', 'or', 'or_eq', 'override', 'private', 'protected', 'public',
    'reflexpr', 'register', 'reinterpret_cast', 'requires', 'return', 'short', 'signed', 'sizeof',
    'static', 'static_assert', 'static_cast', 'struct', 'switch', 'synchronized', 'template', 'this',
    'thread_local', 'throw', 'true', 'try', 'typedef', 'typeid', 'typename', 'union', 'unsigned',
    'using', 'virtual', 'void', 'volatile', 'wchar_t', 'while', 'xor', 'xor_eq',
    // Preprocessor directives
    'include', 'define', 'undef', 'ifdef', 'ifndef', 'endif', 'elif', 'pragma', 'error', 'warning',
    // Common types & std
    'size_t', 'ssize_t', 'int8_t', 'int16_t', 'int32_t', 'int64_t', 'uint8_t', 'uint16_t',
    'uint32_t', 'uint64_t', 'intptr_t', 'uintptr_t', 'string', 'wstring', 'vector', 'map', 'unordered_map',
    'set', 'unordered_set', 'pair', 'tuple', 'unique_ptr', 'shared_ptr', 'weak_ptr', 'cout', 'cin', 'cerr', 'endl',
    'std', 'NULL'
  ]),
};

export const JS_TS_RULES: SyntaxRule = {
  name: 'JavaScript/TypeScript',
  caseSensitive: true,
  lineComments: ['//'],
  blockComments: [{ start: '/*', end: '*/' }],
  stringDelimiters: ['"', "'"],
  multilineStrings: ['`'],
  keywords: new Set([
    'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do',
    'else', 'export', 'extends', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof',
    'new', 'return', 'super', 'switch', 'this', 'throw', 'try', 'typeof', 'var', 'void', 'while',
    'with', 'yield', 'let', 'static', 'enum', 'await', 'async', 'implements', 'interface', 'package',
    'private', 'protected', 'public', 'abstract', 'as', 'asserts', 'any', 'boolean', 'constructor',
    'declare', 'get', 'is', 'keyof', 'module', 'namespace', 'never', 'readonly', 'require', 'number',
    'set', 'string', 'symbol', 'type', 'undefined', 'unique', 'unknown', 'from', 'of', 'null', 'true',
    'false', 'NaN', 'Infinity', 'bigint', 'record', 'infer'
  ]),
};

export const HTML_RULES: SyntaxRule = {
  name: 'HTML',
  caseSensitive: false,
  blockComments: [{ start: '<!--', end: '-->' }],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'html', 'head', 'body', 'title', 'meta', 'link', 'style', 'script', 'noscript',
    'div', 'span', 'p', 'a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
    'form', 'input', 'button', 'select', 'optgroup', 'option', 'textarea', 'label', 'fieldset', 'legend',
    'img', 'picture', 'source', 'video', 'audio', 'canvas', 'svg', 'path', 'rect', 'circle',
    'iframe', 'header', 'footer', 'nav', 'section', 'article', 'aside', 'main', 'figure', 'figcaption',
    'b', 'strong', 'i', 'em', 'mark', 'small', 'del', 'ins', 'sub', 'sup', 'pre', 'code', 'blockquote',
    'br', 'hr', 'doctype', '!doctype', 'xml', '?xml'
  ]),
  keywords2: new Set([
    'class', 'id', 'name', 'value', 'type', 'src', 'href', 'rel', 'style', 'width', 'height',
    'alt', 'title', 'placeholder', 'disabled', 'checked', 'selected', 'readonly', 'required',
    'target', 'method', 'action', 'enctype', 'rows', 'cols', 'onclick', 'onload', 'onchange'
  ]),
};

export const CSS_RULES: SyntaxRule = {
  name: 'CSS',
  caseSensitive: false,
  lineComments: ['//'],
  blockComments: [{ start: '/*', end: '*/' }],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'color', 'background', 'background-color', 'background-image', 'background-repeat', 'background-position', 'background-size',
    'border', 'border-color', 'border-style', 'border-width', 'border-radius', 'border-top', 'border-bottom', 'border-left', 'border-right',
    'margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
    'padding', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
    'width', 'height', 'max-width', 'max-height', 'min-width', 'min-height',
    'font', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'text-decoration',
    'display', 'flex', 'grid', 'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-content', 'gap',
    'position', 'top', 'bottom', 'left', 'right', 'z-index', 'overflow', 'overflow-x', 'overflow-y',
    'opacity', 'box-shadow', 'text-shadow', 'cursor', 'transition', 'transform', 'animation', 'visibility',
    'outline', 'box-sizing', 'content', 'vertical-align', 'float', 'clear',
    '@media', '@keyframes', '@import', '@font-face', '@supports', '@charset',
    'none', 'block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid',
    'auto', 'inherit', 'initial', 'unset', 'relative', 'absolute', 'fixed', 'sticky',
    'bold', 'normal', 'italic', 'center', 'left', 'right', 'justify', 'pointer',
    '!important'
  ]),
};

export const JSON_RULES: SyntaxRule = {
  name: 'JSON',
  caseSensitive: true,
  stringDelimiters: ['"'],
  keywords: new Set(['true', 'false', 'null']),
};

export const PYTHON_RULES: SyntaxRule = {
  name: 'Python',
  caseSensitive: true,
  lineComments: ['#'],
  multilineStrings: ['"""', "'''"],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class',
    'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global',
    'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return',
    'try', 'while', 'with', 'yield', 'match', 'case', 'self', 'cls',
    // Builtins
    'print', 'len', 'range', 'str', 'int', 'float', 'list', 'dict', 'set', 'tuple', 'bool',
    'open', 'type', 'isinstance', 'enumerate', 'zip', 'map', 'filter', 'sum', 'min', 'max',
    'abs', 'round', 'super', 'dir', 'id', 'hasattr', 'getattr', 'setattr', 'repr'
  ]),
};

export const SQL_RULES: SyntaxRule = {
  name: 'SQL',
  caseSensitive: false,
  lineComments: ['--', '//'],
  blockComments: [{ start: '/*', end: '*/' }],
  stringDelimiters: ["'", '"'],
  keywords: new Set([
    'select', 'from', 'where', 'insert', 'into', 'update', 'delete', 'create', 'table', 'drop',
    'alter', 'add', 'column', 'join', 'inner', 'left', 'right', 'outer', 'full', 'cross', 'on',
    'group', 'by', 'order', 'having', 'limit', 'offset', 'union', 'all', 'distinct', 'as', 'and',
    'or', 'not', 'in', 'is', 'null', 'like', 'between', 'exists', 'case', 'when', 'then', 'else',
    'end', 'primary', 'key', 'foreign', 'references', 'index', 'view', 'trigger', 'procedure',
    'function', 'begin', 'commit', 'rollback', 'declare', 'exec', 'execute', 'set', 'values',
    'count', 'sum', 'avg', 'min', 'max', 'int', 'integer', 'varchar', 'char', 'text', 'date',
    'datetime', 'timestamp', 'boolean', 'float', 'double', 'decimal', 'numeric', 'default',
    'check', 'unique', 'top', 'row_number', 'over', 'partition', 'with', 'database', 'schema',
    'grant', 'revoke', 'truncate', 'use', 'show', 'describe', 'explain', 'asc', 'desc'
  ]),
};

export const JAVA_RULES: SyntaxRule = {
  name: 'Java',
  caseSensitive: true,
  lineComments: ['//'],
  blockComments: [{ start: '/*', end: '*/' }],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const',
    'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float',
    'for', 'goto', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native',
    'new', 'null', 'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'strictfp',
    'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'true', 'false', 'try',
    'void', 'volatile', 'while', 'var', 'record', 'sealed', 'permits', 'yield',
    'String', 'Integer', 'Long', 'Double', 'Float', 'Boolean', 'Character', 'Byte', 'Short',
    'Object', 'Class', 'System', 'Math', 'List', 'ArrayList', 'LinkedList', 'Map', 'HashMap',
    'Set', 'HashSet', 'Collections', 'Arrays', 'Override', 'Deprecated', 'SuppressWarnings'
  ]),
};

export const CSHARP_RULES: SyntaxRule = {
  name: 'C#',
  caseSensitive: true,
  lineComments: ['//'],
  blockComments: [{ start: '/*', end: '*/' }],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'abstract', 'as', 'base', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked', 'class',
    'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double', 'else', 'enum', 'event',
    'explicit', 'extern', 'false', 'finally', 'fixed', 'float', 'for', 'foreach', 'goto', 'if',
    'implicit', 'in', 'int', 'interface', 'internal', 'is', 'lock', 'long', 'namespace', 'new', 'null',
    'object', 'operator', 'out', 'override', 'params', 'private', 'protected', 'public', 'readonly',
    'ref', 'return', 'sbyte', 'sealed', 'short', 'sizeof', 'stackalloc', 'static', 'string', 'struct',
    'switch', 'this', 'throw', 'true', 'try', 'typeof', 'uint', 'ulong', 'unchecked', 'unsafe',
    'ushort', 'using', 'virtual', 'void', 'volatile', 'while', 'async', 'await', 'var', 'yield',
    'record', 'init', 'get', 'set', 'value', 'Task', 'List', 'Dictionary'
  ]),
};

export const PHP_RULES: SyntaxRule = {
  name: 'PHP',
  caseSensitive: false,
  lineComments: ['//', '#'],
  blockComments: [{ start: '/*', end: '*/' }],
  stringDelimiters: ['"', "'"],
  variablePrefixes: ['$'],
  keywords: new Set([
    'echo', 'print', 'function', 'class', 'interface', 'trait', 'public', 'protected', 'private',
    'static', 'final', 'abstract', 'const', 'return', 'if', 'else', 'elseif', 'while', 'do', 'for',
    'foreach', 'as', 'break', 'continue', 'switch', 'case', 'default', 'try', 'catch', 'finally',
    'throw', 'new', 'clone', 'instanceof', 'use', 'namespace', 'require', 'require_once', 'include',
    'include_once', 'yield', 'fn', 'match', 'true', 'false', 'null', 'array', 'isset', 'empty',
    'die', 'exit', 'var', 'global', 'extends', 'implements', 'self', 'parent',
    'php', '?php'
  ]),
};

export const RUBY_RULES: SyntaxRule = {
  name: 'Ruby',
  caseSensitive: true,
  lineComments: ['#'],
  blockComments: [{ start: '=begin', end: '=end' }],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'alias', 'and', 'begin', 'break', 'case', 'class', 'def', 'defined?', 'do', 'else', 'elsif',
    'end', 'ensure', 'false', 'for', 'if', 'in', 'module', 'next', 'nil', 'not', 'or', 'redo',
    'rescue', 'retry', 'return', 'self', 'super', 'then', 'true', 'undef', 'unless', 'until',
    'when', 'while', 'yield', 'attr_accessor', 'attr_reader', 'attr_writer', 'require', 'require_relative',
    'include', 'extend', 'puts', 'print', 'raise'
  ]),
};

export const GO_RULES: SyntaxRule = {
  name: 'Go',
  caseSensitive: true,
  lineComments: ['//'],
  blockComments: [{ start: '/*', end: '*/' }],
  multilineStrings: ['`'],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'fallthrough', 'for',
    'func', 'go', 'goto', 'if', 'import', 'interface', 'map', 'package', 'range', 'return', 'select',
    'struct', 'switch', 'type', 'var', 'nil', 'true', 'false', 'iota', 'make', 'new', 'append',
    'len', 'cap', 'copy', 'delete', 'panic', 'recover', 'string', 'int', 'int8', 'int16', 'int32',
    'int64', 'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'float32', 'float64', 'bool', 'byte',
    'rune', 'error'
  ]),
};

export const RUST_RULES: SyntaxRule = {
  name: 'Rust',
  caseSensitive: true,
  lineComments: ['//'],
  blockComments: [{ start: '/*', end: '*/' }],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum', 'extern',
    'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub',
    'ref', 'return', 'self', 'Self', 'static', 'struct', 'super', 'trait', 'true', 'type', 'unsafe',
    'use', 'where', 'while', 'yield', 'i8', 'i16', 'i32', 'i64', 'i128', 'isize', 'u8', 'u16',
    'u32', 'u64', 'u128', 'usize', 'f32', 'f64', 'bool', 'char', 'str', 'String', 'Vec', 'Option',
    'Result', 'Some', 'None', 'Ok', 'Err', 'println', 'format', 'vec'
  ]),
};

export const SHELL_RULES: SyntaxRule = {
  name: 'Shell',
  caseSensitive: true,
  lineComments: ['#'],
  stringDelimiters: ['"', "'"],
  variablePrefixes: ['$'],
  keywords: new Set([
    'if', 'then', 'else', 'elif', 'fi', 'case', 'esac', 'for', 'while', 'until', 'do', 'done',
    'in', 'function', 'select', 'time', 'echo', 'export', 'source', 'exit', 'local', 'return',
    'read', 'set', 'unset', 'alias', 'test', 'cd', 'pwd', 'mkdir', 'rm', 'cp', 'mv', 'cat', 'grep'
  ]),
};

export const POWERSHELL_RULES: SyntaxRule = {
  name: 'PowerShell',
  caseSensitive: false,
  lineComments: ['#'],
  blockComments: [{ start: '<#', end: '#>' }],
  stringDelimiters: ['"', "'"],
  variablePrefixes: ['$'],
  keywords: new Set([
    'if', 'else', 'elseif', 'switch', 'foreach', 'for', 'while', 'do', 'until', 'break', 'continue',
    'return', 'function', 'filter', 'param', 'begin', 'process', 'end', 'try', 'catch', 'finally',
    'throw', 'trap', 'class', 'enum', 'using', 'write-host', 'write-output', 'get-childitem',
    'set-item', 'get-content', 'set-content', 'select-object', 'where-object', 'out-null',
    'exit', 'true', 'false', 'null'
  ]),
};

export const BATCH_RULES: SyntaxRule = {
  name: 'Batch',
  caseSensitive: false,
  lineComments: ['REM ', 'rem ', '::'],
  stringDelimiters: ['"'],
  variablePrefixes: ['%'],
  keywords: new Set([
    '@echo', 'echo', 'off', 'on', 'set', 'if', 'else', 'goto', 'call', 'exit', 'pause', 'for',
    'in', 'do', 'shift', 'choice', 'errorlevel', 'exist', 'not', 'start', 'title', 'cls', 'cd',
    'dir', 'copy', 'del', 'md', 'rd', 'type', 'find', 'findstr', 'ren', 'move', 'xcopy', 'robocopy'
  ]),
};

export const INI_RULES: SyntaxRule = {
  name: 'INI',
  caseSensitive: false,
  lineComments: [';', '#'],
  stringDelimiters: ['"', "'"],
  keywords: new Set([]),
};

export const MARKDOWN_RULES: SyntaxRule = {
  name: 'Markdown',
  caseSensitive: false,
  multilineStrings: [],
  stringDelimiters: [],
  keywords: new Set([]),
};

export const PERL_RULES: SyntaxRule = {
  name: 'Perl',
  caseSensitive: true,
  lineComments: ['#'],
  stringDelimiters: ['"', "'"],
  variablePrefixes: ['$', '@', '%'],
  keywords: new Set([
    'my', 'our', 'local', 'sub', 'if', 'unless', 'else', 'elsif', 'while', 'until', 'for',
    'foreach', 'do', 'next', 'last', 'redo', 'return', 'print', 'use', 'require', 'package',
    'die', 'warn', 'strict', 'warnings'
  ]),
};

export const VB_RULES: SyntaxRule = {
  name: 'Visual Basic',
  caseSensitive: false,
  lineComments: ["'", 'REM ', 'rem '],
  stringDelimiters: ['"'],
  keywords: new Set([
    'dim', 'as', 'public', 'private', 'protected', 'sub', 'function', 'end', 'if', 'then',
    'else', 'elseif', 'for', 'to', 'step', 'next', 'each', 'in', 'while', 'wend', 'do',
    'loop', 'until', 'select', 'case', 'with', 'exit', 'return', 'new', 'set', 'call',
    'const', 'true', 'false', 'nothing', 'string', 'integer', 'boolean', 'long', 'double', 'date'
  ]),
};

export const PASCAL_RULES: SyntaxRule = {
  name: 'Pascal',
  caseSensitive: false,
  lineComments: ['//'],
  blockComments: [{ start: '{', end: '}' }, { start: '(*', end: '*)' }],
  stringDelimiters: ["'"],
  keywords: new Set([
    'program', 'unit', 'interface', 'implementation', 'uses', 'var', 'const', 'type',
    'procedure', 'function', 'begin', 'end', 'if', 'then', 'else', 'case', 'of', 'for',
    'to', 'downto', 'do', 'while', 'repeat', 'until', 'with', 'try', 'except', 'finally',
    'raise', 'class', 'record', 'array', 'string', 'integer', 'boolean', 'true', 'false', 'nil'
  ]),
};

export const COBOL_RULES: SyntaxRule = {
  name: 'COBOL',
  caseSensitive: false,
  lineComments: ['*>'],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'identification', 'division', 'program-id', 'environment', 'data', 'working-storage',
    'section', 'procedure', 'display', 'stop', 'run', 'move', 'to', 'compute', 'perform',
    'varying', 'until', 'if', 'else', 'end-if', 'end-perform', 'pic', 'picture', 'value', 'occurs'
  ]),
};

export const TEX_RULES: SyntaxRule = {
  name: 'TeX',
  caseSensitive: true,
  lineComments: ['%'],
  stringDelimiters: ['"', "'"],
  keywords: new Set([]),
};

export const AWK_RULES: SyntaxRule = {
  name: 'AWK',
  caseSensitive: true,
  lineComments: ['#'],
  stringDelimiters: ['"', "'"],
  variablePrefixes: ['$'],
  keywords: new Set([
    'begin', 'end', 'if', 'else', 'while', 'for', 'do', 'break', 'continue', 'return',
    'exit', 'next', 'print', 'printf', 'getline', 'length', 'substr', 'split', 'index', 'match'
  ]),
};

export const ASM_RULES: SyntaxRule = {
  name: 'Assembler',
  caseSensitive: false,
  lineComments: [';'],
  stringDelimiters: ['"', "'"],
  keywords: new Set([
    'mov', 'push', 'pop', 'add', 'sub', 'inc', 'dec', 'cmp', 'jmp', 'je', 'jne', 'jz',
    'jnz', 'call', 'ret', 'nop', 'lea', 'test', 'xor', 'and', 'or', 'shl', 'shr',
    'eax', 'ebx', 'ecx', 'edx', 'esi', 'edi', 'esp', 'ebp', 'rax', 'rbx', 'rcx', 'rdx',
    'rsi', 'rdi', 'rsp', 'rbp', 'section', 'global', 'extern', 'db', 'dw', 'dd', 'dq'
  ]),
};

export const ALL_SYNTAX_RULES: Record<string, SyntaxRule> = {
  'C/C++': C_CPP_RULES,
  'JavaScript/TypeScript': JS_TS_RULES,
  'Python': PYTHON_RULES,
  'HTML': HTML_RULES,
  'CSS': CSS_RULES,
  'JSON': JSON_RULES,
  'SQL': SQL_RULES,
  'Java': JAVA_RULES,
  'C#': CSHARP_RULES,
  'PHP': PHP_RULES,
  'Ruby': RUBY_RULES,
  'Go': GO_RULES,
  'Rust': RUST_RULES,
  'Shell': SHELL_RULES,
  'PowerShell': POWERSHELL_RULES,
  'Batch': BATCH_RULES,
  'INI': INI_RULES,
  'Markdown': MARKDOWN_RULES,
  'Perl': PERL_RULES,
  'Visual Basic': VB_RULES,
  'Pascal': PASCAL_RULES,
  'COBOL': COBOL_RULES,
  'TeX': TEX_RULES,
  'AWK': AWK_RULES,
  'Assembler': ASM_RULES,
};

export class SyntaxHighlighter {
  public static getRuleByName(name?: string): SyntaxRule | undefined {
    if (!name || name === 'Text' || name === 'テキスト' || name === '基本') return undefined;
    if (ALL_SYNTAX_RULES[name]) return ALL_SYNTAX_RULES[name];
    const lower = name.toLowerCase();
    for (const key of Object.keys(ALL_SYNTAX_RULES)) {
      if (key.toLowerCase() === lower || ALL_SYNTAX_RULES[key].name.toLowerCase() === lower) {
        return ALL_SYNTAX_RULES[key];
      }
    }
    return undefined;
  }

  /**
   * 正規表現キーワードの色指定ラベルを TokenType に変換
   */
  public static mapRegexColorNameToTokenType(colorName: string): TokenType {
    const trimmed = (colorName || '').trim();
    const regexMatch = trimmed.match(/^正規表現キーワード([1-9]|10)$/);
    if (regexMatch) {
      return `regex${regexMatch[1]}` as TokenType;
    }
    if (trimmed === 'URL' || trimmed.toLowerCase() === 'url') return 'url';
    if (trimmed === '強調キーワード1' || trimmed === 'キーワード (予約語)') return 'keyword';
    const kwMatch = trimmed.match(/^強調キーワード([2-9]|10)$/);
    if (kwMatch) {
      return `keyword${kwMatch[1]}` as TokenType;
    }
    if (trimmed === 'コメント') return 'comment';
    if (trimmed === '文字列') return 'string';
    if (trimmed === '数値') return 'number';
    return 'regex1';
  }

  /**
   * サクラエディタ / bregonig 形式 (/pattern/flags, m<delim>pattern<delim>flags) または
   * 生正規表現文字列を安全にコンパイルする
   */
  public static compileRegexKeywordPattern(rawPattern: string): RegExp | null {
    const trimmed = (rawPattern || '').trim();
    if (!trimmed) return null;

    // '///k' や '//k' のような空パターンは無視
    if (/^\/+\s*[a-zA-Z]*$/.test(trimmed)) {
      return null;
    }

    let source = trimmed;
    let flags = 'g';
    let parsedDelimited = false;

    const appendValidJsFlags = (rawFlags: string) => {
      // 'k' はサクラエディタの正規表現キーワード識別フラグのため除外し、JS 標準フラグのみ反映
      if (rawFlags.includes('i')) flags += 'i';
      if (rawFlags.includes('m')) flags += 'm';
      if (rawFlags.includes('u')) flags += 'u';
      if (rawFlags.includes('s')) flags += 's';
    };

    const unescapeNonMetaDelim = (patternBody: string, delim: string): string => {
      // 正規表現メタ文字・バックスラッシュはそのまま残し、# / ! @ 等の非メタ区切り文字のみアンエスケープ
      if ('^$*+?.()|[]{}\\'.includes(delim)) {
        return patternBody;
      }
      let out = '';
      for (let idx = 0; idx < patternBody.length; idx++) {
        const ch = patternBody[idx];
        if (ch === '\\' && idx + 1 < patternBody.length) {
          const next = patternBody[idx + 1];
          if (next === delim) {
            out += delim;
            idx++;
            continue;
          }
          out += ch + next;
          idx++;
          continue;
        }
        out += ch;
      }
      return out;
    };

    // 1. bregonig 形式: m<delim>...<delim>[flags] (任意非英数・非空白・非バックスラッシュ区切り)
    if (trimmed.length >= 3 && trimmed[0] === 'm') {
      const delim = trimmed[1];
      if (/^[^a-zA-Z0-9\s\\]$/.test(delim)) {
        let closeIdx = -1;
        for (let pos = 2; pos < trimmed.length; pos++) {
          const ch = trimmed[pos];
          if (ch === '\\') {
            pos++;
            continue;
          }
          if (ch === delim) {
            closeIdx = pos;
            break;
          }
        }
        if (closeIdx !== -1) {
          const rawFlags = trimmed.slice(closeIdx + 1);
          if (/^[a-zA-Z]*$/.test(rawFlags)) {
            if (closeIdx === 2) return null; // m##k 等の空パターン
            source = unescapeNonMetaDelim(trimmed.slice(2, closeIdx), delim);
            appendValidJsFlags(rawFlags);
            parsedDelimited = true;
          }
        }
      }
    }

    // 2. サクラエディタ形式: /pattern/k, /pattern/ki 等
    if (!parsedDelimited && trimmed[0] === '/') {
      const slashMatch = trimmed.match(/^\/(.+)\/([a-zA-Z]*)$/);
      if (slashMatch) {
        source = slashMatch[1];
        appendValidJsFlags(slashMatch[2]);
      }
    }

    if (!source) return null;

    // ReDoS 対策の静的安全性チェック
    const safety = SearchEngine.validateRegexSafety(source);
    if (!safety.safe) return null;

    try {
      return new RegExp(source, flags);
    } catch {
      return null;
    }
  }

  private static splitKeywordSet(
    rawWords: Iterable<string>,
    caseSensitive: boolean
  ): { wordSet: Set<string>; nonWordKeywords: string[] } {
    const wordSet = new Set<string>();
    const nonWordSet = new Set<string>();

    for (const raw of rawWords) {
      const w = raw.trim();
      if (!w) continue;
      const normalized = caseSensitive ? w : w.toLowerCase();
      if (/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(w)) {
        wordSet.add(normalized);
      } else {
        nonWordSet.add(normalized);
      }
    }

    // 長いキーワードを優先して最長一致させる
    const nonWordKeywords = Array.from(nonWordSet).sort((a, b) => b.length - a.length);
    return { wordSet, nonWordKeywords };
  }

  public static buildRuleForType(
    typeItem?: TypeSettingItem,
    commonKeywordSets?: Array<{ id?: number; name: string; caseSensitive?: boolean; keywords: string[] }> | Record<string, { matchCase?: boolean; keywords: string[] }>
  ): SyntaxRule | undefined {
    if (!typeItem) return undefined;
    const base = SyntaxHighlighter.getRuleByName(typeItem.syntaxName || typeItem.name);

    const hasKeywordSet1 = !!(typeItem.keywordSet1 && typeItem.keywordSet1.trim());
    const hasKeywordSets2to10 = !!typeItem.keywordSets2to10?.some((k) => !!(k && k.trim()));
    const hasRegexKeywords = !!(typeItem.useRegexKeywords && typeItem.regexKeywords && typeItem.regexKeywords.length > 0);
    const hasCommentStyle = !!(
      typeItem.commentStyle?.block1?.start ||
      typeItem.commentStyle?.block2?.start ||
      typeItem.commentStyle?.line1 ||
      typeItem.commentStyle?.line2 ||
      typeItem.commentStyle?.line3
    );

    // 1. コメントスタイルは typeItem.commentStyle の設定のみを使用（未設定言語に勝手なコメントを混入しない）
    const blockComments: BlockCommentRule[] = [];
    const lineComments: string[] = [];
    const lineCommentColumns: number[] = [];
    const typeWithCols = typeItem as TypeSettingItem & {
      lineCommentColumn1?: number;
      lineCommentColumn2?: number;
      lineCommentColumn3?: number;
    };
    if (typeItem.commentStyle) {
      const cs = typeItem.commentStyle;
      if (cs.block1?.start && cs.block1?.end) {
        blockComments.push({ start: cs.block1.start, end: cs.block1.end });
      }
      if (cs.block2?.start && cs.block2?.end) {
        if (!blockComments.some((b) => b.start === cs.block2!.start && b.end === cs.block2!.end)) {
          blockComments.push({ start: cs.block2.start, end: cs.block2.end });
        }
      }
      const customLinePairs: Array<{ prefix?: string; col: number }> = [
        { prefix: cs.line1, col: typeWithCols.lineCommentColumn1 ?? -1 },
        { prefix: cs.line2, col: typeWithCols.lineCommentColumn2 ?? -1 },
        { prefix: cs.line3, col: typeWithCols.lineCommentColumn3 ?? -1 },
      ];
      for (const pair of customLinePairs) {
        if (!pair.prefix) continue;
        if (!lineComments.some((existing, idx) => existing === pair.prefix && lineCommentColumns[idx] === pair.col)) {
          lineComments.push(pair.prefix);
          lineCommentColumns.push(pair.col);
        }
      }
    }

    const isPlainDocumentType =
      !base ||
      base.name === 'Markdown' ||
      typeItem.syntaxName === 'Text' ||
      typeItem.syntaxName === 'Markdown';

    // 文字列リテラル・数値の強調は colorSettings.{string,doubleString,number}.show に従う
    const singleStringShow = typeItem.colorSettings?.string
      ? typeItem.colorSettings.string.show !== false
      : !isPlainDocumentType;
    const doubleStringShow = typeItem.colorSettings?.doubleString
      ? typeItem.colorSettings.doubleString.show !== false
      : singleStringShow;
    const numberShow = typeItem.colorSettings?.number
      ? typeItem.colorSettings.number.show !== false
      : !isPlainDocumentType;
    const defaultStringDelims =
      base?.stringDelimiters ?? (singleStringShow || doubleStringShow ? ["'", '"'] : []);
    const stringDelimiters: string[] = [];
    for (const d of defaultStringDelims) {
      if (d === "'" && !singleStringShow) continue;
      if (d === '"' && !doubleStringShow) continue;
      stringDelimiters.push(d);
    }
    if (isPlainDocumentType) {
      if (singleStringShow && !stringDelimiters.includes("'")) stringDelimiters.push("'");
      if (doubleStringShow && !stringDelimiters.includes('"')) stringDelimiters.push('"');
    }
    const multilineStrings =
      (singleStringShow || doubleStringShow) && base?.multilineStrings
        ? [...base.multilineStrings]
        : [];
    const highlightNumbers = numberShow;

    if (
      !hasKeywordSet1 &&
      !hasKeywordSets2to10 &&
      !hasRegexKeywords &&
      !hasCommentStyle &&
      stringDelimiters.length === 0 &&
      !highlightNumbers
    ) {
      return undefined;
    }

    // 文字列エスケープ方式・行内のみ・行末まで色分け (タイプ別設定のカラータブ連動)
    const stringEscapeMode: 'backslash' | 'double' | 'none' =
      typeItem.stringEscape === 'なし'
        ? 'none'
        : typeItem.stringEscape?.includes('""') || typeItem.stringEscape?.includes("''")
        ? 'double'
        : 'backslash';

    // 強調キーワード・正規表現キーワードは明示的に設定されたもののみを正とする
    const rule: SyntaxRule = {
      name: base?.name || typeItem.syntaxName || typeItem.name,
      caseSensitive: base?.caseSensitive ?? true,
      keywords: new Set<string>(),
      keywords2: undefined,
      lineComments,
      lineCommentColumns,
      blockComments,
      stringDelimiters,
      multilineStrings,
      stringEscapeMode,
      stringLineOnly: typeItem.stringLineOnly !== undefined ? typeItem.stringLineOnly : true,
      stringEndLine: typeItem.stringEndLine !== undefined ? typeItem.stringEndLine : true,
      highlightNumbers,
      keywordSets: [],
      regexKeywords: [],
    };

    // 2. キーワードセットマップ構築 (共通設定 & localStorage 連携)
    const kwSetMap = new Map<string, { caseSensitive: boolean; keywords: string[] }>();

    if (Array.isArray(commonKeywordSets)) {
      for (const s of commonKeywordSets) {
        if (s.name) {
          kwSetMap.set(s.name.trim().toLowerCase(), {
            caseSensitive: s.caseSensitive ?? true,
            keywords: s.keywords,
          });
        }
      }
    } else if (commonKeywordSets && typeof commonKeywordSets === 'object') {
      for (const [k, v] of Object.entries(commonKeywordSets)) {
        kwSetMap.set(k.trim().toLowerCase(), {
          caseSensitive: v.matchCase ?? true,
          keywords: v.keywords,
        });
      }
    }

    // localStorage の最新キーワードセットデータを自動同期 (commonKeywordSets 省略時のみ)
    if (commonKeywordSets === undefined && typeof window !== 'undefined' && window.localStorage) {
      try {
        const savedKwd = localStorage.getItem('sakura_keyword_sets_data');
        if (savedKwd) {
          const parsed = JSON.parse(savedKwd);
          for (const [k, v] of Object.entries<any>(parsed)) {
            kwSetMap.set(k.trim().toLowerCase(), {
              caseSensitive: v.matchCase ?? true,
              keywords: v.keywords || [],
            });
          }
        }
      } catch {}
    }

    // 3. 強調キーワード1の紐付け（明示的に設定されている場合のみ適用。「なし」の場合は強調しない）
    const rawSet1Name = (typeItem.keywordSet1 ?? '').trim();
    const targetSet1 = rawSet1Name.toLowerCase();
    if (targetSet1) {
      if (kwSetMap.has(targetSet1)) {
        const data1 = kwSetMap.get(targetSet1)!;
        const { wordSet, nonWordKeywords } = SyntaxHighlighter.splitKeywordSet(data1.keywords, data1.caseSensitive);
        rule.caseSensitive = data1.caseSensitive;
        rule.keywords = wordSet;
        rule.keywordSets!.push({
          index: 1,
          keywords: wordSet,
          caseSensitive: data1.caseSensitive,
          nonWordKeywords,
        });
      } else {
        // 共通設定に存在しないビルトイン言語名が明示指定された場合のみ該当言語ルールを参照
        const builtinFallback = SyntaxHighlighter.getRuleByName(rawSet1Name);
        if (builtinFallback && builtinFallback.keywords.size > 0) {
          const cs = builtinFallback.caseSensitive ?? true;
          const { wordSet, nonWordKeywords } = SyntaxHighlighter.splitKeywordSet(builtinFallback.keywords, cs);
          rule.caseSensitive = cs;
          rule.keywords = wordSet;
          rule.keywordSets!.push({
            index: 1,
            keywords: wordSet,
            caseSensitive: cs,
            nonWordKeywords,
          });
        }
      }
    }

    // 4. 強調キーワード2〜10の紐付け
    if (typeItem.keywordSets2to10 && Array.isArray(typeItem.keywordSets2to10)) {
      for (let i = 0; i < typeItem.keywordSets2to10.length; i++) {
        const setName = (typeItem.keywordSets2to10[i] || '').trim().toLowerCase();
        if (setName && kwSetMap.has(setName)) {
          const data = kwSetMap.get(setName)!;
          const { wordSet, nonWordKeywords } = SyntaxHighlighter.splitKeywordSet(data.keywords, data.caseSensitive);
          rule.keywordSets!.push({
            index: i + 2,
            keywords: wordSet,
            caseSensitive: data.caseSensitive,
            nonWordKeywords,
          });
        }
      }
    }

    // 5. 正規表現キーワードのコンパイル・紐付け（useRegexKeywords が有効な場合のみ適用）
    if (hasRegexKeywords && typeItem.regexKeywords) {
      for (const entry of typeItem.regexKeywords) {
        const compiled = SyntaxHighlighter.compileRegexKeywordPattern(entry.pattern);
        if (compiled) {
          rule.regexKeywords!.push({
            regex: compiled,
            tokenType: SyntaxHighlighter.mapRegexColorNameToTokenType(entry.colorName),
          });
        }
      }
    }

    // 6. 毎行のソート・ハイフン判定・非ASCII有無判定を事前計算してキャッシュ
    if (rule.keywordSets && rule.keywordSets.length > 1) {
      rule.keywordSets.sort((a, b) => a.index - b.index);
    }
    rule.hasNonWordKeywords =
      rule.keywordSets?.some((ks) => ks.nonWordKeywords && ks.nonWordKeywords.length > 0) ?? false;
    rule.allowHyphenInWord =
      rule.name === 'CSS' ||
      (rule.keywordSets?.some((ks) => {
        for (const w of ks.keywords) {
          if (w.includes('-')) return true;
        }
        return false;
      }) ?? false);

    return rule;
  }

  public static tokenizeLine(
    text: string,
    rule?: SyntaxRule,
    stateIn?: SyntaxLineState
  ): { tokens: Token[]; nextState: SyntaxLineState } {
    const tokens: Token[] = [];
    const len = text.length;
    let i = 0;
    const nextState: SyntaxLineState = { ...stateIn };

    // 1. 継続している複数行ブロックコメントの処理
    if (nextState.blockCommentEnd) {
      const endIdx = text.indexOf(nextState.blockCommentEnd, 0);
      if (endIdx === -1) {
        tokens.push({ type: 'comment', start: 0, end: len });
        return { tokens, nextState };
      } else {
        const commentEnd = endIdx + nextState.blockCommentEnd.length;
        tokens.push({ type: 'comment', start: 0, end: commentEnd });
        delete nextState.blockCommentEnd;
        i = commentEnd;
      }
    }

    // 2. 継続している複数行文字列リテラル / Markdownコードブロックの処理
    if (nextState.multilineStringDelimiter) {
      const delim = nextState.multilineStringDelimiter;
      const escMode = rule?.stringEscapeMode ?? 'backslash';
      const tokenType: TokenType = delim === '"' ? 'doubleString' : 'string';
      const foundEnd = SyntaxHighlighter.findClosingDelimiter(text, i, delim, escMode);

      if (foundEnd === -1) {
        tokens.push({ type: tokenType, start: i, end: len });
        return { tokens, nextState };
      } else {
        const strEnd = foundEnd + delim.length;
        tokens.push({ type: tokenType, start: i, end: strEnd });
        delete nextState.multilineStringDelimiter;
        i = strEnd;
      }
    }

    // 後方互換性のためルール定義のコメント・区切り文字を正規化
    const lineComments = rule?.lineComments || (rule?.lineComment ? [rule.lineComment] : []);
    const lineCommentColumns = rule?.lineCommentColumns;
    const blockComments = rule?.blockComments || (rule?.blockCommentStart && rule?.blockCommentEnd ? [{ start: rule.blockCommentStart, end: rule.blockCommentEnd }] : []);
    const stringDelims = rule?.stringDelimiters !== undefined ? rule.stringDelimiters : [];
    const multilineDelims = rule?.multilineStrings || [];
    const stringEscapeMode = rule?.stringEscapeMode ?? 'backslash';
    const stringLineOnly = rule?.stringLineOnly ?? true;
    const stringEndLine = rule?.stringEndLine ?? true;
    const isCaseSensitive = rule?.caseSensitive ?? true;
    const highlightNumbers = rule?.highlightNumbers !== false;

    // 正規表現キーワードの行内マッチ区間を事前収集（コンパイル済み RegExp を lastIndex=0 で再利用）
    // occupied を start 昇順の非重複配列として維持し、2ポインタ走査＋線形マージで O(N^2) を解消する
    const regexMatchByStart = new Map<number, { end: number; tokenType: TokenType }>();
    if (rule?.regexKeywords && rule.regexKeywords.length > 0 && text.length > 0) {
      let occupied: Array<{ start: number; end: number }> = [];
      for (const rk of rule.regexKeywords) {
        const rx = rk.regex;
        rx.lastIndex = 0;
        let match: RegExpExecArray | null;
        let guard = 0;
        let occIdx = 0;
        const occLen = occupied.length;
        let added: Array<{ start: number; end: number }> | null = null;
        while ((match = rx.exec(text)) !== null && guard < 1000) {
          guard++;
          const mStart = match.index;
          const mEnd = mStart + match[0].length;
          if (mEnd === mStart) {
            rx.lastIndex = mStart + 1;
            continue;
          }
          while (occIdx < occLen && occupied[occIdx].end <= mStart) {
            occIdx++;
          }
          const overlaps = occIdx < occLen && occupied[occIdx].start < mEnd;
          if (!overlaps) {
            if (!added) added = [];
            added.push({ start: mStart, end: mEnd });
            regexMatchByStart.set(mStart, { end: mEnd, tokenType: rk.tokenType });
          }
        }
        rx.lastIndex = 0;
        if (added && added.length > 0) {
          if (occLen === 0) {
            occupied = added;
          } else {
            const merged: Array<{ start: number; end: number }> = [];
            let a = 0;
            let b = 0;
            while (a < occLen && b < added.length) {
              if (occupied[a].start < added[b].start) {
                merged.push(occupied[a++]);
              } else {
                merged.push(added[b++]);
              }
            }
            while (a < occLen) merged.push(occupied[a++]);
            while (b < added.length) merged.push(added[b++]);
            occupied = merged;
          }
        }
      }
    }

    const allowHyphenInWord =
      rule?.allowHyphenInWord ??
      (rule?.name === 'CSS' ||
        (rule?.keywordSets?.some((ks) => {
          for (const w of ks.keywords) {
            if (w.includes('-')) return true;
          }
          return false;
        }) ?? false));

    const hasNonWordKeywords =
      rule?.hasNonWordKeywords ??
      (rule?.keywordSets?.some((ks) => ks.nonWordKeywords && ks.nonWordKeywords.length > 0) ?? false);
    const textLower = hasNonWordKeywords ? text.toLowerCase() : '';

    // 3. 行内トークン解析ループ
    while (i < len) {
      // ルール未指定の場合のみ URL 以外のテキストを素通し
      if (!rule) {
        if (text.startsWith('http://', i) || text.startsWith('https://', i) || text.startsWith('mailto:', i) || text.startsWith('ftp://', i)) {
          const start = i;
          while (i < len && !/[\s"'<>\u3000\uff08\uff09()[\]{}]/.test(text[i])) {
            i++;
          }
          tokens.push({ type: 'url', start, end: i });
          continue;
        }
        const start = i;
        while (
          i < len &&
          !text.startsWith('http://', i) &&
          !text.startsWith('https://', i) &&
          !text.startsWith('mailto:', i) &&
          !text.startsWith('ftp://', i)
        ) {
          i++;
        }
        tokens.push({ type: 'text', start, end: i });
        continue;
      }

      // 3.1. ブロックコメントの開始判定
      let matchedBlock = false;
      for (const bc of blockComments) {
        if (text.startsWith(bc.start, i)) {
          const start = i;
          const endIdx = text.indexOf(bc.end, i + bc.start.length);
          if (endIdx === -1) {
            tokens.push({ type: 'comment', start, end: len });
            nextState.blockCommentEnd = bc.end;
            return { tokens, nextState };
          } else {
            const commentEnd = endIdx + bc.end.length;
            tokens.push({ type: 'comment', start, end: commentEnd });
            i = commentEnd;
            matchedBlock = true;
            break;
          }
        }
      }
      if (matchedBlock) continue;

      // 3.2. 行コメントの判定 (O(1) 比較 + REM 単語境界 + 桁制限対応)
      if (SyntaxHighlighter.matchLineCommentAt(text, i, lineComments, lineCommentColumns)) {
        tokens.push({ type: 'comment', start: i, end: len });
        return { tokens, nextState };
      }

      // 3.3. 複数行文字列の判定 (エスケープ対応)
      let matchedMultiline = false;
      for (const ml of multilineDelims) {
        if (text.startsWith(ml, i)) {
          const start = i;
          const endIdx = SyntaxHighlighter.findClosingDelimiter(
            text,
            i + ml.length,
            ml,
            stringEscapeMode
          );
          if (endIdx === -1) {
            tokens.push({ type: 'string', start, end: len });
            nextState.multilineStringDelimiter = ml;
            return { tokens, nextState };
          } else {
            const strEnd = endIdx + ml.length;
            tokens.push({ type: 'string', start, end: strEnd });
            i = strEnd;
            matchedMultiline = true;
            break;
          }
        }
      }
      if (matchedMultiline) continue;

      // 3.4. 単一行／行跨ぎ文字列リテラル (stringEscapeMode / stringLineOnly / stringEndLine 準拠)
      if (stringDelims.includes(text[i])) {
        const quote = text[i];
        const start = i;
        let scan = i + 1;
        let closed = false;
        while (scan < len) {
          if (stringEscapeMode === 'backslash' && text[scan] === '\\' && scan + 1 < len) {
            scan += 2;
            continue;
          }
          if (text[scan] === quote) {
            if (stringEscapeMode === 'double' && scan + 1 < len && text[scan + 1] === quote) {
              scan += 2;
              continue;
            }
            scan++; // 閉じクォートを消費
            closed = true;
            break;
          }
          scan++;
        }
        const tokType: TokenType = quote === '"' ? 'doubleString' : 'string';
        if (closed) {
          tokens.push({ type: tokType, start, end: scan });
          i = scan;
          continue;
        }
        // 未閉じの場合の挙動
        if (!stringLineOnly) {
          // 複数行継続モード: 行末まで色分けし次行へ継続
          tokens.push({ type: tokType, start, end: len });
          nextState.multilineStringDelimiter = quote;
          return { tokens, nextState };
        }
        if (stringEndLine) {
          // 終了文字がない場合行末まで色分け
          tokens.push({ type: tokType, start, end: len });
          return { tokens, nextState };
        }
        // 終了文字がない場合は色分けしない (開始クォートのみ通常文字として進める)
        tokens.push({ type: 'text', start, end: start + 1 });
        i = start + 1;
        continue;
      }

      // 3.5. 正規表現キーワードの判定（設定されているルールをリスト順に最優先適用）
      const rxMatch = regexMatchByStart.get(i);
      if (rxMatch) {
        tokens.push({ type: rxMatch.tokenType, start: i, end: rxMatch.end });
        i = rxMatch.end;
        continue;
      }

      // 3.6. URL / メールアドレスの検出 (サクラエディタ標準: 青色＋下線表示)
      if (text.startsWith('http://', i) || text.startsWith('https://', i) || text.startsWith('mailto:', i) || text.startsWith('ftp://', i)) {
        const start = i;
        while (i < len && !/[\s"'<>\u3000\uff08\uff09()[\]{}]/.test(text[i])) {
          i++;
        }
        tokens.push({ type: 'url', start, end: i });
        continue;
      }

      // 3.7. 記号・日本語・非ASCIIを含む強調キーワード 1〜10 の判定 (substring 割り当てなし)
      if (hasNonWordKeywords && rule.keywordSets && rule.keywordSets.length > 0) {
        let matchedNonWord: { end: number; type: TokenType } | null = null;
        for (const ks of rule.keywordSets) {
          if (!ks.nonWordKeywords || ks.nonWordKeywords.length === 0) continue;
          const haystack = ks.caseSensitive ? text : textLower;
          for (const kw of ks.nonWordKeywords) {
            if (haystack.startsWith(kw, i)) {
              const endPos = i + kw.length;
              // キーワード端が英数字なら単語境界を確認
              const startsWord = /[a-zA-Z0-9_]/.test(kw[0]);
              const endsWord = /[a-zA-Z0-9_]/.test(kw[kw.length - 1]);
              const prevOk = !startsWord || i === 0 || !/[a-zA-Z0-9_]/.test(text[i - 1]);
              const nextOk = !endsWord || endPos >= len || !/[a-zA-Z0-9_]/.test(text[endPos]);
              if (prevOk && nextOk) {
                matchedNonWord = {
                  end: endPos,
                  type: ks.index === 1 ? 'keyword' : (`keyword${ks.index}` as TokenType),
                };
                break;
              }
            }
          }
          if (matchedNonWord) break;
        }
        if (matchedNonWord) {
          tokens.push({ type: matchedNonWord.type, start: i, end: matchedNonWord.end });
          i = matchedNonWord.end;
          continue;
        }
      }

      // 3.8. 数値（プログラミング言語タイプかつカラー表示 ON の場合のみ）
      if (highlightNumbers && text.charCodeAt(i) >= 48 && text.charCodeAt(i) <= 57) {
        const start = i;
        const numEnd = SyntaxHighlighter.scanNumericLiteral(text, start);
        if (numEnd > start) {
          tokens.push({ type: 'number', start, end: numEnd });
          i = numEnd;
          continue;
        }
        // 不正サフィックス付き数値様トークン (例: 123abcdef, 10em, 0x10g) は識別子境界まで通常テキスト
        let badEnd = start + 1;
        while (badEnd < len && SyntaxHighlighter.isAsciiIdentChar(text.charCodeAt(badEnd))) {
          badEnd++;
        }
        tokens.push({ type: 'text', start, end: badEnd });
        i = badEnd;
        continue;
      }

      // 3.9. 英数字単語 / 強調キーワード 1〜10
      if (/[a-zA-Z_]/.test(text[i])) {
        const start = i;
        while (i < len && (allowHyphenInWord ? /[a-zA-Z0-9_-]/.test(text[i]) : /[a-zA-Z0-9_]/.test(text[i]))) {
          i++;
        }
        let end = i;
        const rawWord = text.substring(start, end);
        const testWord = isCaseSensitive ? rawWord : rawWord.toLowerCase();

        const matchWord = (word: string): TokenType => {
          if (rule.keywordSets !== undefined) {
            for (const ks of rule.keywordSets) {
              const wordToTest = ks.caseSensitive ? word : word.toLowerCase();
              if (ks.keywords.has(wordToTest)) {
                return ks.index === 1 ? 'keyword' : (`keyword${ks.index}` as TokenType);
              }
            }
            return 'text';
          }
          if (rule.keywords.has(isCaseSensitive ? word : word.toLowerCase())) {
            return 'keyword';
          }
          if (rule.keywords2?.has(isCaseSensitive ? word : word.toLowerCase())) {
            return 'keyword2';
          }
          return 'text';
        };

        let matchedType = matchWord(rawWord);

        // ハイフン許可時に return-1 のような式を単一識別子として飲み込まないよう、先頭セグメントを再判定
        if (matchedType === 'text' && allowHyphenInWord) {
          const hyphenPos = rawWord.indexOf('-');
          if (hyphenPos > 0) {
            const prefixWord = text.substring(start, start + hyphenPos);
            const prefixType = matchWord(prefixWord);
            if (prefixType !== 'text') {
              matchedType = prefixType;
              end = start + hyphenPos;
              i = end;
            } else {
              end = start + hyphenPos;
              i = end;
            }
          }
        }
        void testWord;

        if (matchedType === 'text') {
          const prev = tokens.length > 0 ? tokens[tokens.length - 1] : undefined;
          if (prev && prev.type === 'text' && prev.end === start) {
            prev.end = end;
          } else {
            tokens.push({ type: 'text', start, end });
          }
        } else {
          tokens.push({ type: matchedType, start, end });
        }
        continue;
      }

      // 3.10. 記号・空白・その他 (連続する text トークンは結合してアロケーション削減)
      const prev = tokens.length > 0 ? tokens[tokens.length - 1] : undefined;
      if (prev && prev.type === 'text' && prev.end === i) {
        prev.end = i + 1;
      } else {
        tokens.push({ type: 'text', start: i, end: i + 1 });
      }
      i++;
    }

    return { tokens, nextState };
  }

  /**
   * エスケープシーケンス（backslash / double）を考慮して複数行文字列の閉じ区切り位置を返す
   */
  private static findClosingDelimiter(
    text: string,
    startIndex: number,
    delim: string,
    escMode: 'backslash' | 'double' | 'none'
  ): number {
    const len = text.length;
    let scan = startIndex;
    while (scan < len) {
      if (escMode === 'backslash' && text[scan] === '\\' && scan + 1 < len) {
        scan += 2;
        continue;
      }
      if (delim.length === 1 ? text[scan] === delim : text.startsWith(delim, scan)) {
        if (
          escMode === 'double' &&
          delim.length === 1 &&
          scan + 1 < len &&
          text[scan + 1] === delim
        ) {
          scan += 2;
          continue;
        }
        return scan;
      }
      scan++;
    }
    return -1;
  }

  private static isAsciiDigit(code: number): boolean {
    return code >= 48 && code <= 57;
  }

  private static isAsciiHexDigit(code: number): boolean {
    return (
      (code >= 48 && code <= 57) ||
      (code >= 65 && code <= 70) ||
      (code >= 97 && code <= 102)
    );
  }

  private static isAsciiIdentChar(code: number): boolean {
    return (
      (code >= 48 && code <= 57) ||
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      code === 95
    );
  }

  /**
   * 位置 i での行コメント一致判定 (O(1) 比較 / Batch REM 単語境界＆直後空白・行末 / 桁指定対応)
   */
  private static matchLineCommentAt(
    text: string,
    i: number,
    lineComments: string[],
    lineCommentColumns?: number[]
  ): boolean {
    const len = text.length;
    for (let idx = 0; idx < lineComments.length; idx++) {
      const lc = lineComments[idx];
      if (!lc) continue;
      const reqCol = lineCommentColumns && idx < lineCommentColumns.length ? lineCommentColumns[idx] : -1;
      if (reqCol >= 0 && i !== reqCol) continue;

      const lcLen = lc.length;
      if (
        (lcLen === 3 || (lcLen === 4 && lc.charCodeAt(3) === 32)) &&
        (lc.charCodeAt(0) | 32) === 114 && // 'r'
        (lc.charCodeAt(1) | 32) === 101 && // 'e'
        (lc.charCodeAt(2) | 32) === 109    // 'm'
      ) {
        // 先行文字が識別子なら REM ではない
        if (i > 0 && SyntaxHighlighter.isAsciiIdentChar(text.charCodeAt(i - 1))) continue;
        if (i + 3 > len) continue;
        if (
          (text.charCodeAt(i) | 32) !== 114 ||
          (text.charCodeAt(i + 1) | 32) !== 101 ||
          (text.charCodeAt(i + 2) | 32) !== 109
        ) {
          continue;
        }
        // REM の直後は行末または半角空白/タブのみ許可 (remove_file.txt 等の誤検出を防止)
        if (i + 3 === len) return true;
        const nextCode = text.charCodeAt(i + 3);
        if (nextCode === 32 || nextCode === 9) return true;
        continue;
      }

      if (text.startsWith(lc, i)) {
        return true;
      }
    }
    return false;
  }

  /**
   * 位置 start の数値リテラル終端を返す。不正な数値（例: 123abcdef, 10em, 0x10g）は -1 を返す。
   */
  private static scanNumericLiteral(text: string, start: number): number {
    const len = text.length;
    if (start > 0 && SyntaxHighlighter.isAsciiIdentChar(text.charCodeAt(start - 1))) {
      return -1;
    }

    const consumeIntSuffix = (pos: number): number => {
      if (pos >= len) return pos;
      const tail = text.slice(pos, pos + 4);
      const m = tail.match(/^(?:[uU](?:[lL]{1,2})?|[lL]{1,2}[uU]?|n)(?![a-zA-Z0-9_])/);
      return m ? pos + m[0].length : pos;
    };

    const consumeFloatSuffix = (pos: number): number => {
      if (pos >= len) return pos;
      const ch = text[pos];
      if (
        (ch === 'f' || ch === 'F' || ch === 'l' || ch === 'L') &&
        (pos + 1 >= len || !SyntaxHighlighter.isAsciiIdentChar(text.charCodeAt(pos + 1)))
      ) {
        return pos + 1;
      }
      return pos;
    };

    // 1. 16 進リテラル: 0x / 0X
    if (
      text.charCodeAt(start) === 48 &&
      start + 1 < len &&
      (text.charCodeAt(start + 1) === 120 || text.charCodeAt(start + 1) === 88)
    ) {
      let p = start + 2;
      if (p >= len || !SyntaxHighlighter.isAsciiHexDigit(text.charCodeAt(p))) return -1;
      p++;
      while (p < len) {
        const c = text.charCodeAt(p);
        if (SyntaxHighlighter.isAsciiHexDigit(c)) {
          p++;
        } else if (c === 95 && p + 1 < len && SyntaxHighlighter.isAsciiHexDigit(text.charCodeAt(p + 1))) {
          p += 2;
        } else {
          break;
        }
      }
      p = consumeIntSuffix(p);
      if (p < len && SyntaxHighlighter.isAsciiIdentChar(text.charCodeAt(p))) return -1;
      return p;
    }

    // 2. 2 進リテラル: 0b / 0B
    if (
      text.charCodeAt(start) === 48 &&
      start + 1 < len &&
      (text.charCodeAt(start + 1) === 98 || text.charCodeAt(start + 1) === 66)
    ) {
      let p = start + 2;
      if (p >= len || (text.charCodeAt(p) !== 48 && text.charCodeAt(p) !== 49)) return -1;
      p++;
      while (p < len) {
        const c = text.charCodeAt(p);
        if (c === 48 || c === 49) {
          p++;
        } else if (c === 95 && p + 1 < len && (text.charCodeAt(p + 1) === 48 || text.charCodeAt(p + 1) === 49)) {
          p += 2;
        } else {
          break;
        }
      }
      p = consumeIntSuffix(p);
      if (p < len && SyntaxHighlighter.isAsciiIdentChar(text.charCodeAt(p))) return -1;
      return p;
    }

    // 3. 10 進リテラル (整数 / 小数 / 指数表記)
    let p = start + 1;
    let hasFractionOrExp = false;
    while (p < len) {
      const c = text.charCodeAt(p);
      if (SyntaxHighlighter.isAsciiDigit(c)) {
        p++;
      } else if (c === 95 && p + 1 < len && SyntaxHighlighter.isAsciiDigit(text.charCodeAt(p + 1))) {
        p += 2;
      } else {
        break;
      }
    }

    // 小数部は最大 1 回、かつ '.' の直後が数字のときのみ
    if (p + 1 < len && text.charCodeAt(p) === 46 && SyntaxHighlighter.isAsciiDigit(text.charCodeAt(p + 1))) {
      hasFractionOrExp = true;
      p += 2;
      while (p < len) {
        const c = text.charCodeAt(p);
        if (SyntaxHighlighter.isAsciiDigit(c)) {
          p++;
        } else if (c === 95 && p + 1 < len && SyntaxHighlighter.isAsciiDigit(text.charCodeAt(p + 1))) {
          p += 2;
        } else {
          break;
        }
      }
    }

    // 指数表記: e/E + 任意 [+-] + 1 桁以上の数字
    if (p < len && (text.charCodeAt(p) === 101 || text.charCodeAt(p) === 69)) {
      let expPos = p + 1;
      if (expPos < len && (text.charCodeAt(expPos) === 43 || text.charCodeAt(expPos) === 45)) {
        expPos++;
      }
      if (expPos < len && SyntaxHighlighter.isAsciiDigit(text.charCodeAt(expPos))) {
        hasFractionOrExp = true;
        p = expPos + 1;
        while (p < len) {
          const c = text.charCodeAt(p);
          if (SyntaxHighlighter.isAsciiDigit(c)) {
            p++;
          } else if (c === 95 && p + 1 < len && SyntaxHighlighter.isAsciiDigit(text.charCodeAt(p + 1))) {
            p += 2;
          } else {
            break;
          }
        }
      }
    }

    p = hasFractionOrExp ? consumeFloatSuffix(p) : consumeIntSuffix(p);
    if (p < len && SyntaxHighlighter.isAsciiIdentChar(text.charCodeAt(p))) return -1;
    return p;
  }

  /**
   * トークン配列を一切確保せずに複数行構文状態（ブロックコメント・複数行文字列）のみを高速遷移させる
   */
  public static scanLineStateOnly(
    text: string,
    rule?: SyntaxRule,
    stateIn?: SyntaxLineState
  ): SyntaxLineState {
    const len = text.length;
    let i = 0;
    let blockCommentEnd = stateIn?.blockCommentEnd;
    let multilineStringDelimiter = stateIn?.multilineStringDelimiter;

    // 1. 継続中のブロックコメント
    if (blockCommentEnd) {
      const endIdx = text.indexOf(blockCommentEnd, 0);
      if (endIdx === -1) {
        return { blockCommentEnd };
      }
      i = endIdx + blockCommentEnd.length;
      blockCommentEnd = undefined;
    }

    // 2. 継続中の複数行文字列
    if (multilineStringDelimiter) {
      const delim = multilineStringDelimiter;
      const escMode = rule?.stringEscapeMode ?? 'backslash';
      const foundEnd = SyntaxHighlighter.findClosingDelimiter(text, i, delim, escMode);

      if (foundEnd === -1) {
        return { multilineStringDelimiter };
      }
      i = foundEnd + delim.length;
      multilineStringDelimiter = undefined;
    }

    if (!rule) return {};

    const blockComments =
      rule.blockComments ||
      (rule.blockCommentStart && rule.blockCommentEnd
        ? [{ start: rule.blockCommentStart, end: rule.blockCommentEnd }]
        : []);
    const multilineDelims = rule.multilineStrings || [];
    const stringDelims = rule.stringDelimiters !== undefined ? rule.stringDelimiters : [];
    const stringLineOnly = rule.stringLineOnly ?? true;

    // 新たに複数行状態を開始し得る構成要素が無ければ行内走査を省略
    if (blockComments.length === 0 && multilineDelims.length === 0 && (stringLineOnly || stringDelims.length === 0)) {
      return {};
    }

    const lineComments = rule.lineComments || (rule.lineComment ? [rule.lineComment] : []);
    const lineCommentColumns = rule.lineCommentColumns;
    const stringEscapeMode = rule.stringEscapeMode ?? 'backslash';
    const stringEndLine = rule.stringEndLine ?? true;

    while (i < len) {
      // ブロックコメント開始
      let matchedBlock = false;
      for (let b = 0; b < blockComments.length; b++) {
        const bc = blockComments[b];
        if (text.startsWith(bc.start, i)) {
          const endIdx = text.indexOf(bc.end, i + bc.start.length);
          if (endIdx === -1) {
            return { blockCommentEnd: bc.end };
          }
          i = endIdx + bc.end.length;
          matchedBlock = true;
          break;
        }
      }
      if (matchedBlock) continue;

      // 行コメント（行末までコメントのため以降の構文状態変化なし）
      if (lineComments.length > 0 && SyntaxHighlighter.matchLineCommentAt(text, i, lineComments, lineCommentColumns)) {
        return {};
      }

      // 複数行文字列 (エスケープ対応)
      let matchedMultiline = false;
      for (let m = 0; m < multilineDelims.length; m++) {
        const ml = multilineDelims[m];
        if (text.startsWith(ml, i)) {
          const endIdx = SyntaxHighlighter.findClosingDelimiter(
            text,
            i + ml.length,
            ml,
            stringEscapeMode
          );
          if (endIdx === -1) {
            return { multilineStringDelimiter: ml };
          }
          i = endIdx + ml.length;
          matchedMultiline = true;
          break;
        }
      }
      if (matchedMultiline) continue;

      // 文字列リテラル（内部の /* 等をコメントと誤認しないようスキップ＆stringLineOnly=false 時は次行継続）
      if (stringDelims.length > 0 && stringDelims.includes(text[i])) {
        const quote = text[i];
        let scan = i + 1;
        let closed = false;
        while (scan < len) {
          if (stringEscapeMode === 'backslash' && text[scan] === '\\' && scan + 1 < len) {
            scan += 2;
            continue;
          }
          if (text[scan] === quote) {
            if (stringEscapeMode === 'double' && scan + 1 < len && text[scan + 1] === quote) {
              scan += 2;
              continue;
            }
            scan++;
            closed = true;
            break;
          }
          scan++;
        }
        if (closed) {
          i = scan;
          continue;
        }
        if (!stringLineOnly) {
          return { multilineStringDelimiter: quote };
        }
        if (stringEndLine) {
          return {};
        }
        i++;
        continue;
      }

      i++;
    }

    return {};
  }

  public static scanLineEndState(text: string, rule?: SyntaxRule, stateIn?: SyntaxLineState): SyntaxLineState {
    return SyntaxHighlighter.scanLineStateOnly(text, rule, stateIn);
  }
}

/**
 * テキストバッファ全体の複数行構文状態を高速に管理・キャッシュするトラッカー
 */
export class DocumentSyntaxStateTracker {
  private lineEndStates: SyntaxLineState[] = [];
  private currentRuleSig: string = '';
  private dirtyFrom: number = Number.POSITIVE_INFINITY;
  private dirtyEnd: number = -1;
  private cachedLineCount: number = -1;

  private static computeRuleSignature(rule: SyntaxRule): string {
    const lineComments = rule.lineComments || (rule.lineComment ? [rule.lineComment] : []);
    const blockComments =
      rule.blockComments ||
      (rule.blockCommentStart && rule.blockCommentEnd
        ? [{ start: rule.blockCommentStart, end: rule.blockCommentEnd }]
        : []);
    return [
      rule.name,
      blockComments.map((b) => `${b.start}\u0001${b.end}`).join('\u0002'),
      (rule.multilineStrings || []).join('\u0002'),
      (rule.stringDelimiters || []).join('\u0002'),
      rule.stringEscapeMode ?? 'backslash',
      rule.stringLineOnly === false ? '0' : '1',
      rule.stringEndLine === false ? '0' : '1',
      lineComments.join('\u0002'),
      (rule.lineCommentColumns || []).join(','),
    ].join('\u0000');
  }

  public reset(): void {
    this.lineEndStates = [];
    this.currentRuleSig = '';
    this.dirtyFrom = Number.POSITIVE_INFINITY;
    this.dirtyEnd = -1;
    this.cachedLineCount = -1;
  }

  public invalidateFrom(lineIndex: number, endLine?: number): void {
    const start = Math.max(0, lineIndex);
    const end = endLine !== undefined ? Math.max(start, endLine) : start;
    if (start < this.lineEndStates.length) {
      if (start < this.dirtyFrom) {
        this.dirtyFrom = start;
      }
      if (end > this.dirtyEnd) {
        this.dirtyEnd = end;
      }
    }
  }

  public getInState(
    lineIndex: number,
    getLineText: (idx: number) => string,
    totalLineCount: number,
    rule?: SyntaxRule
  ): SyntaxLineState {
    if (lineIndex <= 0) return {};
    if (!rule) return {};

    const sig = DocumentSyntaxStateTracker.computeRuleSignature(rule);
    if (sig !== this.currentRuleSig) {
      this.reset();
      this.currentRuleSig = sig;
    }

    // 行数が増減した場合は行インデックスがズレるため、変更開始位置以降を切り詰めて再計算する
    if (this.cachedLineCount !== -1 && totalLineCount !== this.cachedLineCount) {
      if (this.dirtyFrom < this.lineEndStates.length) {
        this.lineEndStates.length = this.dirtyFrom;
      } else if (totalLineCount < this.lineEndStates.length) {
        this.lineEndStates.length = totalLineCount;
      }
      this.dirtyFrom = Number.POSITIVE_INFINITY;
      this.dirtyEnd = -1;
    }
    this.cachedLineCount = totalLineCount;

    const target = Math.min(lineIndex - 1, totalLineCount - 1);
    if (target < 0) return {};

    // 1. 変更済み領域を再検証し、出力状態が既存キャッシュと一致した時点で後続キャッシュを再利用
    if (this.dirtyFrom <= target && this.dirtyFrom < this.lineEndStates.length) {
      let scanIdx = this.dirtyFrom;
      let currentState: SyntaxLineState = scanIdx > 0 ? (this.lineEndStates[scanIdx - 1] || {}) : {};
      const cachedLen = this.lineEndStates.length;

      while (scanIdx <= target && scanIdx < cachedLen) {
        const prevState = this.lineEndStates[scanIdx];
        const newState = SyntaxHighlighter.scanLineStateOnly(getLineText(scanIdx), rule, currentState);
        this.lineEndStates[scanIdx] = newState;
        currentState = newState;

        const converged =
          scanIdx >= this.dirtyEnd &&
          prevState !== undefined &&
          prevState.blockCommentEnd === newState.blockCommentEnd &&
          prevState.multilineStringDelimiter === newState.multilineStringDelimiter;
        scanIdx++;
        if (converged) {
          this.dirtyFrom = Number.POSITIVE_INFINITY;
          this.dirtyEnd = -1;
          break;
        }
      }

      if (this.dirtyFrom !== Number.POSITIVE_INFINITY) {
        if (scanIdx >= cachedLen) {
          this.dirtyFrom = Number.POSITIVE_INFINITY;
          this.dirtyEnd = -1;
        } else {
          this.dirtyFrom = scanIdx;
        }
      }
    }

    // 2. 未キャッシュ領域を軽量状態スキャナで拡張
    if (this.lineEndStates.length <= target) {
      let scanIdx = this.lineEndStates.length;
      let currentState: SyntaxLineState = scanIdx > 0 ? (this.lineEndStates[scanIdx - 1] || {}) : {};
      while (scanIdx <= target) {
        currentState = SyntaxHighlighter.scanLineStateOnly(getLineText(scanIdx), rule, currentState);
        this.lineEndStates[scanIdx] = currentState;
        scanIdx++;
      }
    }

    return this.lineEndStates[target] || {};
  }
}
