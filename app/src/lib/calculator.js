import { groupDigits, roundFraction } from './money.js'

const SCALE = 10n ** 10n;
const LIMIT = BigInt(Number.MAX_SAFE_INTEGER) * SCALE;
export const symbols = { add: "+", subtract: "−", multiply: "×", divide: "÷" };

// Переводит число калькулятора в целые единицы фиксированной точности.
function units(text) {
  if (typeof text !== "string" || !/^-?\d{1,16}(?:\.\d{0,10})?$/.test(text)) {
    throw new Error("Не больше 16 цифр до запятой и 10 после неё.");
  }
  const [whole, fraction = ""] = text.replace(/^-/, "").split(".");
  const value = BigInt(whole + fraction.padEnd(10, "0"));
  if (value > LIMIT) throw new Error("Слишком большое число. Уменьшите значение.");
  return text.startsWith("-") ? -value : value;
}

// Превращает вычисленное число в десятичную строку калькулятора.
function numberText(value) {
  const absolute = value < 0n ? -value : value;
  const fraction = (absolute % SCALE).toString().padStart(10, "0").replace(/0+$/, "");
  return `${value < 0n ? "-" : ""}${absolute / SCALE}${fraction ? `.${fraction}` : ""}`;
}

// Форматирует десятичную строку для экрана калькулятора.
export function formatted(text) {
  const [whole, fraction] = text.replace(/^-/, "").split(".");
  return `${text.startsWith("-") ? "−" : ""}${groupDigits(whole)}${fraction !== undefined ? `,${fraction}` : ""}`;
}

// Округляет дробь с учётом её знака.
function rounded(numerator, denominator) {
  const negative = (numerator < 0n) !== (denominator < 0n);
  const result = roundFraction(numerator < 0n ? -numerator : numerator, denominator < 0n ? -denominator : denominator);
  return negative ? -result : result;
}

// Выполняет выбранное арифметическое действие.
function calculate(first, action, second) {
  const leftUnits = units(first);
  const rightUnits = units(second);
  if (!Object.hasOwn(symbols, action)) throw new Error("Выберите действие.");
  if (action === "divide" && rightUnits === 0n) throw new Error("На ноль делить нельзя");
  const value = action === "add" ? leftUnits + rightUnits : action === "subtract" ? leftUnits - rightUnits
    : action === "multiply" ? rounded(leftUnits * rightUnits, SCALE) : rounded(leftUnits * SCALE, rightUnits);
  if (value > LIMIT || value < -LIMIT) throw new Error("Слишком большой результат. Уменьшите числа.");
  return numberText(value);
}

// Формирует подпись завершённого выражения.
function completedExpression(first, action, second) {
  return `${formatted(first)} ${symbols[action]} ${formatted(second)} =`;
}

export const empty = { input: '0', error: '', expression: '' }

export function restore(stored) {
  if (stored) {
    try {
      const { left, operation, right, result } = stored
      if (calculate(left, operation, right) === result) {
        return { ...empty, input: result, finished: true, expression: completedExpression(left, operation, right) }
      }
    } catch {
      // Повреждённый расчёт не мешает начать новый.
    }
  }
  return empty
}

export function pressKey(state, action) {
  let { left, operation, input, waiting, finished } = state
  if (action === 'clear') return empty
  if (Object.hasOwn(symbols, action)) {
    if (operation && !waiting) input = calculate(left, operation, input)
    return { ...empty, input, left: numberText(units(input)), operation: action, waiting: true }
  }
  if (action === 'equals') {
    if (finished) return state
    if (!operation || waiting) throw new Error('Введите число, действие и второе число.')
    const right = numberText(units(input))
    const result = calculate(left, operation, right)
    return {
      ...empty, input: result, finished: true,
      expression: completedExpression(left, operation, right),
      calculation: { left, operation, right, result },
    }
  }
  if (waiting || (finished && (/^\d$/.test(action) || action === 'decimal'))) input = '0'
  let next = input;
  if (/^\d$/.test(action)) next = input === "0" ? action : input === "-0" ? `-${action}` : input + action;
  else if (action === "decimal" && !input.includes(".")) next += ".";
  else if (action === "sign") next = input.startsWith("-") ? input.slice(1) : `-${input}`;
  else if (action === "backspace") next = input.slice(0, -1).replace(/^-?$/, "0");
  units(next)
  return { ...empty, input: next, left, operation }
}
