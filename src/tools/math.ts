// A bounded expression grammar. Decimal commas and semicolons follow Brazilian notation.
export type Angle = 'deg' | 'rad'
export function evaluate(input: string, angle: Angle = 'deg'): number {
  const fail = (message = 'Confira os números, operadores e parênteses.'): never => {
    throw new Error(message)
  }
  const source = input.trim().toLowerCase().replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
  if (!source || source.length > 500) fail('Digite uma expressão com até 500 caracteres.')
  const tokens: string[] = []
  const re = /\s+|(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?|[a-z]+|[π√+*/^()%!;-]/gy
  for (let i = 0; i < source.length; ) {
    re.lastIndex = i
    const match = re.exec(source)
    if (!match) return fail('A expressão contém um símbolo desconhecido.')
    if (match[0].trim()) tokens.push(match[0])
    i = re.lastIndex
  }
  let pos = 0
  function checked(value: number) {
    if (!Number.isFinite(value)) fail('O resultado está fora dos números reais representáveis.')
    return Object.is(value, -0) ? 0 : value
  }
  function call(name: string, args: number[]): number {
    const x = args[0]
    if (name === 'raiz' && args.length === 2) {
      if (!Number.isInteger(x) || !x) return fail('Use um índice inteiro diferente de zero.')
      const radicand = args[1]
      return checked(
        radicand < 0 && Math.abs(x % 2) === 1 ? -((-radicand) ** (1 / x)) : radicand ** (1 / x),
      )
    }
    if (args.length !== 1) return fail('Confira a quantidade de argumentos.')
    const a = angle === 'deg' ? (x * Math.PI) / 180 : x
    switch (name) {
      case 'sen':
      case 'sin':
        return Math.sin(a)
      case 'cos':
        return Math.cos(a)
      case 'tan':
      case 'tg':
        if (Math.abs(Math.cos(a)) < 1e-14) return fail('A tangente é indefinida nesse ângulo.')
        return Math.tan(a)
      case '√':
      case 'raiz':
      case 'sqrt':
        return checked(Math.sqrt(x))
      case 'ln':
        return checked(Math.log(x))
      case 'log':
        return checked(Math.log10(x))
      case 'abs':
        return Math.abs(x)
      default:
        return fail('Função desconhecida. Consulte as funções disponíveis.')
    }
  }
  function primary(): number {
    const token = tokens[pos++]
    if (!token) return fail()
    if (/^[\d.,]/.test(token)) return checked(Number(token.replace(',', '.')))
    if (token === 'pi' || token === 'π') return Math.PI
    if (token === 'e') return Math.E
    if (token === '(') {
      const n = expr(0)
      if (tokens[pos++] !== ')') return fail('Feche os parênteses da expressão.')
      return n
    }
    if (token === '+' || token === '-') return (token === '-' ? -1 : 1) * expr(25)
    if (token === '√' && tokens[pos] !== '(') return checked(Math.sqrt(expr(25)))
    if (!/^(?:[a-z]+|√)$/.test(token) || tokens[pos++] !== '(') return fail()
    const args = [expr(0)]
    while (tokens[pos] === ';') {
      pos++
      args.push(expr(0))
    }
    if (tokens[pos++] !== ')') return fail('Feche os parênteses da função.')
    return call(token, args)
  }
  function expr(min: number): number {
    let left = primary()
    while (pos < tokens.length) {
      const op = tokens[pos]
      if (op === '%') {
        if (40 < min) break
        pos++
        left /= 100
        continue
      }
      const implicit = /^(?:\(|π|√|[a-z]+)$/.test(op)
      const level =
        op === '+' || op === '-' ? 10 : op === '*' || op === '/' || implicit ? 20 : op === '^' ? 30 : -1
      if (level < min) break
      if (!implicit) pos++
      const right = expr(level + (op === '^' ? 0 : 1))
      if (op === '/' && right === 0) return fail('Divisão por zero.')
      left = checked(
        implicit || op === '*'
          ? left * right
          : op === '+'
            ? left + right
            : op === '-'
              ? left - right
              : op === '/'
                ? left / right
                : left ** right,
      )
    }
    return left
  }
  const result = checked(expr(0))
  if (pos !== tokens.length) fail()
  return result
}
export function formatNumber(value: number): string {
  return Number(value.toPrecision(13)).toString().replace('.', ',').replace('e+', 'e')
}
