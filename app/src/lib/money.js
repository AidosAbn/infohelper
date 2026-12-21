const MAX_MONEY = BigInt(Number.MAX_SAFE_INTEGER);

// Проверяет число из поля и возвращает его в виде точной десятичной дроби.
export function parseDecimal(raw, { decimals, allowZero = false } = {}) {
  if (typeof raw !== "string") {
    return { error: "Слишком длинное число." };
  }
  const text = raw.trim().replace(/[\u00a0\u202f]/g, " ");
  if (raw.length > 48) return { error: "Слишком длинное число." };
  if (!text) return { error: "Заполните это поле." };
  const normalized = text.replace(/ /g, "").replace(",", ".");
  const number = Number(normalized);
  if (Number.isNaN(number) || !/^(?:\d+|\d{1,3}(?: \d{3})+)(?:[.,]\d+)?$/.test(text)) {
    return { error: "Введите число, например 10 000." };
  }
  const [whole, fraction = ""] = normalized.split(".");
  if (decimals !== undefined && fraction.length > decimals) {
    return { error: decimals === 0 ? "Введите целую сумму в тенге." : "Укажите не больше двух знаков после запятой." };
  }
  const units = BigInt(whole + fraction);
  const scale = 10n ** BigInt(fraction.length);
  if (!allowZero && number === 0) return { error: "Введите число больше нуля." };
  if (units > MAX_MONEY * scale) return { error: "Слишком большое число. Уменьшите значение." };
  return { units, scale };
}

// Округляет неотрицательную дробь до целого, половину вверх.
export function roundFraction(numerator, denominator) {
  return (2n * numerator + denominator) / (2n * denominator);
}

// Проверяет курс и сумму и рассчитывает результат конвертации.
export function readConverter(rateText, amountText, selectedDirection) {
  const rate = parseDecimal(rateText);
  const inTenge = selectedDirection === "to-kzt";
  const amount = parseDecimal(amountText, { decimals: inTenge ? 2 : 0 });
  const errors = { rate: rate.error, amount: amount.error };
  if (amount.error) return { errors };
  const inputMinorUnits = amount.units * (inTenge ? 100n : 1n) / amount.scale;
  if (inputMinorUnits > MAX_MONEY) errors.amount = "Слишком большая сумма. Уменьшите значение.";
  if (rate.error || errors.amount) return { errors };
  const converted = inTenge
    ? roundFraction(amount.units * rate.units, amount.scale * rate.scale)
    : roundFraction(amount.units * rate.scale * 100n, amount.scale * rate.units);
  if (converted > MAX_MONEY) {
    errors.amount = "Слишком большая сумма. Уменьшите значение.";
    return { errors };
  }
  return { errors, converted };
}

// Восстанавливает курсы и читает старые расчёты, где был только доллар.
export function restoreConverter(saved) {
  const currency = saved?.currency === "CNY" ? "CNY" : "USD";
  const fromTenge = saved?.direction === "from-kzt" || saved?.direction === "kzt-usd";
  const direction = fromTenge ? "from-kzt" : "to-kzt";
  const rates = { USD: "", CNY: "" };
  for (const code of Object.keys(rates)) {
    const rate = saved?.rates?.[code] ?? (code === "USD" ? saved?.rate : "");
    if (!parseDecimal(rate).error) rates[code] = rate;
  }
  const result = readConverter(rates[currency], saved?.amount, direction);
  const amount = result.errors.amount ? "" : saved.amount;
  return { currency, direction, rates, amount };
}

// Сохраняет курсы независимо от суммы, а корректную сумму вместе с её направлением.
export function converterSnapshot(previous, { currency, direction, rate, amount }, errors) {
  // null означает официальный курс. Он хранится отдельно от ручных значений.
  const rates = rate === null || errors.rate ? previous.rates : { ...previous.rates, [currency]: rate.trim() };
  const next = { currency, direction, rates };
  if (!errors.amount) {
    next.amount = amount.trim();
  } else if (previous.amount) {
    next.amount = previous.amount;
    next.direction = previous.direction;
  }
  // Проверяем совместимость со старой суммой или курсом, если одно из полей неверно.
  if ((errors.amount || errors.rate) && next.amount &&
      readConverter(rates[currency], next.amount, next.direction).errors.amount) {
    return previous;
  }
  return next;
}

// Проверяет цену и процент и рассчитывает скидку и итоговую цену.
export function readDiscount(priceText, percentText) {
  const price = parseDecimal(priceText, { decimals: 0 });
  const percent = parseDecimal(percentText, { allowZero: true });
  const errors = { price: price.error, percent: percent.error };
  if (!percent.error && percent.units > 100n * percent.scale) {
    errors.percent = "Введите скидку от 0 до 100%.";
  }
  if (errors.price || errors.percent) return { errors };
  const discount = roundFraction(price.units * percent.units, 100n * percent.scale);
  return { errors, discount, total: price.units - discount };
}

// Разделяет разряды числа пробелами.
export function groupDigits(value) {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

// Форматирует целую сумму в тенге для вывода.
export function formatTenge(value) {
  return `${groupDigits(value)} ₸`;
}

// Выводит доллары или юани с двумя знаками после запятой.
export function formatForeignAmount(minorUnits, symbol) {
  return `${groupDigits(minorUnits / 100n)},${(minorUnits % 100n).toString().padStart(2, "0")} ${symbol}`;
}
