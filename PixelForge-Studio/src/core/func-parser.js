/**
 * Interpretador declarativo inicial da sintaxe .func do PixelForge.
 * Lê apenas declarações de dados; nunca executa JavaScript arbitrário.
 * Gramática: function nome() { propriedade = valor; bloco { ... } }
 */
const TOKEN_PATTERN = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_$][\w$]*|-?(?:\d+\.\d+|\d+|\.\d+)|[{}=(),;]/y;

export function parseFunc(source) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('O arquivo .func está vazio.');
  const cleaned = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n\r]*/g, '');
  const tokens = [];
  let cursor = 0;
  while (cursor < cleaned.length) {
    if (/\s/.test(cleaned[cursor])) { cursor += 1; continue; }
    TOKEN_PATTERN.lastIndex = cursor;
    const match = TOKEN_PATTERN.exec(cleaned);
    if (!match) throw new Error(`Caractere não suportado na sintaxe .func: "${cleaned[cursor]}".`);
    tokens.push(match[0]);
    cursor = TOKEN_PATTERN.lastIndex;
  }
  if (!tokens.length) throw new Error('Nenhuma declaração foi encontrada no arquivo .func.');

  let index = 0;
  const peek = () => tokens[index];
  const take = () => tokens[index++];
  const expect = expected => {
    const actual = take();
    if (actual !== expected) throw new Error(`Sintaxe .func inválida: esperado "${expected}", recebido "${actual ?? 'fim do arquivo'}".`);
  };
  const parseValue = () => {
    const token = take();
    if (token === undefined) throw new Error('Valor ausente em uma propriedade .func.');
    if (token.startsWith('"')) return JSON.parse(token);
    if (token.startsWith("'")) return token.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    if (token === 'true') return true;
    if (token === 'false') return false;
    if (token === 'null') return null;
    if (/^-?(?:\d+\.\d+|\d+|\.\d+)$/.test(token)) return Number(token);
    throw new Error(`Valor não suportado em .func: ${token}`);
  };
  const parseBlock = () => {
    const result = {};
    expect('{');
    while (peek() !== '}') {
      const key = take();
      if (!key || ['{', '}', '=', '(', ')', ',', ';'].includes(key)) throw new Error('Nome de propriedade inválido em .func.');
      if (peek() === '{') result[key] = parseBlock();
      else {
        expect('=');
        result[key] = parseValue();
      }
      while (peek() === ',' || peek() === ';') take();
      if (index >= tokens.length) throw new Error(`Bloco "${key}" não foi fechado.`);
    }
    expect('}');
    return result;
  };

  expect('function');
  const name = take();
  if (!name || !/^[A-Za-z_$][\w$]*$/.test(name)) throw new Error('Nome de função inválido em .func.');
  expect('('); expect(')');
  const config = parseBlock();
  if (peek() === ';') take();
  if (index !== tokens.length) throw new Error(`Conteúdo inesperado após a função "${name}".`);
  return { name, config };
}
