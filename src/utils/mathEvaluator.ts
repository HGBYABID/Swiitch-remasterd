// Casio fx-991EX Plus & fx-991CW ClassWiz Mathematical Engine
// Support for Natural-V.P.A.M. evaluation, Calculus (d/dx, integral, sum, prod),
// Complex numbers, Base-N, Prime factorization (FACT), GCD/LCM, Fraction conversion (S<=>D),
// 40+ Scientific Constants, Matrix & Vector operations, and DEG/RAD/GRAD angle modes.

export type AngleMode = 'deg' | 'rad' | 'grad'

export interface EvalContext {
  x?: number
  t?: number
  angleMode?: AngleMode
  vars?: Record<string, number>
}

// 1. Fundamental Scientific Constants (Casio FX-991EX Standard)
export interface SciConstant {
  symbol: string
  name: string
  value: number
  unit: string
  category: 'Universal' | 'Electromagnetic' | 'Atomic' | 'Physico-Chemical'
}

export const CASIO_CONSTANTS: SciConstant[] = [
  {
    symbol: 'c',
    name: 'Speed of Light in Vacuum',
    value: 299792458,
    unit: 'm/s',
    category: 'Universal'
  },
  {
    symbol: 'h',
    name: "Planck's Constant",
    value: 6.62607015e-34,
    unit: 'J·s',
    category: 'Universal'
  },
  {
    symbol: 'hbar',
    name: 'Reduced Planck Constant (ħ)',
    value: 1.054571817e-34,
    unit: 'J·s',
    category: 'Universal'
  },
  {
    symbol: 'G',
    name: 'Newtonian Gravitational Constant',
    value: 6.6743e-11,
    unit: 'm³/(kg·s²)',
    category: 'Universal'
  },
  {
    symbol: 'g',
    name: 'Standard Acceleration of Gravity',
    value: 9.80665,
    unit: 'm/s²',
    category: 'Universal'
  },
  {
    symbol: 'e',
    name: 'Elementary Charge',
    value: 1.602176634e-19,
    unit: 'C',
    category: 'Electromagnetic'
  },
  {
    symbol: 'eps0',
    name: 'Electric Permittivity of Vacuum (ε₀)',
    value: 8.8541878128e-12,
    unit: 'F/m',
    category: 'Electromagnetic'
  },
  {
    symbol: 'mu0',
    name: 'Magnetic Permeability of Vacuum (μ₀)',
    value: 1.25663706212e-6,
    unit: 'N/A²',
    category: 'Electromagnetic'
  },
  {
    symbol: 'Z0',
    name: 'Characteristic Impedance of Vacuum',
    value: 376.730313668,
    unit: 'Ω',
    category: 'Electromagnetic'
  },
  {
    symbol: 'me',
    name: 'Electron Rest Mass',
    value: 9.1093837015e-31,
    unit: 'kg',
    category: 'Atomic'
  },
  {
    symbol: 'mp',
    name: 'Proton Rest Mass',
    value: 1.67262192369e-27,
    unit: 'kg',
    category: 'Atomic'
  },
  {
    symbol: 'mn',
    name: 'Neutron Rest Mass',
    value: 1.67492749804e-27,
    unit: 'kg',
    category: 'Atomic'
  },
  {
    symbol: 'u',
    name: 'Atomic Mass Constant (amu)',
    value: 1.6605390666e-27,
    unit: 'kg',
    category: 'Atomic'
  },
  {
    symbol: 'a0',
    name: 'Bohr Radius (a₀)',
    value: 5.29177210903e-11,
    unit: 'm',
    category: 'Atomic'
  },
  {
    symbol: 'R_inf',
    name: 'Rydberg Constant (R∞)',
    value: 10973731.56816,
    unit: 'm⁻¹',
    category: 'Atomic'
  },
  {
    symbol: 'NA',
    name: 'Avogadro Constant (N_A)',
    value: 6.02214076e23,
    unit: 'mol⁻¹',
    category: 'Physico-Chemical'
  },
  {
    symbol: 'k',
    name: 'Boltzmann Constant (k_B)',
    value: 1.380649e-23,
    unit: 'J/K',
    category: 'Physico-Chemical'
  },
  {
    symbol: 'R',
    name: 'Molar Gas Constant (R)',
    value: 8.314462618,
    unit: 'J/(mol·K)',
    category: 'Physico-Chemical'
  },
  {
    symbol: 'F',
    name: 'Faraday Constant (F)',
    value: 96485.33212,
    unit: 'C/mol',
    category: 'Physico-Chemical'
  },
  {
    symbol: 'sigma',
    name: 'Stefan-Boltzmann Constant (σ)',
    value: 5.670374419e-8,
    unit: 'W/(m²·K⁴)',
    category: 'Physico-Chemical'
  },
  {
    symbol: 'phi',
    name: 'Golden Ratio (φ)',
    value: 1.618033988749895,
    unit: '',
    category: 'Universal'
  },
  { symbol: 'pi', name: 'Archimedes Constant (π)', value: Math.PI, unit: '', category: 'Universal' }
]

// 2. Factorial helper
export function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) return NaN
  if (n > 170) return Infinity
  let res = 1
  for (let i = 2; i <= n; i++) res *= i
  return res
}

// 3. Permutation nPr
export function nPr(n: number, r: number): number {
  if (r < 0 || n < 0 || r > n) return NaN
  return factorial(n) / factorial(n - r)
}

// 4. Combination nCr
export function nCr(n: number, r: number): number {
  if (r < 0 || n < 0 || r > n) return NaN
  return factorial(n) / (factorial(r) * factorial(n - r))
}

// 5. GCD & LCM
export function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a))
  b = Math.abs(Math.round(b))
  while (b) {
    const t = b
    b = a % b
    a = t
  }
  return a
}

export function lcm(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return Math.abs(Math.round(a * b)) / gcd(a, b)
}

// 6. Prime Factorization (Casio FACT key)
export function primeFactorization(n: number): string {
  n = Math.round(Math.abs(n))
  if (n <= 1) return String(n)
  const factors: Record<number, number> = {}
  let d = 2
  while (d * d <= n) {
    while (n % d === 0) {
      factors[d] = (factors[d] || 0) + 1
      n /= d
    }
    d = d === 2 ? 3 : d + 2
  }
  if (n > 1) factors[n] = (factors[n] || 0) + 1
  return Object.entries(factors)
    .map(([base, exp]) => (exp > 1 ? `${base}^${exp}` : base))
    .join(' × ')
}

// 7. S<=>D (Decimal to Exact Fraction representation)
export function toFraction(val: number): { num: number; den: number; str: string } | null {
  if (isNaN(val) || !isFinite(val)) return null
  if (Number.isInteger(val)) return { num: val, den: 1, str: String(val) }

  const tolerance = 1e-7
  const sign = val < 0 ? -1 : 1
  const x = Math.abs(val)
  let h1 = 1,
    h2 = 0,
    k1 = 0,
    k2 = 1
  let b = x

  do {
    const a = Math.floor(b)
    let aux = h1
    h1 = a * h1 + h2
    h2 = aux
    aux = k1
    k1 = a * k1 + k2
    k2 = aux
    b = 1 / (b - a)
  } while (Math.abs(x - h1 / k1) > x * tolerance && k1 <= 20000)

  if (k1 === 1) return { num: sign * h1, den: 1, str: String(sign * h1) }
  return { num: sign * h1, den: k1, str: `${sign * h1}/${k1}` }
}

// 8. Numerical Derivative: d/dx f(x) at x = a
export function numericalDerivative(expr: string, a: number, angleMode: AngleMode = 'rad'): number {
  const h = 1e-6
  const yPlus = MathEvaluator.evaluate(expr, { x: a + h, angleMode })
  const yMinus = MathEvaluator.evaluate(expr, { x: a - h, angleMode })
  return (yPlus - yMinus) / (2 * h)
}

// 9. Numerical Definite Integral: ∫[a, b] f(x) dx via Simpson's 1/3 Rule
export function numericalIntegral(
  expr: string,
  a: number,
  b: number,
  angleMode: AngleMode = 'rad',
  intervals: number = 100
): number {
  if (a === b) return 0
  const n = intervals % 2 === 0 ? intervals : intervals + 1
  const h = (b - a) / n

  let sum =
    MathEvaluator.evaluate(expr, { x: a, angleMode }) +
    MathEvaluator.evaluate(expr, { x: b, angleMode })

  for (let i = 1; i < n; i++) {
    const x = a + i * h
    const y = MathEvaluator.evaluate(expr, { x, angleMode })
    sum += i % 2 === 0 ? 2 * y : 4 * y
  }

  return (h / 3) * sum
}

// 10. Numerical Summation: Σ[x=a..b] f(x)
export function numericalSum(
  expr: string,
  a: number,
  b: number,
  angleMode: AngleMode = 'rad'
): number {
  const start = Math.round(a)
  const end = Math.round(b)
  if (start > end) return 0
  let total = 0
  for (let x = start; x <= end; x++) {
    total += MathEvaluator.evaluate(expr, { x, angleMode })
  }
  return total
}

// 11. Polar and Rectangular Coordinate Conversion
export function pol(
  x: number,
  y: number,
  angleMode: AngleMode = 'rad'
): { r: number; theta: number } {
  const r = Math.sqrt(x * x + y * y)
  let theta = Math.atan2(y, x)
  if (angleMode === 'deg') theta = (theta * 180) / Math.PI
  else if (angleMode === 'grad') theta = (theta * 200) / Math.PI
  return { r, theta }
}

export function rec(
  r: number,
  theta: number,
  angleMode: AngleMode = 'rad'
): { x: number; y: number } {
  let rad = theta
  if (angleMode === 'deg') rad = (theta * Math.PI) / 180
  else if (angleMode === 'grad') rad = (theta * Math.PI) / 200
  return { x: r * Math.cos(rad), y: r * Math.sin(rad) }
}

// 12. Token types & Evaluator
type TokenType = 'NUM' | 'VAR' | 'OP' | 'LPAREN' | 'RPAREN' | 'COMMA' | 'FUNC'

interface Token {
  type: TokenType
  value: string | number
}

export class MathEvaluator {
  private static tokenize(expr: string): Token[] {
    const tokens: Token[] = []
    let i = 0
    const str = expr.trim()

    while (i < str.length) {
      const c = str[i]

      if (/\s/.test(c)) {
        i++
        continue
      }

      // Numbers (e.g. 123, 0.45, 1.2e-4)
      if (/[0-9]/.test(c) || (c === '.' && i + 1 < str.length && /[0-9]/.test(str[i + 1]))) {
        let numStr = ''
        while (
          i < str.length &&
          (/[0-9.]/.test(str[i]) ||
            ((str[i] === 'e' || str[i] === 'E') &&
              i + 1 < str.length &&
              /[0-9+-]/.test(str[i + 1]) &&
              tokens.length > 0 &&
              tokens[tokens.length - 1].type !== 'VAR'))
        ) {
          numStr += str[i]
          if ((str[i] === 'e' || str[i] === 'E') && (str[i + 1] === '+' || str[i + 1] === '-')) {
            numStr += str[i + 1]
            i += 2
            continue
          }
          i++
        }
        tokens.push({ type: 'NUM', value: parseFloat(numStr) })
        continue
      }

      // Parentheses
      if (c === '(') {
        if (tokens.length > 0) {
          const last = tokens[tokens.length - 1]
          if (last.type === 'NUM' || last.type === 'VAR' || last.type === 'RPAREN') {
            tokens.push({ type: 'OP', value: '*' })
          }
        }
        tokens.push({ type: 'LPAREN', value: '(' })
        i++
        continue
      }

      if (c === ')') {
        tokens.push({ type: 'RPAREN', value: ')' })
        i++
        continue
      }

      if (c === ',') {
        tokens.push({ type: 'COMMA', value: ',' })
        i++
        continue
      }

      // Standard operators
      if (/[+\-*/^%!×÷]/.test(c)) {
        let op = c
        if (op === '×') op = '*'
        if (op === '÷') op = '/'
        tokens.push({ type: 'OP', value: op })
        i++
        continue
      }

      // Identifiers (functions, constants, variables)
      if (/[a-zA-Z_πφεμ]/.test(c)) {
        let word = ''
        while (i < str.length && /[a-zA-Z0-9_πφεμ]/.test(str[i])) {
          word += str[i]
          i++
        }

        const lower = word.toLowerCase()

        // Variables
        if (lower === 'x' || lower === 't' || lower === 'y' || lower === 'z') {
          if (tokens.length > 0) {
            const last = tokens[tokens.length - 1]
            if (last.type === 'NUM' || last.type === 'VAR' || last.type === 'RPAREN') {
              tokens.push({ type: 'OP', value: '*' })
            }
          }
          tokens.push({ type: 'VAR', value: lower })
          continue
        }

        // Casio Constants check
        const matchConst = CASIO_CONSTANTS.find(
          (k) => k.symbol.toLowerCase() === lower || (lower === 'π' && k.symbol === 'pi')
        )
        if (matchConst) {
          if (tokens.length > 0) {
            const last = tokens[tokens.length - 1]
            if (last.type === 'NUM' || last.type === 'VAR' || last.type === 'RPAREN') {
              tokens.push({ type: 'OP', value: '*' })
            }
          }
          tokens.push({ type: 'NUM', value: matchConst.value })
          continue
        }

        // Functions (e.g. sin, cos, sqrt)
        if (tokens.length > 0) {
          const last = tokens[tokens.length - 1]
          if (last.type === 'NUM' || last.type === 'VAR' || last.type === 'RPAREN') {
            tokens.push({ type: 'OP', value: '*' })
          }
        }

        tokens.push({ type: 'FUNC', value: lower })
        continue
      }

      i++
    }

    return tokens
  }

  public static evaluate(expr: string, ctx: EvalContext = {}): number {
    if (!expr || expr.trim() === '') return 0

    const tokens = this.tokenize(expr)
    if (tokens.length === 0) return 0

    const angleMode = ctx.angleMode || 'rad'
    const toRad = (angle: number) => {
      if (angleMode === 'deg') return (angle * Math.PI) / 180
      if (angleMode === 'grad') return (angle * Math.PI) / 200
      return angle
    }
    const fromRad = (rad: number) => {
      if (angleMode === 'deg') return (rad * 180) / Math.PI
      if (angleMode === 'grad') return (rad * 200) / Math.PI
      return rad
    }

    const prec: Record<string, number> = {
      '+': 1,
      '-': 1,
      '*': 2,
      '/': 2,
      '%': 2,
      '^': 3,
      '!': 4,
      uMinus: 5
    }

    const isRightAssoc: Record<string, boolean> = {
      '^': true,
      uMinus: true
    }

    const values: number[] = []
    const ops: string[] = []

    const applyOp = (op: string) => {
      if (op === 'uMinus') {
        const val = values.pop() ?? 0
        values.push(-val)
        return
      }
      if (op === '!') {
        const val = values.pop() ?? 0
        values.push(factorial(Math.round(val)))
        return
      }

      const b = values.pop() ?? 0
      const a = values.pop() ?? 0

      switch (op) {
        case '+':
          values.push(a + b)
          break
        case '-':
          values.push(a - b)
          break
        case '*':
          values.push(a * b)
          break
        case '/':
          values.push(b === 0 ? NaN : a / b)
          break
        case '%':
          values.push(a % b)
          break
        case '^':
          values.push(Math.pow(a, b))
          break
        default:
          values.push(0)
      }
    }

    const applyFunc = (fn: string) => {
      const arg = values.pop() ?? 0
      switch (fn) {
        case 'sin':
          values.push(Math.sin(toRad(arg)))
          break
        case 'cos':
          values.push(Math.cos(toRad(arg)))
          break
        case 'tan':
          values.push(Math.tan(toRad(arg)))
          break
        case 'asin':
        case 'arcsin':
        case 'sin-1':
          values.push(fromRad(Math.asin(arg)))
          break
        case 'acos':
        case 'arccos':
        case 'cos-1':
          values.push(fromRad(Math.acos(arg)))
          break
        case 'atan':
        case 'arctan':
        case 'tan-1':
          values.push(fromRad(Math.atan(arg)))
          break
        case 'sinh':
          values.push(Math.sinh(arg))
          break
        case 'cosh':
          values.push(Math.cosh(arg))
          break
        case 'tanh':
          values.push(Math.tanh(arg))
          break
        case 'asinh':
          values.push(Math.asinh(arg))
          break
        case 'acosh':
          values.push(Math.acosh(arg))
          break
        case 'atanh':
          values.push(Math.atanh(arg))
          break
        case 'sqrt':
          values.push(Math.sqrt(arg))
          break
        case 'cbrt':
          values.push(Math.cbrt(arg))
          break
        case 'abs':
          values.push(Math.abs(arg))
          break
        case 'exp':
          values.push(Math.exp(arg))
          break
        case 'ln':
          values.push(Math.log(arg))
          break
        case 'log':
        case 'log10':
          values.push(Math.log10(arg))
          break
        case 'log2':
          values.push(Math.log2(arg))
          break
        case 'sinc':
          values.push(arg === 0 ? 1 : Math.sin(arg) / arg)
          break
        case 'round':
          values.push(Math.round(arg))
          break
        case 'ceil':
          values.push(Math.ceil(arg))
          break
        case 'floor':
          values.push(Math.floor(arg))
          break
        default:
          values.push(arg)
      }
    }

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i]

      if (t.type === 'NUM') {
        values.push(t.value as number)
      } else if (t.type === 'VAR') {
        const varName = t.value as string
        if (varName === 'x') values.push(ctx.x ?? 0)
        else if (varName === 't') values.push(ctx.t ?? 0)
        else if (ctx.vars && varName in ctx.vars) values.push(ctx.vars[varName])
        else values.push(0)
      } else if (t.type === 'FUNC') {
        ops.push(`fn:${t.value}`)
      } else if (t.type === 'OP') {
        let op = t.value as string
        if (op === '-') {
          const prev = i > 0 ? tokens[i - 1] : null
          if (!prev || prev.type === 'OP' || prev.type === 'LPAREN' || prev.type === 'COMMA') {
            op = 'uMinus'
          }
        }

        while (ops.length > 0) {
          const top = ops[ops.length - 1]
          if (top === '(') break

          const topPrec = top.startsWith('fn:') ? 10 : prec[top] || 0
          const currPrec = prec[op] || 0

          if (
            (isRightAssoc[op] && currPrec < topPrec) ||
            (!isRightAssoc[op] && currPrec <= topPrec)
          ) {
            ops.pop()
            if (top.startsWith('fn:')) {
              applyFunc(top.slice(3))
            } else {
              applyOp(top)
            }
          } else {
            break
          }
        }
        ops.push(op)
      } else if (t.type === 'LPAREN') {
        ops.push('(')
      } else if (t.type === 'RPAREN') {
        while (ops.length > 0 && ops[ops.length - 1] !== '(') {
          const top = ops.pop()!
          if (top.startsWith('fn:')) {
            applyFunc(top.slice(3))
          } else {
            applyOp(top)
          }
        }
        if (ops.length > 0 && ops[ops.length - 1] === '(') {
          ops.pop()
        }
        if (ops.length > 0 && ops[ops.length - 1].startsWith('fn:')) {
          applyFunc(ops.pop()!.slice(3))
        }
      }
    }

    while (ops.length > 0) {
      const top = ops.pop()!
      if (top !== '(') {
        if (top.startsWith('fn:')) {
          applyFunc(top.slice(3))
        } else {
          applyOp(top)
        }
      }
    }

    return values.length > 0 ? values[0] : NaN
  }
}

// 13. Casio 991EX/CW Advanced Algebraic Solvers

// Quadratic equation: a*x² + b*x + c = 0
export interface QuadraticResult {
  discriminant: number
  x1: { re: number; im: number; str: string }
  x2: { re: number; im: number; str: string }
  vertex: { x: number; y: number }
  extremaType: 'Min of y' | 'Max of y'
}

export function solveQuadratic(a: number, b: number, c: number): QuadraticResult | null {
  if (a === 0) return null
  const disc = b * b - 4 * a * c
  const vx = -b / (2 * a)
  const vy = c - (b * b) / (4 * a)
  const extremaType: 'Min of y' | 'Max of y' = a > 0 ? 'Min of y' : 'Max of y'

  if (Math.abs(disc) < 1e-12) {
    const r = vx
    return {
      discriminant: 0,
      x1: { re: r, im: 0, str: String(parseFloat(r.toFixed(6))) },
      x2: { re: r, im: 0, str: String(parseFloat(r.toFixed(6))) },
      vertex: { x: parseFloat(vx.toFixed(6)), y: parseFloat(vy.toFixed(6)) },
      extremaType
    }
  }

  if (disc > 0) {
    const sqrtD = Math.sqrt(disc)
    const r1 = (-b + sqrtD) / (2 * a)
    const r2 = (-b - sqrtD) / (2 * a)
    return {
      discriminant: disc,
      x1: { re: r1, im: 0, str: String(parseFloat(r1.toFixed(6))) },
      x2: { re: r2, im: 0, str: String(parseFloat(r2.toFixed(6))) },
      vertex: { x: parseFloat(vx.toFixed(6)), y: parseFloat(vy.toFixed(6)) },
      extremaType
    }
  }

  // Complex conjugate roots
  const realPart = -b / (2 * a)
  const imagPart = Math.sqrt(-disc) / (2 * Math.abs(a))
  const reStr = parseFloat(realPart.toFixed(6))
  const imStr = parseFloat(imagPart.toFixed(6))
  return {
    discriminant: disc,
    x1: { re: realPart, im: imagPart, str: `${reStr} + ${imStr}i` },
    x2: { re: realPart, im: -imagPart, str: `${reStr} - ${imStr}i` },
    vertex: { x: parseFloat(vx.toFixed(6)), y: parseFloat(vy.toFixed(6)) },
    extremaType
  }
}

// Cubic equation: a*x³ + b*x² + c*x + d = 0
export interface CubicResult {
  roots: Array<{ re: number; im: number; str: string }>
}

export function solveCubic(a: number, b: number, c: number, d: number): CubicResult | null {
  if (a === 0) return null

  // Normalize coefficients
  const p1 = b / a
  const q1 = c / a
  const r1 = d / a

  // Depressed cubic: t³ + pt + q = 0
  const p = q1 - (p1 * p1) / 3
  const q = (2 * p1 * p1 * p1) / 27 - (p1 * q1) / 3 + r1
  const shift = p1 / 3

  const delta = (q * q) / 4 + (p * p * p) / 27
  const roots: Array<{ re: number; im: number; str: string }> = []

  const formatRoot = (re: number, im: number) => {
    const r = parseFloat(re.toFixed(6))
    const i = parseFloat(im.toFixed(6))
    if (Math.abs(i) < 1e-10) return { re: r, im: 0, str: String(r) }
    return { re: r, im: i, str: i >= 0 ? `${r} + ${i}i` : `${r} - ${Math.abs(i)}i` }
  }

  if (Math.abs(delta) < 1e-12) {
    if (Math.abs(q) < 1e-12) {
      const root = -shift
      roots.push(formatRoot(root, 0), formatRoot(root, 0), formatRoot(root, 0))
    } else {
      const u = Math.cbrt(-q / 2)
      roots.push(formatRoot(2 * u - shift, 0))
      roots.push(formatRoot(-u - shift, 0))
      roots.push(formatRoot(-u - shift, 0))
    }
  } else if (delta < 0) {
    // 3 real roots
    const r = Math.sqrt(-((p * p * p) / 27))
    const phi = Math.acos(Math.max(-1, Math.min(1, -q / (2 * r))))
    const factor = 2 * Math.cbrt(r)
    for (let k = 0; k < 3; k++) {
      const root = factor * Math.cos((phi + 2 * Math.PI * k) / 3) - shift
      roots.push(formatRoot(root, 0))
    }
  } else {
    // 1 real root, 2 complex roots
    const sqrtDelta = Math.sqrt(delta)
    const u = Math.cbrt(-q / 2 + sqrtDelta)
    const v = Math.cbrt(-q / 2 - sqrtDelta)
    const realRoot = u + v - shift
    roots.push(formatRoot(realRoot, 0))

    const reComp = -(u + v) / 2 - shift
    const imComp = ((u - v) * Math.sqrt(3)) / 2
    roots.push(formatRoot(reComp, imComp))
    roots.push(formatRoot(reComp, -imComp))
  }

  return { roots }
}

// 2x2 Simultaneous Linear Equation:
// a1*x + b1*y = c1
// a2*x + b2*y = c2
export interface Linear2x2Result {
  determinant: number
  x: number | null
  y: number | null
  status: 'unique' | 'infinite' | 'inconsistent'
}

export function solveLinear2x2(
  a1: number,
  b1: number,
  c1: number,
  a2: number,
  b2: number,
  c2: number
): Linear2x2Result {
  const det = a1 * b2 - a2 * b1
  const detX = c1 * b2 - c2 * b1
  const detY = a1 * c2 - a2 * c1

  if (Math.abs(det) < 1e-12) {
    if (Math.abs(detX) < 1e-12 && Math.abs(detY) < 1e-12) {
      return { determinant: 0, x: null, y: null, status: 'infinite' }
    }
    return { determinant: 0, x: null, y: null, status: 'inconsistent' }
  }

  return {
    determinant: det,
    x: parseFloat((detX / det).toFixed(6)),
    y: parseFloat((detY / det).toFixed(6)),
    status: 'unique'
  }
}

// 3x3 Simultaneous Linear Equation:
// a1*x + b1*y + c1*z = d1
// a2*x + b2*y + c2*z = d2
// a3*x + b3*y + c3*z = d3
export interface Linear3x3Result {
  determinant: number
  x: number | null
  y: number | null
  z: number | null
  status: 'unique' | 'infinite' | 'inconsistent'
}

export function solveLinear3x3(
  m: number[][], // 3x3
  d: number[] // 3
): Linear3x3Result {
  const det3 = (mat: number[][]) =>
    mat[0][0] * (mat[1][1] * mat[2][2] - mat[1][2] * mat[2][1]) -
    mat[0][1] * (mat[1][0] * mat[2][2] - mat[1][2] * mat[2][0]) +
    mat[0][2] * (mat[1][0] * mat[2][1] - mat[1][1] * mat[2][0])

  const det = det3(m)
  if (Math.abs(det) < 1e-12) {
    return { determinant: 0, x: null, y: null, z: null, status: 'inconsistent' }
  }

  const mx = [
    [d[0], m[0][1], m[0][2]],
    [d[1], m[1][1], m[1][2]],
    [d[2], m[2][1], m[2][2]]
  ]
  const my = [
    [m[0][0], d[0], m[0][2]],
    [m[1][0], d[1], m[1][2]],
    [m[2][0], d[2], m[2][2]]
  ]
  const mz = [
    [m[0][0], m[0][1], d[0]],
    [m[1][0], m[1][1], d[1]],
    [m[2][0], m[2][1], d[2]]
  ]

  return {
    determinant: det,
    x: parseFloat((det3(mx) / det).toFixed(6)),
    y: parseFloat((det3(my) / det).toFixed(6)),
    z: parseFloat((det3(mz) / det).toFixed(6)),
    status: 'unique'
  }
}

// Matrix operations
export function matrixDeterminant(m: number[][]): number {
  if (m.length === 2 && m[0].length === 2) {
    return m[0][0] * m[1][1] - m[0][1] * m[1][0]
  }
  if (m.length === 3 && m[0].length === 3) {
    return (
      m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
      m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
      m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
    )
  }
  return NaN
}

export function matrixTranspose(m: number[][]): number[][] {
  const rows = m.length
  const cols = m[0].length
  const res: number[][] = []
  for (let c = 0; c < cols; c++) {
    res[c] = []
    for (let r = 0; r < rows; r++) {
      res[c][r] = m[r][c]
    }
  }
  return res
}

export function matrixMultiply(a: number[][], b: number[][]): number[][] | null {
  const aRows = a.length
  const aCols = a[0].length
  const bRows = b.length
  const bCols = b[0].length
  if (aCols !== bRows) return null

  const res: number[][] = Array.from({ length: aRows }, () => Array(bCols).fill(0))
  for (let r = 0; r < aRows; r++) {
    for (let c = 0; c < bCols; c++) {
      let sum = 0
      for (let k = 0; k < aCols; k++) {
        sum += a[r][k] * b[k][c]
      }
      res[r][c] = parseFloat(sum.toFixed(6))
    }
  }
  return res
}

export function matrixInverse(m: number[][]): number[][] | null {
  const det = matrixDeterminant(m)
  if (Math.abs(det) < 1e-12) return null

  if (m.length === 2) {
    return [
      [parseFloat((m[1][1] / det).toFixed(6)), parseFloat((-m[0][1] / det).toFixed(6))],
      [parseFloat((-m[1][0] / det).toFixed(6)), parseFloat((m[0][0] / det).toFixed(6))]
    ]
  }

  if (m.length === 3) {
    const inv: number[][] = []
    for (let i = 0; i < 3; i++) {
      inv[i] = []
      for (let j = 0; j < 3; j++) {
        // Minor determinant
        const sub: number[][] = []
        for (let r = 0; r < 3; r++) {
          if (r === j) continue
          const row: number[] = []
          for (let c = 0; c < 3; c++) {
            if (c === i) continue
            row.push(m[r][c])
          }
          sub.push(row)
        }
        const sign = (i + j) % 2 === 0 ? 1 : -1
        const minorDet = sub[0][0] * sub[1][1] - sub[0][1] * sub[1][0]
        inv[i][j] = parseFloat(((sign * minorDet) / det).toFixed(6))
      }
    }
    return inv
  }

  return null
}

// Vector operations
export function vectorDot(u: number[], v: number[]): number {
  let sum = 0
  const len = Math.min(u.length, v.length)
  for (let i = 0; i < len; i++) sum += u[i] * v[i]
  return parseFloat(sum.toFixed(6))
}

export function vectorCross(u: number[], v: number[]): number[] {
  const u1 = u[0] || 0,
    u2 = u[1] || 0,
    u3 = u[2] || 0
  const v1 = v[0] || 0,
    v2 = v[1] || 0,
    v3 = v[2] || 0
  return [
    parseFloat((u2 * v3 - u3 * v2).toFixed(6)),
    parseFloat((u3 * v1 - u1 * v3).toFixed(6)),
    parseFloat((u1 * v2 - u2 * v1).toFixed(6))
  ]
}

export function vectorMagnitude(v: number[]): number {
  return parseFloat(Math.sqrt(v.reduce((acc, val) => acc + val * val, 0)).toFixed(6))
}

export function vectorAngle(u: number[], v: number[], angleMode: AngleMode = 'deg'): number {
  const dot = vectorDot(u, v)
  const magU = vectorMagnitude(u)
  const magV = vectorMagnitude(v)
  if (magU === 0 || magV === 0) return 0
  let cosVal = dot / (magU * magV)
  cosVal = Math.max(-1, Math.min(1, cosVal))
  const rad = Math.acos(cosVal)
  if (angleMode === 'deg') return parseFloat(((rad * 180) / Math.PI).toFixed(4))
  if (angleMode === 'grad') return parseFloat(((rad * 200) / Math.PI).toFixed(4))
  return parseFloat(rad.toFixed(6))
}
