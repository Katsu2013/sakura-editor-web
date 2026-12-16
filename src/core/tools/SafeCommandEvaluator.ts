/**
 * 外部コマンド実行ダイアログ用の安全コマンド／数式評価器
 * - eval / new Function を一切使用しない
 * - 四則演算・べき乗・括弧・主要 Math 関数とユーティリティコマンドのみをサポートする
 */

const MAX_COMMAND_LENGTH = 4000;
const MAX_RECURSION_DEPTH = 64;

const SAFE_CONSTANTS: Record<string, number> = {
  PI: Math.PI,
  E: Math.E,
  LN2: Math.LN2,
  LN10: Math.LN10,
  SQRT2: Math.SQRT2,
};

const SAFE_FUNCTIONS: Record<string, (...args: number[]) => number | string> = {
  abs: (x) => Math.abs(x),
  ceil: (x) => Math.ceil(x),
  floor: (x) => Math.floor(x),
  round: (x) => Math.round(x),
  trunc: (x) => Math.trunc(x),
  sqrt: (x) => Math.sqrt(x),
  pow: (x, y) => Math.pow(x, y),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  log: (x) => Math.log(x),
  log10: (x) => Math.log10(x),
  hex: (x) => '0x' + Math.trunc(x).toString(16),
  bin: (x) => '0b' + Math.trunc(x).toString(2),
};

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

function tokenizeMath(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // 16進数・2進数・10進数リテラル
    if (/[0-9.]/.test(ch)) {
      const rest = expr.slice(i);
      const hexMatch = rest.match(/^0[xX][0-9a-fA-F]+/);
      if (hexMatch) {
        tokens.push({ type: 'number', value: parseInt(hexMatch[0], 16) });
        i += hexMatch[0].length;
        continue;
      }
      const binMatch = rest.match(/^0[bB][01]+/);
      if (binMatch) {
        tokens.push({ type: 'number', value: parseInt(binMatch[0].slice(2), 2) });
        i += binMatch[0].length;
        continue;
      }
      const numMatch = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
      if (numMatch) {
        const num = Number(numMatch[0]);
        if (!Number.isFinite(num)) {
          throw new Error(`数値リテラルが範囲外です: ${numMatch[0]}`);
        }
        tokens.push({ type: 'number', value: num });
        i += numMatch[0].length;
        continue;
      }
      throw new Error(`不正な数値トークンです: ${ch}`);
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let end = i + 1;
      while (end < expr.length && /[a-zA-Z0-9_.]/.test(expr[end])) end++;
      const ident = expr.slice(i, end);
      tokens.push({ type: 'ident', value: ident });
      i = end;
      continue;
    }

    if (ch === '*' && expr[i + 1] === '*') {
      tokens.push({ type: 'op', value: '**' });
      i += 2;
      continue;
    }
    if ('+-*/%'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    throw new Error(`許可されていない文字が含まれています: "${ch}"`);
  }

  return tokens;
}

function evaluateMathExpression(expr: string): string {
  const tokens = tokenizeMath(expr);
  if (tokens.length === 0) {
    throw new Error('式が空です。');
  }

  let pos = 0;
  let depth = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  const parseAddSub = (): number | string => {
    let left = parseMulDiv();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseMulDiv();
      if (typeof left !== 'number' || typeof right !== 'number') {
        throw new Error('文字列結果に対して算術演算はできません。');
      }
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number | string => {
    let left = parsePower();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[*/%]$/)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parsePower();
      if (typeof left !== 'number' || typeof right !== 'number') {
        throw new Error('文字列結果に対して算術演算はできません。');
      }
      if (op === '*') left = left * right;
      else if (op === '/') left = left / right;
      else left = left % right;
    }
    return left;
  };

  const parsePower = (): number | string => {
    const base = parseUnary();
    if (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value === '**') {
      consume();
      const exp = parsePower();
      if (typeof base !== 'number' || typeof exp !== 'number') {
        throw new Error('文字列結果に対してべき乗演算はできません。');
      }
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number | string => {
    if (peek()?.type === 'op') {
      const opVal = (peek() as { type: 'op'; value: string }).value;
      if (opVal === '+' || opVal === '-') {
        consume();
        const val = parseUnary();
        if (typeof val !== 'number') {
          throw new Error('単項符号は数値にのみ適用できます。');
        }
        return opVal === '-' ? -val : val;
      }
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | string => {
    depth++;
    if (depth > MAX_RECURSION_DEPTH) {
      throw new Error('式のネストが深すぎます。');
    }
    try {
      const tok = peek();
      if (!tok) throw new Error('式が途中で終了しています。');

      if (tok.type === 'number') {
        consume();
        return tok.value;
      }

      if (tok.type === 'lparen') {
        consume();
        const val = parseAddSub();
        if (peek()?.type !== 'rparen') {
          throw new Error('閉じ括弧 ")" が不足しています。');
        }
        consume();
        return val;
      }

      if (tok.type === 'ident') {
        consume();
        // Math.xxx 記法も受け入れる
        const normalizedName = tok.value.startsWith('Math.') ? tok.value.slice(5) : tok.value;

        if (peek()?.type === 'lparen') {
          const fn = SAFE_FUNCTIONS[normalizedName];
          if (!fn) {
            throw new Error(`未対応の関数です: ${tok.value}`);
          }
          consume(); // '('
          const args: number[] = [];
          if (peek()?.type !== 'rparen') {
            while (true) {
              const argVal = parseAddSub();
              if (typeof argVal !== 'number') {
                throw new Error(`関数 ${tok.value} の引数は数値である必要があります。`);
              }
              args.push(argVal);
              if (peek()?.type === 'comma') {
                consume();
              } else {
                break;
              }
            }
          }
          if (peek()?.type !== 'rparen') {
            throw new Error(`関数 ${tok.value} の閉じ括弧 ")" が不足しています。`);
          }
          consume(); // ')'
          if (args.length === 0) {
            throw new Error(`関数 ${tok.value} には引数が必要です。`);
          }
          return fn(...args);
        }

        if (normalizedName in SAFE_CONSTANTS) {
          return SAFE_CONSTANTS[normalizedName];
        }

        throw new Error(`未対応の識別子またはコマンドです: ${tok.value}`);
      }

      throw new Error('構文エラー: 予期しないトークンです。');
    } finally {
      depth--;
    }
  };

  const result = parseAddSub();
  if (pos !== tokens.length) {
    throw new Error('式の末尾に解釈できないトークンが残っています。');
  }
  if (typeof result === 'number' && !Number.isFinite(result)) {
    throw new Error(`計算結果が有限数ではありません (${result})。`);
  }
  return String(result);
}

/**
 * 外部コマンド実行ダイアログ用の安全コマンドを実行する（eval / Function 不使用）
 */
export function evaluateSafeCommand(rawCommand: string, now: Date = new Date()): string {
  const command = rawCommand.trim();
  if (!command) return '';
  if (command.length > MAX_COMMAND_LENGTH) {
    throw new Error(`コマンド長が上限（${MAX_COMMAND_LENGTH}文字）を超えています。`);
  }

  if (command.startsWith('echo ')) {
    return command.slice(5);
  }
  if (command === 'echo') {
    return '';
  }
  if (command === 'date' || command === 'time') {
    return now.toLocaleString('ja-JP');
  }
  if (command === 'iso') {
    return now.toISOString();
  }
  if (command === 'timestamp') {
    return String(now.getTime());
  }
  if (command === 'uuid') {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    throw new Error('この環境では UUID 生成 API が利用できません。');
  }
  if (command.startsWith('json ')) {
    const parsed = JSON.parse(command.slice(5));
    return JSON.stringify(parsed, null, 2);
  }
  if (command.startsWith('urlencode ')) {
    return encodeURIComponent(command.slice(10));
  }
  if (command.startsWith('urldecode ')) {
    return decodeURIComponent(command.slice(10));
  }
  if (command.startsWith('base64 ')) {
    const bytes = new TextEncoder().encode(command.slice(7));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  if (command.startsWith('unbase64 ')) {
    const bin = atob(command.slice(9).trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // 安全な数式パーサーで評価（JS任意コード実行は不可）
  return evaluateMathExpression(command);
}
