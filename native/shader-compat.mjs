// Usage: installShaderCompat(window) before loading Blender's generated runtime.
// WebKit's Metal writer promotes bool bitwise expressions to int. Explicit
// scalar bool operands keep select() overload resolution faithful to WGSL.
export function normalizeBooleanSelect(code) {
  if (!/\bselect\s*\(/.test(code)) return code;
  const masked = code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, text => text.replace(/[^\n]/g, ' '));
  const declarations = new Map(), memo = new Map(), structures = new Map();
  const aliases = new Map([...masked.matchAll(/\balias\s+(\w+)\s*=\s*([^;]+);/g)].map(match => [match[1], match[2]]));
  for (const match of masked.matchAll(/\b(?:var(?:\s*<[^;{}]+>)?|let|const)\s+(\w+)\s*(?::\s*([^=;]+))?(?:=\s*([^;]+))?;/g)) {
    declarations.set(match[1], declarations.has(match[1]) ? null : { type: match[2]?.trim(), value: match[3]?.trim() });
  }
  const typeName = (name, depth = 0) => {
    name = (name || '').replace(/\s/g, '');
    if (depth > 20) return 'unknown';
    if (aliases.has(name)) return typeName(aliases.get(name), depth + 1);
    if (name === 'bool') return 'bool';
    if (/^(f32|f16|i32|u32)$/.test(name)) return 'scalar';
    if (/^vec[234]<bool>$/.test(name)) return 'bool-vector';
    if (/^vec[234](?:[fiuh]|<(?:f32|f16|i32|u32)>)$/.test(name)) return 'vector';
    if (/^array<.*>$/.test(name)) return `array:${typeName(args(name.slice(6, -1))[0], depth + 1)}`;
    if (structures.has(name)) return `struct:${name}`;
    return 'unknown';
  };
  function close(text, start) {
    let depth = 0;
    for (let i = start; i < text.length; i++) {
      if (text[i] === '(') depth++;
      if (text[i] === ')' && --depth === 0) return i;
    }
    return -1;
  }
  function operators(text) {
    const found = []; let depth = 0, angle = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if ('([{'.includes(c)) { depth++; continue; }
      if (')]}'.includes(c)) { depth--; continue; }
      if (c === '<' && /\b(?:bitcast|vec[234]|mat[234]x[234]|array|atomic|ptr)\s*$/.test(text.slice(0, i))) { angle++; continue; }
      if (angle) { if (c === '>') angle--; continue; }
      if (depth) continue;
      const op = /^(==|!=|<=|>=|&&|\|\||<<|>>|[,|^&<>+*/%-])/.exec(text.slice(i))?.[0];
      if (op) {
        const previous = text.slice(0, i).trimEnd().at(-1);
        if ((op === '-' || op === '+') && (!previous || /[,|^&<>=+*/%!?(-]/.test(previous))) continue;
        found.push({ pos: i, op }); i += op.length - 1;
      }
    }
    return found;
  }
  function args(text) {
    const commas = operators(text).filter(x => x.op === ',');
    let start = 0;
    return [...commas, { pos: text.length, op: '' }].map(x => { const result = text.slice(start, x.pos); start = x.pos + 1; return result; });
  }
  for (const match of masked.matchAll(/\bstruct\s+(\w+)\s*\{([^}]*)\}/g)) {
    const fields = new Map();
    for (const field of args(match[2])) {
      const member = /^\s*(\w+)\s*:\s*([\s\S]+)$/.exec(field);
      if (member) fields.set(member[1], member[2].trim());
    }
    structures.set(match[1], fields);
  }
  const precedence = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
  function infer(expression, depth = 0) {
    if (depth > 100) return 'unknown';
    let text = expression.trim();
    while (text[0] === '(' && close(text, 0) === text.length - 1) text = text.slice(1, -1).trim();
    if (/^(true|false)$/.test(text)) return 'bool';
    if (/^(?:0x[\da-f]+|\d+(?:\.\d*)?(?:e[-+]?\d+)?)[fiuh]?$/i.test(text)) return 'scalar';
    if (/^[A-Za-z_]\w*$/.test(text)) {
      if (memo.has(text)) return memo.get(text);
      const decl = declarations.get(text);
      if (!decl) return 'unknown';
      memo.set(text, 'unknown');
      const result = decl.type ? typeName(decl.type) : decl.value ? infer(decl.value, depth + 1) : 'unknown';
      memo.set(text, result); return result;
    }
    const ops = operators(text).filter(x => x.op !== ',' && x.pos > 0);
    if (ops.length) {
      const op = ops.reduce((a, b) => precedence[b.op] <= precedence[a.op] ? b : a);
      const left = infer(text.slice(0, op.pos), depth + 1), right = infer(text.slice(op.pos + op.op.length), depth + 1);
      if (['==', '!=', '<', '>', '<=', '>='].includes(op.op)) {
        if ([left, right].every(t => t === 'scalar' || t === 'bool')) return 'bool';
        return [left, right].some(t => t.endsWith('vector')) ? 'bool-vector' : 'unknown';
      }
      if (left === 'bool' && right === 'bool') return 'bool';
      if (left === 'scalar' && right === 'scalar') return 'scalar';
      if ([left, right].some(t => t.endsWith('vector'))) return left.endsWith('vector') ? left : right;
      return 'unknown';
    }
    if (/^[!~-]/.test(text)) return infer(text.slice(1), depth + 1);
    const swizzle = /^(.*)\.(\w+)$/.exec(text);
    if (swizzle) {
      const base = infer(swizzle[1], depth + 1);
      if (base.startsWith('struct:')) return typeName(structures.get(base.slice(7))?.get(swizzle[2]));
      if (!/^[xyzwrgba]{1,4}$/.test(swizzle[2])) return 'unknown';
      if (swizzle[2].length === 1) return base === 'bool-vector' ? 'bool' : base === 'vector' ? 'scalar' : 'unknown';
      return base;
    }
    if (text.endsWith(']')) {
      let nesting = 0;
      for (let i = text.length - 1; i >= 0; i--) {
        if (text[i] === ']') nesting++;
        if (text[i] === '[' && --nesting === 0) {
          const base = infer(text.slice(0, i), depth + 1);
          return base.startsWith('array:') ? base.slice(6) : base === 'bool-vector' ? 'bool' : base === 'vector' ? 'scalar' : 'unknown';
        }
      }
    }
    const call = /^(\w+)(<[^()]+>)?\s*\(([\s\S]*)\)$/.exec(text);
    if (!call) return 'unknown';
    const name = call[1], parameters = args(call[3]), declared = typeName(name + (call[2] || ''));
    if (declared !== 'unknown') return declared;
    if (name === 'bitcast') return typeName(call[2]?.slice(1, -1));
    if (['all', 'any'].includes(name)) return 'bool';
    if (['dot', 'length', 'distance', 'determinant'].includes(name)) return 'scalar';
    if (['select', 'abs', 'sign', 'min', 'max', 'clamp', 'sqrt', 'inverseSqrt', 'floor', 'ceil', 'round', 'fract', 'exp2'].includes(name)) return infer(parameters[0] || '', depth + 1);
    return 'unknown';
  }
  function rewrite(text, clean) {
    const re = /\bselect\s*\(/g; let result = '', cursor = 0, match;
    while ((match = re.exec(clean))) {
      const opening = clean.indexOf('(', match.index), end = close(clean, opening);
      if (end < 0) break;
      const rawArgs = args(text.slice(opening + 1, end)), cleanArgs = args(clean.slice(opening + 1, end));
      if (rawArgs.length !== 3) { re.lastIndex = end + 1; continue; }
      const scalarBool = infer(cleanArgs[0]) === 'bool' && infer(cleanArgs[1]) === 'bool';
      const rewritten = rawArgs.map((arg, i) => {
        const value = rewrite(arg, cleanArgs[i]);
        return scalarBool && i < 2 && !/^\s*bool\s*\(/.test(cleanArgs[i]) ? `bool(${value})` : value;
      });
      result += text.slice(cursor, opening + 1) + rewritten.join(',') + ')';
      cursor = end + 1; re.lastIndex = cursor;
    }
    return result + text.slice(cursor);
  }
  return rewrite(code, masked);
}

const installed = new WeakSet();
export function installShaderCompat(win) {
  const proto = win.GPUDevice?.prototype;
  if (!proto || installed.has(proto)) return;
  installed.add(proto);
  const create = proto.createShaderModule;
  proto.createShaderModule = function(descriptor) {
    if (typeof descriptor?.code !== 'string') return create.call(this, descriptor);
    const code = normalizeBooleanSelect(descriptor.code);
    return create.call(this, code === descriptor.code ? descriptor : { ...descriptor, code });
  };
}
