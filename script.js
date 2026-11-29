"use strict";

(() => {
  const MAX_MONEY = BigInt(Number.MAX_SAFE_INTEGER);
  const CONVERTER_KEY = "infohelper.converter.v1";
  const DISCOUNT_KEY = "infohelper.discount.v1";
  const byId = (id) => document.getElementById(id);
  const rateInput = byId("exchange-rate");
  const amountInput = byId("currency-amount");
  const priceInput = byId("product-price");
  const percentInput = byId("discount-percent");
  const directionButtons = document.querySelectorAll("[data-direction]");
  const presetButtons = document.querySelectorAll("[data-discount]");
  const touched = { rate: false, amount: false, price: false, percent: false };
  const lastSaved = new Map();
  let direction = "usd-kzt";
  let storageAvailable = true;

  // Десятичные числа храним как точные дроби: деньги округляются только в конце.
  function parseDecimal(raw, { decimals, allowZero = false } = {}) {
    if (typeof raw !== "string" || raw.length > 48) {
      return { error: "Слишком длинное число." };
    }
    const text = raw.trim().replace(/[\u00a0\u202f]/g, " ");
    if (!text) return { error: "Заполните это поле." };
    if (!/^(?:\d+|\d{1,3}(?: \d{3})+)(?:[.,]\d+)?$/.test(text)) {
      return { error: "Введите число, например 10 000." };
    }
    const [whole, fraction = ""] = text.replace(/ /g, "").split(/[.,]/);
    if (decimals !== undefined && fraction.length > decimals) {
      return { error: decimals === 0 ? "Введите целую сумму в тенге." : "Укажите не больше двух знаков после запятой." };
    }
    const units = BigInt(whole + fraction);
    const scale = 10n ** BigInt(fraction.length);
    if (!allowZero && units === 0n) return { error: "Введите число больше нуля." };
    if (units > MAX_MONEY * scale) return { error: "Слишком большое число. Уменьшите значение." };
    return { units, scale };
  }

  function roundFraction(numerator, denominator) {
    return (2n * numerator + denominator) / (2n * denominator);
  }

  function readConverter(rateText, amountText, selectedDirection) {
    const rate = parseDecimal(rateText);
    const amount = parseDecimal(amountText, { decimals: selectedDirection === "usd-kzt" ? 2 : 0 });
    const errors = { rate: rate.error, amount: amount.error };
    if (rate.error || amount.error) return { errors };
    const inTenge = selectedDirection === "usd-kzt";
    const converted = inTenge
      ? roundFraction(amount.units * rate.units, amount.scale * rate.scale)
      : roundFraction(amount.units * rate.scale * 100n, amount.scale * rate.units);
    const inputMinorUnits = amount.units * (inTenge ? 100n : 1n) / amount.scale;
    if (converted > MAX_MONEY || inputMinorUnits > MAX_MONEY) {
      errors.amount = "Слишком большая сумма. Уменьшите значение.";
      return { errors };
    }
    return { errors, converted };
  }

  function readDiscount(priceText, percentText) {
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

  function groupDigits(value) {
    return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  }

  function formatTenge(value) {
    return `${groupDigits(value)} ₸`;
  }

  function formatDollars(cents) {
    return `${groupDigits(cents / 100n)},${(cents % 100n).toString().padStart(2, "0")} $`;
  }

  function warnAboutStorage() {
    storageAvailable = false;
    byId("storage-warning").hidden = false;
  }

  function load(key) {
    let saved;
    try {
      saved = localStorage.getItem(key);
    } catch {
      warnAboutStorage();
      return null;
    }
    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }

  function save(key, value) {
    if (!storageAvailable) return;
    const serialized = JSON.stringify(value);
    if (lastSaved.get(key) === serialized) return;
    try {
      localStorage.setItem(key, serialized);
      lastSaved.set(key, serialized);
    } catch {
      warnAboutStorage();
    }
  }

  function showFieldError(input, errorId, error, wasTouched) {
    const message = wasTouched ? error : "";
    const element = byId(errorId);
    element.textContent = message || "";
    element.hidden = !message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function renderConverter() {
    const inTenge = direction === "usd-kzt";
    const state = readConverter(rateInput.value, amountInput.value, direction);
    const valid = state.converted !== undefined;
    for (const button of directionButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.direction === direction));
    }
    byId("amount-label").textContent = inTenge ? "Сумма, $" : "Сумма, ₸";
    amountInput.inputMode = inTenge ? "decimal" : "numeric";
    amountInput.placeholder = inTenge ? "Например, 20" : "Например, 10 000";
    byId("converted-label").textContent = inTenge ? "Сумма в тенге" : "Сумма в долларах";
    showFieldError(rateInput, "rate-error", state.errors.rate, touched.rate);
    showFieldError(amountInput, "amount-error", state.errors.amount, touched.amount);
    byId("converter-result").hidden = !valid;
    byId("converter-empty").hidden = valid;
    byId("converted-value").textContent = valid
      ? (inTenge ? formatTenge(state.converted) : formatDollars(state.converted))
      : "";
    if (valid) save(CONVERTER_KEY, { rate: rateInput.value.trim(), amount: amountInput.value.trim(), direction });
  }

  function renderDiscount() {
    const state = readDiscount(priceInput.value, percentInput.value);
    const valid = state.total !== undefined;
    showFieldError(priceInput, "price-error", state.errors.price, touched.price);
    showFieldError(percentInput, "percent-error", state.errors.percent, touched.percent);
    const percent = parseDecimal(percentInput.value, { allowZero: true });
    for (const button of presetButtons) {
      const selected = !percent.error && percent.units === BigInt(button.dataset.discount) * percent.scale;
      button.setAttribute("aria-pressed", String(selected));
    }
    byId("discount-result").hidden = !valid;
    byId("discount-empty").hidden = valid;
    byId("final-price").textContent = valid ? formatTenge(state.total) : "";
    byId("discount-value").textContent = valid ? formatTenge(state.discount) : "";
    if (valid) save(DISCOUNT_KEY, { price: priceInput.value.trim(), percent: percentInput.value.trim() });
  }

  const savedConverter = load(CONVERTER_KEY);
  if (savedConverter && (savedConverter.direction === "usd-kzt" || savedConverter.direction === "kzt-usd")) {
    const state = readConverter(savedConverter.rate, savedConverter.amount, savedConverter.direction);
    if (state.converted !== undefined) {
      rateInput.value = savedConverter.rate;
      amountInput.value = savedConverter.amount;
      direction = savedConverter.direction;
    }
  }
  const savedDiscount = load(DISCOUNT_KEY);
  if (savedDiscount && readDiscount(savedDiscount.price, savedDiscount.percent).total !== undefined) {
    priceInput.value = savedDiscount.price;
    percentInput.value = savedDiscount.percent;
  }

  for (const [input, field, render] of [
    [rateInput, "rate", renderConverter],
    [amountInput, "amount", renderConverter],
    [priceInput, "price", renderDiscount],
    [percentInput, "percent", renderDiscount],
  ]) {
    input.addEventListener("input", () => {
      touched[field] = true;
      render();
    });
    input.addEventListener("blur", () => {
      touched[field] = true;
      render();
    });
  }

  for (const button of directionButtons) {
    button.addEventListener("click", () => {
      direction = button.dataset.direction;
      touched.amount = Boolean(amountInput.value) || touched.amount;
      renderConverter();
    });
  }
  for (const button of presetButtons) {
    button.addEventListener("click", () => {
      percentInput.value = button.dataset.discount;
      touched.percent = true;
      renderDiscount();
    });
  }
  for (const [formId, fields, render] of [
    ["converter-form", ["rate", "amount"], renderConverter],
    ["discount-form", ["price", "percent"], renderDiscount],
  ]) {
    byId(formId).addEventListener("submit", (event) => {
      event.preventDefault();
      fields.forEach((field) => { touched[field] = true; });
      render();
    });
  }

  renderConverter();
  renderDiscount();
})();
