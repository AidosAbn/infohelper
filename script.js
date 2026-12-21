"use strict";

// Запускает виджеты страницы в общей локальной области видимости.
(() => {
  const MAX_MONEY = BigInt(Number.MAX_SAFE_INTEGER);
  const CONVERTER_KEY = "infohelper.converter.v1";
  const RATES_KEY = "infohelper.rates.v1";
  const DISCOUNT_KEY = "infohelper.discount.v1";
  const currencies = {
    USD: { name: "Доллары", symbol: "$", example: "500", resultLabel: "Сумма в долларах" },
    CNY: { name: "Юани", symbol: "¥", example: "70", resultLabel: "Сумма в юанях" },
  };
  // Находит элемент страницы по его идентификатору.
  const byId = (id) => document.getElementById(id);
  const rateInput = byId("exchange-rate");
  const refreshRateButton = byId("refresh-rate");
  const amountInput = byId("currency-amount");
  const priceInput = byId("product-price");
  const percentInput = byId("discount-percent");
  const currencyButtons = [byId("currency-usd"), byId("currency-cny")];
  const directionButtons = document.querySelectorAll("[data-direction]");
  const presetButtons = document.querySelectorAll("[data-discount]");
  const touched = { rate: false, amount: false, price: false, percent: false };
  const lastSaved = new Map();
  let storageAvailable = true;
  let savedConverter = restoreConverter(load(CONVERTER_KEY));
  let { currency, direction } = savedConverter;

  // Проверяет число из поля и возвращает его в виде точной десятичной дроби.
  function parseDecimal(raw, { decimals, allowZero = false } = {}) {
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
  function roundFraction(numerator, denominator) {
    return (2n * numerator + denominator) / (2n * denominator);
  }

  // Проверяет курс и сумму и рассчитывает результат конвертации.
  function readConverter(rateText, amountText, selectedDirection) {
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

  const bankDate = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", year: "numeric",
  });
  let bankRates = readBankRates(load(RATES_KEY));
  let ratesFresh = false;
  let manualRate = false;
  let pendingRates = null;

  // Принимает только полную пару курсов с действительной датой не позднее сегодняшней.
  function readBankRates(record) {
    if (typeof record?.date !== "string" || !/^\d{2}\.\d{2}\.\d{4}$/.test(record.date)) return null;
    const iso = record.date.split(".").reverse().join("-");
    const date = Date.parse(iso);
    if (!Number.isFinite(date) || bankDate.format(date) !== record.date ||
        iso > bankDate.format(new Date()).split(".").reverse().join("-")) return null;
    for (const code of ["USD", "CNY"]) {
      const rate = record[code];
      if (typeof rate !== "string" || !/^\d+(?:,\d+)?$/.test(rate) || parseDecimal(rate).error) return null;
    }
    return { date: record.date, USD: record.USD, CNY: record.CNY };
  }

  // Читает единственное текстовое поле в элементе ответа Нацбанка.
  function bankField(element, name) {
    const fields = element.querySelectorAll(":scope > " + name);
    if (fields.length !== 1 || fields[0].childElementCount) throw new Error("Неверное поле курса");
    return fields[0].textContent.trim();
  }

  // Проверяет XML и пересчитывает стоимость номинала в тенге за единицу валюты.
  function parseBankRates(text) {
    if (text.length > 200000 || /<!DOCTYPE/i.test(text)) throw new Error("Неверный ответ");
    const xml = new DOMParser().parseFromString(text, "application/xml");
    const root = xml.documentElement;
    if (root.nodeName !== "rates" || xml.querySelector("parsererror")) throw new Error("Неверный XML");
    const date = bankField(root, "date");
    if (date !== bankDate.format(new Date())) throw new Error("Курс за другую дату");
    const rates = { date };
    for (const item of root.querySelectorAll(":scope > item")) {
      const code = bankField(item, "title");
      if (code !== "USD" && code !== "CNY") continue;
      const value = bankField(item, "description").replace(",", ".");
      const quantity = bankField(item, "quant");
      if (rates[code] || !/^\d+(\.\d+)?$/.test(value) || !/^\d+$/.test(quantity) ||
          !Number.isSafeInteger(Number(quantity)) || Number(quantity) <= 0) {
        throw new Error("Неверный курс или номинал");
      }
      const rate = Number(value) / Number(quantity);
      rates[code] = rate.toLocaleString("ru-RU", { useGrouping: false, maximumFractionDigits: 12 });
    }
    const checked = readBankRates(rates);
    if (!checked) throw new Error("Нет корректной пары курсов");
    return checked;
  }

  // Запрашивает оба курса без передачи данных формы, cookies и адреса страницы.
  async function fetchBankRates() {
    if (!navigator.onLine) throw new Error("Нет связи");
    const response = await fetch("http://localhost:5173/api/rates", {
      credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Курсы недоступны");
    return parseBankRates(await response.text());
  }

  // Восстанавливает курсы и читает старые расчёты, где был только доллар.
  function restoreConverter(saved) {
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
  function converterSnapshot(previous, { currency, direction, rate, amount }, errors) {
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

  // Разделяет разряды числа пробелами.
  function groupDigits(value) {
    return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  }

  // Форматирует целую сумму в тенге для вывода.
  function formatTenge(value) {
    return `${groupDigits(value)} ₸`;
  }

  // Выводит доллары или юани с двумя знаками после запятой.
  function formatForeignAmount(minorUnits, symbol) {
    return `${groupDigits(minorUnits / 100n)},${(minorUnits % 100n).toString().padStart(2, "0")} ${symbol}`;
  }

  // Показывает предупреждение о недоступном локальном хранилище.
  function warnAboutStorage() {
    storageAvailable = false;
    byId("storage-warning").hidden = false;
    byId("calendar-storage-warning").hidden = false;
    byId("calculator-storage-warning").hidden = false;
  }

  // Читает сохранённые данные из локального хранилища.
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

  // Записывает изменившиеся данные в локальное хранилище.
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

  // Показывает или скрывает сообщение об ошибке под полем.
  function showFieldError(input, errorId, error, wasTouched) {
    const message = wasTouched ? error : "";
    const element = byId(errorId);
    element.textContent = message || "";
    element.hidden = !message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  // Подставляет курс выбранной валюты и обновляет подписи переключателей.
  function showCurrency() {
    const { name, symbol, example } = currencies[currency];
    for (const button of currencyButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.currency === currency));
    }
    for (const button of directionButtons) {
      button.textContent = button.dataset.direction === "to-kzt" ? `${name} → Тенге` : `Тенге → ${name}`;
    }
    byId("currency-symbol").textContent = symbol;
    byId("rate-label").textContent = `Курс: ₸ за 1 ${symbol}`;
    rateInput.placeholder = `Например, ${example}`;
    manualRate = Boolean(savedConverter.rates[currency]);
    rateInput.value = savedConverter.rates[currency] || bankRates?.[currency] || "";
    touched.rate = false;
  }

  // Объясняет, откуда взят курс, и показывает дату даже при работе без сети.
  function rateSource() {
    if (manualRate) return "Введён вручную";
    if (!bankRates) return "Введите курс вручную";
    return `${ratesFresh ? "" : "Сохранённый · "}Нацбанк РК · ${bankRates.date}`;
  }

  // Обновляет оба курса и снимает ручной выбор только для валюты, указанной при нажатии.
  async function refreshRates(target = null) {
    if (pendingRates) return;
    pendingRates = { target };
    refreshRateButton.disabled = true;
    byId("refresh-rate-label").textContent = "Обновляем курс…";
    byId("rate-update-error").hidden = true;
    try {
      bankRates = await fetchBankRates();
      ratesFresh = true;
      save(RATES_KEY, bankRates);
      const code = pendingRates.target;
      if (code) {
        savedConverter.rates[code] = "";
        save(CONVERTER_KEY, savedConverter);
        if (code === currency) manualRate = false;
      }
      if (!manualRate) rateInput.value = bankRates[currency];
    } catch {
      ratesFresh = false;
      byId("rate-update-error").hidden = false;
    } finally {
      pendingRates = null;
      refreshRateButton.disabled = false;
      byId("refresh-rate-label").textContent = "Обновить курс";
      renderConverter(false);
    }
  }

  // Обновляет конвертер и сохраняет корректные данные после ввода.
  function renderConverter(saveChanges = true) {
    const inTenge = direction === "to-kzt";
    const { symbol, resultLabel } = currencies[currency];
    const rate = rateInput.value;
    const amount = amountInput.value;
    const state = readConverter(rate, amount, direction);
    const valid = state.converted !== undefined;
    for (const button of directionButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.direction === direction));
    }
    byId("rate-hint").textContent = rateSource();
    byId("rate-hint").hidden = Boolean(touched.rate && state.errors.rate);
    byId("amount-label").textContent = inTenge ? `Сумма, ${symbol}` : "Сумма, ₸";
    amountInput.inputMode = inTenge ? "decimal" : "numeric";
    amountInput.placeholder = inTenge ? "Например, 20" : "Например, 10 000";
    byId("converted-label").textContent = inTenge ? "Сумма в тенге" : resultLabel;
    showFieldError(rateInput, "rate-error", state.errors.rate, touched.rate);
    showFieldError(amountInput, "amount-error", state.errors.amount, touched.amount);
    byId("converter-result").hidden = !valid;
    byId("converter-empty").hidden = valid;
    byId("converted-value").textContent = valid
      ? (inTenge ? formatTenge(state.converted) : formatForeignAmount(state.converted, symbol))
      : "";
    if (saveChanges) {
      const values = { currency, direction, rate: manualRate ? rate : null, amount };
      savedConverter = converterSnapshot(savedConverter, values, state.errors);
      save(CONVERTER_KEY, savedConverter);
    }
    return state.errors;
  }

  // Обновляет блок скидки и сохраняет корректный расчёт.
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
    return state.errors;
  }

  showCurrency();
  amountInput.value = savedConverter.amount;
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
    // Проверяет, что строка состоит из допустимых символов числового поля.
    const hasOnlyNumberCharacters = (text) => /^[0-9., \u00a0\u202f]*$/.test(text);
    let acceptedValue = input.value;
    let selectionStart = input.selectionStart;
    let selectionEnd = input.selectionEnd;

    // Запоминает позицию курсора и блокирует ввод посторонних символов.
    input.addEventListener("beforeinput", (event) => {
      selectionStart = input.selectionStart;
      selectionEnd = input.selectionEnd;
      if (event.data !== null && !hasOnlyNumberCharacters(event.data)) event.preventDefault();
    });
    // Блокирует вставку текста с посторонними символами.
    input.addEventListener("paste", (event) => {
      const text = event.clipboardData?.getData("text");
      if (text !== undefined && !hasOnlyNumberCharacters(text)) event.preventDefault();
    });
    // Проверяет изменившееся поле и обновляет расчёт.
    input.addEventListener("input", () => {
      if (!hasOnlyNumberCharacters(input.value)) {
        input.value = acceptedValue;
        input.setSelectionRange(selectionStart, selectionEnd);
        return;
      }
      acceptedValue = input.value;
      if (field === "rate") {
        manualRate = true;
        if (pendingRates?.target === currency) pendingRates.target = null;
      }
      touched[field] = true;
      render();
    });
    // Показывает результат проверки после выхода из поля.
    input.addEventListener("blur", () => {
      touched[field] = true;
      render();
    });
    // Запоминает значение поля, включая процент, выбранный кнопкой.
    input.addEventListener("focus", () => { acceptedValue = input.value; });
  }

  // Запрашивает курс для валюты, выбранной в момент нажатия.
  refreshRateButton.addEventListener("click", () => refreshRates(currency));
  for (const button of currencyButtons) {
    // Меняет только иностранную валюту, сохраняя сумму и направление.
    button.addEventListener("click", () => {
      if (currency === button.dataset.currency) return;
      currency = button.dataset.currency;
      showCurrency();
      renderConverter();
    });
  }
  for (const button of directionButtons) {
    // Переключает направление конвертации.
    button.addEventListener("click", () => {
      direction = button.dataset.direction;
      touched.amount = Boolean(amountInput.value) || touched.amount;
      renderConverter();
    });
  }
  for (const button of presetButtons) {
    // Подставляет выбранный процент скидки.
    button.addEventListener("click", () => {
      percentInput.value = button.dataset.discount;
      touched.percent = true;
      renderDiscount();
    });
  }
  for (const [formId, firstField, secondField, render] of [
    ["converter-form", ["rate", rateInput], ["amount", amountInput], renderConverter],
    ["discount-form", ["price", priceInput], ["percent", percentInput], renderDiscount],
  ]) {
    // Проверяет всю форму и ставит курсор в первое поле с ошибкой.
    byId(formId).addEventListener("submit", (event) => {
      event.preventDefault();
      const [firstFieldName, firstInput] = firstField;
      const [secondFieldName, secondInput] = secondField;
      touched[firstFieldName] = true;
      touched[secondFieldName] = true;
      const errors = render();
      if (errors[firstFieldName]) {
        firstInput.focus();
      } else if (errors[secondFieldName]) {
        secondInput.focus();
      }
    });
  }

  // Настраивает обновление и показ прогноза погоды для Алматы.
  function initWeather() {
    const KEY = "infohelper.weather.v1";
    const ZONE = "Asia/Almaty";
    const TTL = 30 * 60 * 1000;
    const endpoint = new URL("https://api.open-meteo.com/v1/forecast");
    endpoint.search = new URLSearchParams({
      latitude: "43.25", longitude: "76.95", timezone: ZONE, forecast_days: "7", wind_speed_unit: "ms",
      current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m",
      hourly: "temperature_2m,weather_code,precipitation_probability",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    });
    const panel = document.querySelector(".weather-panel");
    const button = byId("weather-refresh");
    const status = byId("weather-status");
    const cityDate = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
    const cityHour = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hourCycle: "h23" });
    const dateLabel = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", day: "numeric", month: "long" });
    const dayLabel = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
    const updatedLabel = new Intl.DateTimeFormat("ru-RU", { timeZone: ZONE, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    const decimal = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
    // Сопоставляет коды погоды с подписями и значками.
    const conditions = new Map([
      [0, ["Ясно", "☀"]], [1, ["Преимущественно ясно", "☀"]], [2, ["Переменная облачность", "☁"]], [3, ["Облачно", "☁"]],
    ]);
    for (const [codes, condition] of [
      [[45, 48], ["Туман", "≋"]],
      [[51, 53, 55], ["Морось", "☂"]],
      [[56, 57], ["Ледяная морось", "☂"]],
      [[61, 63, 65], ["Дождь", "☂"]],
      [[66, 67], ["Ледяной дождь", "☂"]],
      [[71, 73, 75, 77, 85, 86], ["Снег", "❄"]],
      [[80, 81, 82], ["Ливень", "☂"]],
      [[95, 97], ["Гроза", "ϟ"]],
      [[96, 99], ["Гроза с градом", "ϟ"]],
    ]) {
      for (const code of codes) conditions.set(code, condition);
    }
    let forecast = null;
    let fetchedAt = 0;
    let busy = false;
    let failed = false;
    let storageFailed = false;
    let selectedDate = "";
    let positionedHourlyDate = "";
    let renderedForecast = null;
    let renderedToday = "";

    // Возвращает дату по времени Алматы.
    function cityDay(time = Date.now()) {
      // Собирает части даты по их названиям.
      const parts = Object.fromEntries(cityDate.formatToParts(time).map((part) => [part.type, part.value]));
      return `${parts.year}-${parts.month}-${parts.day}`;
    }

    // Проверяет дату прогноза в формате ГГГГ-ММ-ДД.
    function validDate(value) {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const time = Date.parse(`${value}T12:00:00Z`);
      return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
    }

    // Возвращает измерение, если оно числовое и входит в допустимый диапазон.
    function numeric(value, min = -150, max = 150) {
      return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
    }

    // Проверяет, что код погоды является целым неотрицательным числом.
    function weatherCode(value) {
      return Number.isInteger(value) && value >= 0 ? value : null;
    }

    // Проверяет ответ сервиса и преобразует его в прогноз для страницы.
    function decode(data) {
      const daily = data && data.daily;
      if (!Array.isArray(daily?.time) || daily.time.length !== 7) throw new Error("Неверный прогноз");
      // Собирает дневной прогноз и проверяет последовательность дат.
      const days = daily.time.map((date, index) => {
        if (!validDate(date) || (index && Date.parse(date) - Date.parse(daily.time[index - 1]) !== 86400000)) {
          throw new Error("Неверные даты");
        }
        const min = numeric(daily.temperature_2m_min?.[index]);
        const max = numeric(daily.temperature_2m_max?.[index]);
        if (min !== null && max !== null && min > max) throw new Error("Неверная температура");
        return { date, min, max, code: weatherCode(daily.weather_code?.[index]), rain: numeric(daily.precipitation_probability_max?.[index], 0, 100) };
      });
      // Проверяет, есть ли в прогнозе хотя бы одна температура.
      if (days.every((day) => day.min === null && day.max === null)) throw new Error("Пустой прогноз");
      const current = data.current;
      const hasCurrent = typeof current?.time === "string" && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(current.time)
        && current.time.slice(0, 10) === days[0].date;
      const hourly = data.hourly;
      // Подготавливает список почасовых значений для каждой даты.
      const hoursByDate = new Map(days.map((day) => [day.date, []]));
      if (Array.isArray(hourly?.time)) {
        // Распределяет почасовые измерения по датам.
        hourly.time.forEach((time, index) => {
          if (typeof time !== "string" || !/T(?:[01]\d|2[0-3]):00$/.test(time)) return;
          const dayHours = hoursByDate.get(time.slice(0, 10));
          if (dayHours) {
            dayHours.push({ time, temperature: numeric(hourly.temperature_2m?.[index]),
              code: weatherCode(hourly.weather_code?.[index]), rain: numeric(hourly.precipitation_probability?.[index], 0, 100) });
          }
        });
      }
      // Оставляет почасовые данные за дни, в которых есть все 24 часа.
      const hours = days.flatMap((day) => {
        const dayHours = hoursByDate.get(day.date);
        // Проверяет, что часы идут подряд от полуночи.
        const complete = dayHours.length === 24 && dayHours.every((hour, index) => hour.time === `${day.date}T${String(index).padStart(2, "0")}:00`);
        return complete ? dayHours : [];
      });
      return {
        days,
        hours,
        current: {
          temperature: hasCurrent ? numeric(current.temperature_2m) : null,
          feels: hasCurrent ? numeric(current.apparent_temperature) : null,
          wind: hasCurrent ? numeric(current.wind_speed_10m, 0, 200) : null,
          code: hasCurrent ? weatherCode(current.weather_code) : null,
        },
      };
    }

    // Форматирует температуру со знаком и единицей измерения.
    function temperature(value) {
      if (value === null) return "Нет данных";
      const rounded = Math.round(value) || 0;
      return `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${Math.abs(rounded)} °C`;
    }

    // Форматирует вероятность осадков в процентах.
    function rain(value) {
      return value === null ? "Нет данных" : `${Math.round(value)}%`;
    }

    // Проверяет, что полный прогноз ещё актуален.
    function fresh() {
      return forecast && forecast.hours.length === forecast.days.length * 24 && Date.now() - fetchedAt < TTL && cityDay(fetchedAt) === cityDay() && forecast.days[0].date === cityDay();
    }

    // Создаёт элемент прогноза с CSS-классами и текстом.
    function element(tag, className, text) {
      const node = document.createElement(tag);
      node.className = className;
      node.textContent = text;
      return node;
    }

    // Показывает прогноз по часам для выбранной даты.
    function renderHours(today) {
      const list = byId("weather-hours");
      const previousScroll = list.scrollLeft;
      const intervalHour = Math.floor(Number(cityHour.format(Date.now())) / 3) * 3;
      const currentTime = `${today}T${String(intervalHour).padStart(2, "0")}:00`;
      // Отбирает интервалы с шагом в три часа для выбранного дня.
      const hours = forecast.hours.filter((hour) => hour.time.slice(0, 10) === selectedDate && Number(hour.time.slice(11, 13)) % 3 === 0);
      const heading = byId("weather-hourly-heading");
      const title = `По часам · ${dayLabel.format(new Date(`${selectedDate}T12:00:00Z`))}`;
      if (heading.textContent !== title) heading.textContent = title;
      // Создаёт карточку одного интервала прогноза.
      const cards = hours.map((hour) => {
        const card = element("li", "weather-hour min-w-0 flex-[0_0_106px] snap-start rounded-sm border border-solid border-outline-variant bg-surface p-3 aria-[current=time]:border-primary aria-[current=time]:bg-secondary-container", "");
        const isCurrent = hour.time === currentTime;
        if (isCurrent) card.setAttribute("aria-current", "time");
        const time = element("time", "block min-h-12 text-label-compact font-semibold text-on-surface-variant", `${hour.time.slice(11)}${isCurrent ? " · текущий интервал" : ""}`);
        time.dateTime = hour.time;
        const [description] = conditions.get(hour.code) || ["Нет данных"];
        card.append(time, element("strong", "weather-hour-temperature my-2 block text-title-section text-primary [overflow-wrap:anywhere]", temperature(hour.temperature)),
          element("p", "weather-hour-description m-0 min-h-8 text-label-compact text-on-surface-variant [overflow-wrap:anywhere]", description), element("p", "weather-hour-rain mt-2 mb-0 text-label-small font-normal text-on-surface-variant [overflow-wrap:anywhere]", `Осадки ${rain(hour.rain)}`));
        return card;
      });
      list.replaceChildren(...cards);
      list.hidden = cards.length === 0;
      byId("weather-hours-empty").hidden = cards.length > 0;
      if (cards.length && positionedHourlyDate !== selectedDate) {
        // Находит положение текущего интервала прогноза.
        const currentIndex = hours.findIndex((hour) => hour.time === currentTime);
        const firstVisible = cards[Math.max(0, currentIndex - 1)];
        list.scrollLeft = firstVisible.offsetLeft - cards[0].offsetLeft;
      } else {
        list.scrollLeft = previousScroll;
      }
      positionedHourlyDate = cards.length ? selectedDate : "";
    }

    // Показывает карточки на неделю и отмечает выбранный день.
    function renderWeek(today) {
      const week = byId("weather-week");
      if (renderedForecast !== forecast || renderedToday !== today) {
        const focusedDate = document.activeElement?.dataset.weatherDate;
        // Создаёт карточку с датой, температурой и осадками.
        week.replaceChildren(...forecast.days.map((day) => {
          const item = element("li", "min-w-0", "");
          const card = element("button", "weather-day h-full min-w-11 w-full px-[10px] py-[14px] text-left max-[799px]:grid max-[799px]:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)_minmax(0,.8fr)] max-[799px]:items-center max-[799px]:gap-x-2 max-[799px]:gap-y-1 max-[799px]:p-3 min-h-11 text-body-medium min-w-11 cursor-pointer rounded-md border border-solid font-sans [-webkit-tap-highlight-color:var(--color-transparent)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary disabled:cursor-default disabled:border-outline-variant disabled:bg-surface-container-high disabled:text-on-surface-variant transition-colors duration-150 motion-reduce:transition-none border-outline-variant bg-surface-container text-on-surface enabled:hover:bg-primary-container enabled:active:bg-secondary-container aria-[current=date]:border-primary aria-pressed:border-primary aria-pressed:bg-primary-container aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-primary", "");
          card.type = "button";
          card.dataset.weatherDate = day.date;
          card.setAttribute("aria-controls", "weather-hours");
          const date = element("time", "block min-h-[34px] text-label font-semibold text-on-surface-variant max-[799px]:col-start-1 max-[799px]:row-start-1 max-[799px]:row-span-2 max-[799px]:min-h-0", `${day.date === today ? "Сегодня · " : ""}${dayLabel.format(new Date(`${day.date}T12:00:00Z`))}`);
          date.dateTime = day.date;
          if (day.date === today) card.setAttribute("aria-current", "date");
          const [text, symbol] = conditions.get(day.code) || ["Нет данных", "—"];
          const image = element("span", "weather-day-icon my-2 block text-icon-weather text-tertiary max-[799px]:hidden", symbol);
          image.setAttribute("aria-hidden", "true");
          card.append(date, image, element("span", "weather-day-description mt-0 mb-4 block min-h-9 text-label-compact text-on-surface-variant [overflow-wrap:anywhere] max-[799px]:col-start-2 max-[799px]:row-start-1 max-[799px]:m-0 max-[799px]:min-h-0", text),
            element("span", "weather-day-max mt-2 block text-label-compact font-bold text-primary [overflow-wrap:anywhere] max-[799px]:col-start-3 max-[799px]:row-start-1 max-[799px]:m-0", `Макс. ${temperature(day.max)}`),
            element("span", "weather-day-min mt-2 block text-label-compact text-on-surface-variant [overflow-wrap:anywhere] max-[799px]:col-start-3 max-[799px]:row-start-2 max-[799px]:m-0", `Мин. ${temperature(day.min)}`),
            element("span", "weather-day-rain mt-2 block text-label-compact text-on-surface-variant [overflow-wrap:anywhere] max-[799px]:col-start-2 max-[799px]:row-start-2 max-[799px]:m-0", `Осадки ${rain(day.rain)}`));
          item.append(card);
          return item;
        }));
        renderedForecast = forecast;
        renderedToday = today;
        if (focusedDate) {
          const focusedCard = week.querySelector(`[data-weather-date="${focusedDate}"]`) || week.querySelector(`[data-weather-date="${selectedDate}"]`);
          focusedCard?.focus({ preventScroll: true });
        }
      }
      for (const card of week.querySelectorAll("[data-weather-date]")) {
        card.setAttribute("aria-pressed", String(card.dataset.weatherDate === selectedDate));
      }
    }

    // Обновляет прогноз, время получения и статус загрузки.
    function render() {
      button.disabled = busy;
      panel.setAttribute("aria-busy", String(busy));
      status.dataset.state = failed ? "error" : "ready";
      const savedView = failed || !fresh() || !navigator.onLine;
      status.textContent = busy ? (forecast ? "Обновляем погоду…" : "Загружаем погоду…")
        : failed ? (forecast ? "Сохранённый прогноз. Не удалось обновить погоду." : "Не удалось загрузить погоду")
        : forecast ? (savedView ? "Сохранённый прогноз. Обновите данные." : "Прогноз для Алматы") : "Загружаем погоду…";
      byId("weather-content").hidden = !forecast;
      byId("weather-storage-warning").hidden = !storageFailed;
      if (!forecast) return;
      const today = cityDay();
      const first = forecast.days[0];
      // Возвращает выбор на первый день, если новая дата отсутствует в прогнозе.
      if (!forecast.days.some((day) => day.date === selectedDate)) {
        selectedDate = first.date;
      }
      const current = forecast.current;
      const [description, icon] = conditions.get(current.code) || ["Нет данных", "—"];
      byId("weather-today-date").textContent = `${first.date === today ? "Сегодня, " : "Прогноз на "}${dateLabel.format(new Date(`${first.date}T12:00:00Z`))}`;
      byId("weather-current-label").textContent = savedView ? "На момент обновления" : "Сейчас";
      byId("weather-temperature").textContent = temperature(current.temperature);
      byId("weather-description").textContent = description;
      byId("weather-icon").textContent = icon;
      byId("weather-feels").textContent = temperature(current.feels);
      byId("weather-wind").textContent = current.wind === null ? "Нет данных" : `${decimal.format(current.wind)} м/с`;
      byId("weather-range").textContent = `${temperature(first.min)} … ${temperature(first.max)}`;
      byId("weather-rain").textContent = rain(first.rain);
      renderHours(today);
      byId("weather-week-heading").textContent = first.date === today ? "На 7 дней" : "Сохранённый прогноз";
      byId("weather-updated").textContent = `Данные получены ${updatedLabel.format(fetchedAt)} · время Алматы`;
      renderWeek(today);
    }

    let saved;
    try { saved = localStorage.getItem(KEY); } catch { storageFailed = true; }
    try {
      const cached = saved ? JSON.parse(saved) : null;
      if (cached && typeof cached.fetchedAt === "number" && Number.isFinite(cached.fetchedAt)
        && cached.fetchedAt > 0 && cached.fetchedAt <= Date.now() + 60000) {
        const decoded = decode(cached.data);
        if (decoded.days[0].date === cityDay(cached.fetchedAt)) {
          forecast = decoded;
          fetchedAt = cached.fetchedAt;
        }
      }
    } catch {
      // Негодная копия не мешает загрузить свежий прогноз.
    }

    // Загружает и сохраняет свежий прогноз, когда это нужно.
    async function refresh(force = false) {
      if (busy) return;
      if (!force && fresh()) { render(); return; }
      busy = true;
      render();
      const controller = new AbortController();
      // Прерывает запрос, если сервис не ответил за десять секунд.
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch(endpoint, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Сервис недоступен");
        const data = await response.json();
        const decoded = decode(data);
        if (decoded.days[0].date !== cityDay()) throw new Error("Устаревший ответ");
        if (decoded.hours.length !== decoded.days.length * 24) throw new Error("Неверный почасовой прогноз");
        forecast = decoded;
        fetchedAt = Date.now();
        failed = false;
        try {
          localStorage.setItem(KEY, JSON.stringify({ fetchedAt, data }));
          storageFailed = false;
        } catch { storageFailed = true; }
      } catch {
        failed = true;
      } finally {
        clearTimeout(timeout);
        busy = false;
        render();
      }
    }

    // Показывает почасовой прогноз для выбранной карточки.
    byId("weather-week").addEventListener("click", (event) => {
      const card = event.target.closest("[data-weather-date]");
      if (!card || card.dataset.weatherDate === selectedDate) return;
      selectedDate = card.dataset.weatherDate;
      render();
    });
    // Обновляет прогноз вручную, даже если данные ещё актуальны.
    button.addEventListener("click", () => refresh(true));
    // Проверяет актуальность прогноза при возврате в окно.
    window.addEventListener("focus", () => refresh());
    // Проверяет актуальность прогноза при восстановлении связи.
    window.addEventListener("online", () => refresh());
    window.addEventListener("offline", render);
    // Проверяет прогноз, когда вкладка снова видна.
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    let previousDay = cityDay();
    // Обновляет прогноз при смене дня и актуализирует текущий час.
    setInterval(() => {
      const nextDay = cityDay();
      const changed = nextDay !== previousDay;
      previousDay = nextDay;
      if (changed && !document.hidden) refresh();
      else render();
    }, 60000);
    refresh();
  }

  // Настраивает настольный калькулятор и восстанавливает последний результат.
  function initCalculator() {
    const KEY = "infohelper.calculator.v1";
    const SCALE = 10n ** 10n;
    const LIMIT = MAX_MONEY * SCALE;
    const symbols = { add: "+", subtract: "−", multiply: "×", divide: "÷" };
    const keys = byId("calculator-keys");
    let input = "0";
    let left = null;
    let operation = null;
    let waiting = false;
    let finished = false;
    let expression = "";
    let error = "";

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
    function formatted(text) {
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

    // Обновляет экран, текст ошибки и состояние кнопок действий.
    function render() {
      byId("calculator-expression").textContent = operation ? `${formatted(left)} ${symbols[operation]}` : expression;
      byId("calculator-value").textContent = formatted(input);
      byId("calculator-error").textContent = error;
      byId("calculator-error").hidden = !error;
      for (const button of keys.querySelectorAll(".calculator-operation")) {
        button.setAttribute("aria-pressed", String(button.dataset.calc === operation));
      }
    }

    // Сбрасывает состояние вычисления.
    function reset() {
      input = "0";
      left = null;
      operation = null;
      waiting = false;
      finished = false;
      expression = "";
      error = "";
    }

    const stored = load(KEY);
    if (stored && typeof stored === "object") {
      try {
        const result = calculate(stored.left, stored.operation, stored.right);
        if (result === stored.result) {
          input = result;
          expression = completedExpression(numberText(units(stored.left)), stored.operation, numberText(units(stored.right)));
          finished = true;
        }
      } catch {
        // Повреждённый расчёт не мешает начать новый.
      }
    }

    // Обрабатывает нажатие клавиши калькулятора.
    keys.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-calc]");
      if (!button || !keys.contains(button)) return;
      const action = button.dataset.calc;
      error = "";
      try {
        if (action === "clear") {
          reset();
          lastSaved.delete(KEY);
          if (storageAvailable) {
            try { localStorage.removeItem(KEY); } catch { warnAboutStorage(); }
          }
        } else if (Object.hasOwn(symbols, action)) {
          if (operation && !waiting) input = calculate(left, operation, input);
          left = numberText(units(input));
          operation = action;
          waiting = true;
          finished = false;
          expression = "";
        } else if (action === "equals") {
          if (!finished) {
            if (!operation || waiting) throw new Error("Введите число, действие и второе число.");
            const right = numberText(units(input));
            const result = calculate(left, operation, right);
            const calculation = { left, operation, right, result };
            expression = completedExpression(left, operation, right);
            input = result;
            left = null;
            operation = null;
            finished = true;
            save(KEY, calculation);
          }
        } else {
          if (finished) {
            finished = false;
            expression = "";
            if (/^\d$/.test(action) || action === "decimal") input = "0";
          }
          if (waiting) {
            input = "0";
            waiting = false;
          }
          let next = input;
          if (/^\d$/.test(action)) next = input === "0" ? action : input === "-0" ? `-${action}` : input + action;
          else if (action === "decimal" && !input.includes(".")) next += ".";
          else if (action === "sign") next = input.startsWith("-") ? input.slice(1) : `-${input}`;
          else if (action === "backspace") next = input.slice(0, -1).replace(/^-?$/, "0");
          units(next);
          input = next;
        }
      } catch (failure) {
        error = failure.message;
      }
      render();
    });
    render();
  }

  // Восстанавливает заметку и включает её автоматическое сохранение.
  function initNotes() {
    const KEY = "infohelper.notes.v1";
    const input = byId("notes-text");
    const status = byId("notes-status");

    // Показывает результат сохранения заметки.
    function showStatus(saved) {
      status.dataset.state = saved ? "saved" : "error";
      status.textContent = saved ? "Сохранено" : "Не удалось сохранить. Скопируйте текст перед закрытием страницы.";
    }

    let stored;
    try {
      stored = localStorage.getItem(KEY);
    } catch {
      showStatus(false);
    }
    if (stored !== null && stored !== undefined) {
      try {
        const note = JSON.parse(stored);
        if (note && typeof note.text === "string") {
          input.value = note.text;
          showStatus(true);
        }
      } catch {
        // Неверный формат не мешает написать новую заметку.
      }
    }

    // Сохраняет заметку после изменения текста.
    input.addEventListener("input", () => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ text: input.value }));
        showStatus(true);
      } catch {
        showStatus(false);
      }
    });
  }

  // Настраивает календарь, редактор и сохранение записей.
  function initCalendar() {
    const CALENDAR_KEY = "infohelper.calendar.v1";
    const types = new Map([
      ["reminder", "Напоминание"], ["note", "Заметка"], ["deadline", "Дедлайн"],
      ["birthday", "День рождения"], ["event", "Событие"],
    ]);
    const dialog = byId("calendar-dialog");
    const toggle = byId("calendar-toggle");
    const days = byId("calendar-days");
    const form = byId("calendar-entry-form");
    const fields = ["title", "type", "date", "time", "note"];
    const fullDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });
    const monthName = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" });
    let selectedDate = todayKey();
    let editingId = null;
    let submitted = false;

    // Возвращает число дней в месяце с учётом високосного года.
    function daysInMonth(year, month) {
      if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
      return [4, 6, 9, 11].includes(month) ? 30 : 31;
    }

    // Собирает дату в формате, который календарь использует для хранения.
    function dateKey(year, month, day) {
      return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }

    // Возвращает сегодняшнюю дату в местном часовом поясе.
    function todayKey() {
      const date = new Date();
      return dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
    }

    // Проверяет формат и существование календарной даты.
    function isDate(value) {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const [year, month, day] = value.split("-").map(Number);
      return year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
    }

    // Преобразует дату записи в местный полдень для подписей и дней недели.
    function localDate(key) {
      const [year, month, day] = key.split("-").map(Number);
      const date = new Date(0);
      date.setFullYear(year, month - 1, day);
      date.setHours(12, 0, 0, 0);
      return date;
    }

    // Проверяет необязательное время записи в формате ЧЧ:ММ.
    function isTime(value) {
      return typeof value === "string" && (value === "" || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value));
    }

    // Проверяет поля записи и возвращает сообщения для невалидных значений.
    function entryErrors(entry) {
      const title = typeof entry.title === "string" ? entry.title.trim() : "";
      return {
        title: !title ? "Введите название." : title.length > 100 ? "Название — не больше 100 символов." : "",
        type: types.has(entry.type) ? "" : "Выберите тип записи.",
        date: isDate(entry.date) ? "" : "Выберите существующую дату.",
        time: isTime(entry.time) ? "" : "Введите время от 00:00 до 23:59, например 18:00.",
        note: typeof entry.note === "string" && entry.note.length <= 1000 ? "" : "Заметка — не больше 1 000 символов.",
      };
    }

    const stored = load(CALENDAR_KEY);
    const seenIds = new Set();
    let entries = (Array.isArray(stored) ? stored : [])
      // Пропускает только корректные записи с неповторяющимися идентификаторами.
      .filter((entry) => {
        if (!entry || typeof entry.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(entry.id) || seenIds.has(entry.id)) return false;
        if (Object.values(entryErrors(entry)).some(Boolean)) return false;
        seenIds.add(entry.id);
        return true;
      })
      // Оставляет поля календаря и убирает пробелы вокруг названия.
      .map(({ id, title, type, date, time, note }) => ({ id, title: title.trim(), type, date, time, note }));

    // Обновляет сегодняшнюю дату на кнопке календаря.
    function refreshMiniCalendar() {
      const today = localDate(todayKey());
      byId("mini-calendar-month").textContent = new Intl.DateTimeFormat("ru-RU", { month: "short" }).format(today);
      byId("mini-calendar-day").textContent = today.getDate();
      toggle.setAttribute("aria-label", `Открыть календарь. Сегодня ${fullDate.format(today)}`);
    }

    // Подставляет подходящее склонение слова «запись».
    function entryCount(count) {
      const ending = new Intl.PluralRules("ru-RU").select(count);
      return `${count} ${{ one: "запись", few: "записи", many: "записей", other: "записи" }[ending]}`;
    }

    // Строит сетку месяца и отмечает выбранную дату и дни с записями.
    function renderDays() {
      const [year, month] = selectedDate.split("-").map(Number);
      byId("calendar-month").textContent = monthName.format(localDate(dateKey(year, month, 1)));
      byId("calendar-prev").disabled = year === 1 && month === 1;
      byId("calendar-next").disabled = year === 9999 && month === 12;
      const counts = new Map();
      for (const entry of entries) counts.set(entry.date, (counts.get(entry.date) || 0) + 1);
      const fragment = document.createDocumentFragment();
      const offset = (localDate(dateKey(year, month, 1)).getDay() + 6) % 7;
      for (let index = 0; index < offset; index++) {
        const blank = document.createElement("span");
        blank.setAttribute("aria-hidden", "true");
        fragment.append(blank);
      }
      const today = todayKey();
      for (let day = 1; day <= daysInMonth(year, month); day++) {
        const key = dateKey(year, month, day);
        const count = counts.get(key) || 0;
        const button = document.createElement("button");
        button.type = "button";
        button.className = `calendar-day relative min-h-[46px] px-0 py-2 text-body-medium tabular-nums min-w-11 cursor-pointer rounded-md border border-solid font-sans [-webkit-tap-highlight-color:var(--color-transparent)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary disabled:cursor-default disabled:border-outline-variant disabled:bg-surface-container-high disabled:text-on-surface-variant transition-colors duration-150 motion-reduce:transition-none border-transparent bg-surface text-on-surface enabled:hover:bg-primary-container enabled:active:bg-secondary-container aria-[current=date]:border-primary aria-[current=date]:font-bold aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:enabled:hover:bg-on-primary-container aria-pressed:enabled:hover:text-on-primary aria-pressed:enabled:active:bg-primary${count ? " has-entries after:content-[''] after:absolute after:bottom-1 after:left-1/2 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-primary aria-pressed:after:bg-on-primary" : ""}`;
        button.textContent = day;
        button.dataset.date = key;
        button.tabIndex = key === selectedDate ? 0 : -1;
        button.setAttribute("aria-pressed", String(key === selectedDate));
        button.setAttribute("aria-label", `${fullDate.format(localDate(key))}, ${entryCount(count)}`);
        if (key === today) button.setAttribute("aria-current", "date");
        // Открывает выбранный день и сохраняет фокус на его кнопке.
        button.addEventListener("click", () => selectDate(key, true));
        fragment.append(button);
      }
      days.replaceChildren(fragment);
    }

    // Создаёт карточку записи с кнопками редактирования и удаления.
    function createEntryCard(entry) {
      const item = document.createElement("li");
      item.className = "calendar-entry min-w-0 rounded-md border border-solid border-outline-variant bg-surface-container p-4";
      item.dataset.entryId = entry.id;
      const meta = document.createElement("div");
      meta.className = "entry-meta flex flex-wrap items-center justify-between gap-2 text-label-compact text-on-surface-variant";
      const type = document.createElement("span");
      type.className = "entry-type rounded-sm bg-primary-container px-2 py-0 text-on-primary-container data-[type=birthday]:bg-secondary-container data-[type=birthday]:text-on-secondary-container data-[type=deadline]:bg-tertiary-container data-[type=deadline]:text-on-tertiary-container data-[type=note]:bg-surface-variant data-[type=note]:text-on-surface-variant";
      type.dataset.type = entry.type;
      type.textContent = types.get(entry.type);
      meta.append(type);
      if (entry.time) {
        const time = document.createElement("time");
        time.dateTime = `${entry.date}T${entry.time}`;
        time.textContent = entry.time;
        meta.append(time);
      }
      const title = document.createElement("h4");
      title.className = "mt-4 mb-0 text-body-medium font-semibold whitespace-pre-wrap [overflow-wrap:anywhere]";
      title.textContent = entry.title;
      item.append(meta, title);
      if (entry.note) {
        const note = document.createElement("p");
        note.className = "entry-note mt-2 mb-0 text-body-small whitespace-pre-wrap text-on-surface-variant [overflow-wrap:anywhere]";
        note.textContent = entry.note;
        item.append(note);
      }
      const actions = document.createElement("div");
      actions.className = "entry-actions mt-4 flex flex-wrap gap-2";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "quiet-button edit-entry min-h-11 px-4 py-2 text-label font-semibold min-w-11 cursor-pointer rounded-md border border-solid font-sans [-webkit-tap-highlight-color:var(--color-transparent)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary disabled:cursor-default disabled:border-outline-variant disabled:bg-surface-container-high disabled:text-on-surface-variant transition-colors duration-150 motion-reduce:transition-none border-outline-variant bg-surface text-primary enabled:hover:border-primary enabled:hover:bg-primary-container enabled:active:bg-secondary-container";
      edit.textContent = "Изменить";
      edit.setAttribute("aria-label", `Изменить: ${entry.title}`);
      // Открывает редактор выбранной записи.
      edit.addEventListener("click", () => openEditor(entry));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "quiet-button delete-entry min-h-11 px-4 py-2 text-label font-semibold min-w-11 cursor-pointer rounded-md border border-solid font-sans [-webkit-tap-highlight-color:var(--color-transparent)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary disabled:cursor-default disabled:border-outline-variant disabled:bg-surface-container-high disabled:text-on-surface-variant transition-colors duration-150 motion-reduce:transition-none border-outline-variant bg-surface text-error enabled:hover:border-error enabled:hover:bg-error-container enabled:active:bg-surface-container-high focus-visible:outline-error";
      remove.textContent = "Удалить";
      remove.setAttribute("aria-label", `Удалить: ${entry.title}`);
      // Удаляет запись и обновляет список выбранного дня.
      remove.addEventListener("click", () => {
        // Оставляет все записи, кроме удаляемой.
        entries = entries.filter((savedEntry) => savedEntry.id !== entry.id);
        save(CALENDAR_KEY, entries);
        render();
        byId("calendar-status").textContent = storageAvailable ? "Запись удалена." : "Запись удалена в этом окне. Сохранение недоступно.";
        byId("calendar-add").focus();
      });
      actions.append(edit, remove);
      item.append(actions);
      return item;
    }

    // Обновляет календарь и выводит записи выбранного дня по времени.
    function render() {
      refreshMiniCalendar();
      renderDays();
      byId("calendar-selected-date").textContent = fullDate.format(localDate(selectedDate));
      // Отбирает записи на выбранную дату.
      const selectedEntries = entries.filter((entry) => entry.date === selectedDate)
        // Ставит записи без времени после записей с временем.
        .sort((firstEntry, secondEntry) => (firstEntry.time || "99:99").localeCompare(secondEntry.time || "99:99"));
      byId("calendar-count").textContent = entryCount(selectedEntries.length);
      byId("calendar-empty").hidden = selectedEntries.length > 0;
      byId("calendar-entries").replaceChildren(...selectedEntries.map(createEntryCard));
    }

    // Скрывает сообщения об ошибках у полей редактора.
    function clearErrors() {
      for (const field of fields) {
        showFieldError(byId(`entry-${field}`), `entry-${field}-error`, "", false);
      }
    }

    // Закрывает редактор и возвращает список записей.
    function closeEditor() {
      form.hidden = true;
      byId("calendar-list-view").hidden = false;
      byId("calendar-add").hidden = false;
      editingId = null;
      submitted = false;
      form.reset();
      clearErrors();
    }

    // Переключает календарь на указанную дату.
    function selectDate(key, focusDay = false) {
      if (!isDate(key)) return;
      selectedDate = key;
      closeEditor();
      render();
      if (focusDay) days.querySelector(`[data-date="${selectedDate}"]`).focus();
    }

    // Открывает форму новой или существующей записи.
    function openEditor(entry = null) {
      form.reset();
      clearErrors();
      submitted = false;
      editingId = entry ? entry.id : null;
      byId("entry-form-heading").textContent = entry ? "Изменить запись" : "Новая запись";
      for (const field of fields) {
        byId(`entry-${field}`).value = entry ? entry[field] : field === "date" ? selectedDate : field === "type" ? "reminder" : "";
      }
      byId("calendar-list-view").hidden = true;
      byId("calendar-add").hidden = true;
      form.hidden = false;
      byId("entry-title").focus();
    }

    // Читает значения полей редактора.
    function readForm() {
      // Связывает имя каждого поля с его текущим значением.
      return Object.fromEntries(fields.map((field) => [field, byId(`entry-${field}`).value]));
    }

    // Показывает ошибки полей и возвращает имя первого поля с ошибкой.
    function showEntryErrors(entry) {
      const errors = entryErrors(entry);
      for (const field of fields) {
        showFieldError(byId(`entry-${field}`), `entry-${field}-error`, errors[field], true);
      }
      // Находит первое поле, для которого есть сообщение об ошибке.
      return fields.find((field) => errors[field]);
    }

    // Переключает месяц, сохраняя номер дня, если он существует.
    function moveMonth(step) {
      const [selectedYear, selectedMonth, day] = selectedDate.split("-").map(Number);
      let year = selectedYear;
      let month = selectedMonth + step;
      if (month === 0) { year--; month = 12; }
      if (month === 13) { year++; month = 1; }
      if (year < 1 || year > 9999) return;
      selectDate(dateKey(year, month, Math.min(day, daysInMonth(year, month))));
    }

    // Открывает диалог календаря и переводит фокус на кнопку закрытия.
    toggle.addEventListener("click", () => {
      closeEditor();
      render();
      byId("calendar-status").textContent = "Выберите день, чтобы посмотреть записи.";
      dialog.showModal();
      toggle.setAttribute("aria-expanded", "true");
      document.body.classList.add("calendar-open");
      byId("calendar-close").focus();
    });
    // Закрывает диалог календаря по кнопке.
    byId("calendar-close").addEventListener("click", () => dialog.close());
    // После закрытия календаря возвращает фокус на кнопку открытия.
    dialog.addEventListener("close", () => {
      closeEditor();
      toggle.setAttribute("aria-expanded", "false");
      document.body.classList.remove("calendar-open");
      toggle.focus();
    });
    // Удерживает фокус в открытом календаре при навигации клавишей Tab.
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const focusable = [...dialog.querySelectorAll("button:not(:disabled), input, select, textarea, [tabindex='0']")]
        // Оставляет видимые элементы, доступные с клавиатуры.
        .filter((element) => element.tabIndex >= 0 && element.getClientRects().length);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    // Открывает предыдущий месяц.
    byId("calendar-prev").addEventListener("click", () => moveMonth(-1));
    // Открывает следующий месяц.
    byId("calendar-next").addEventListener("click", () => moveMonth(1));
    // Возвращает календарь к сегодняшней дате.
    byId("calendar-today").addEventListener("click", () => selectDate(todayKey(), true));
    // Перемещает выбор по сетке дней клавишами со стрелками.
    days.addEventListener("keydown", (event) => {
      const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (!Object.hasOwn(steps, event.key)) return;
      event.preventDefault();
      const date = localDate(selectedDate);
      date.setDate(date.getDate() + steps[event.key]);
      const key = dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
      if (isDate(key)) selectDate(key, true);
    });
    // Открывает форму для новой записи.
    byId("calendar-add").addEventListener("click", () => openEditor());
    // Закрывает форму и возвращает фокус на кнопку добавления.
    byId("calendar-cancel").addEventListener("click", () => { closeEditor(); byId("calendar-add").focus(); });
    // Уточняет ошибки при вводе после первой попытки сохранения.
    form.addEventListener("input", () => { if (submitted) showEntryErrors(readForm()); });
    // Проверяет запись и сохраняет её, если все поля корректны.
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submitted = true;
      const entry = readForm();
      const invalidField = showEntryErrors(entry);
      if (invalidField) {
        byId(`entry-${invalidField}`).focus();
      } else {
        entry.title = entry.title.trim();
        entry.id = editingId || (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
        // Находит место записи, если она уже сохранена.
        const index = entries.findIndex((savedEntry) => savedEntry.id === entry.id);
        if (index === -1) entries.push(entry);
        else entries[index] = entry;
        save(CALENDAR_KEY, entries);
        selectDate(entry.date);
        byId("calendar-status").textContent = storageAvailable ? "Запись сохранена." : "Запись доступна в этом окне. Сохранение недоступно.";
        byId("calendar-entries").querySelector(`[data-entry-id="${entry.id}"] .edit-entry`).focus();
      }
    });
    window.addEventListener("focus", refreshMiniCalendar);
    // Обновляет дату на кнопке календаря при возврате во вкладку.
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshMiniCalendar(); });
    refreshMiniCalendar();
  }

  // Настраивает выбор инструмента и внешний график котировок.
  function initStocks() {
    const company = byId("stocks-company");
    const refresh = byId("stocks-refresh");
    const chart = byId("stocks-chart");
    const status = byId("stocks-status");
    const instruments = new Map([
      ["nasdaq-aapl", { id: "6408", path: "apple-computer-inc", currency: "USD" }],
      ["nasdaq-msft", { id: "252", path: "microsoft-corp", currency: "USD" }],
      ["kase-hsbk", { id: "993133", path: "halyk-bank-ao", currency: "KZT" }],
      ["kase-kzap", { id: "1170107", path: "nak-kazatomprom-ao", currency: "KZT" }],
      ["szse-002594", { id: "944073", path: "byd-a", currency: "CNY" }],
      ["szse-300750", { id: "1088093", path: "amperex-tech-a", currency: "CNY" }],
      ["hkex-0700", { id: "102047", path: "tencent-holdings-hk", currency: "HKD" }],
      ["hkex-9988", { id: "1155537", path: "alibaba-group-holding-hk", currency: "HKD" }],
    ]);
    let activeFrame = null;
    let timer;
    let resizeTimer;
    let frameWidth = 0;

    // Обновляет график и статус для выбранного инструмента.
    function render() {
      clearTimeout(timer);
      clearTimeout(resizeTimer);
      activeFrame = null;
      chart.replaceChildren();
      chart.hidden = true;
      refresh.disabled = true;
      const option = company.selectedOptions[0];
      const instrument = instruments.get(company.value);
      byId("stocks-empty").hidden = false;
      byId("stocks-source").hidden = !instrument;
      if (!instrument) {
        byId("stocks-source-link").removeAttribute("href");
        byId("stocks-empty-title").textContent = "Выберите компанию";
        byId("stocks-empty-description").textContent = "График Investing.com откроется здесь";
        status.textContent = "Выберите компанию для просмотра графика.";
        return;
      }
      const description = `${option.textContent} · ${instrument.currency}`;
      byId("stocks-source-link").href = `https://ru.investing.com/equities/${instrument.path}-chart`;
      if (!navigator.onLine) {
        byId("stocks-empty-title").textContent = "Нет подключения к интернету";
        byId("stocks-empty-description").textContent = "Подключитесь к сети и нажмите «Обновить».";
        status.textContent = `${description}. График недоступен без сети.`;
        return;
      }
      // Виджету нужна ширина в пикселях: процент оставляет у него стандартную ширину.
      chart.hidden = false;
      frameWidth = Math.max(1, Math.floor(chart.clientWidth));
      const url = new URL("https://ssltvc.investing.com/");
      url.search = new URLSearchParams({
        pair_ID: instrument.id,
        height: "480",
        width: String(frameWidth),
        interval: "86400",
        plotStyle: "line",
        domain_ID: "7",
        lang_ID: "7",
        timezone_ID: "8",
      }).toString();
      const frame = document.createElement("iframe");
      frame.title = `График ${description}. Период выбирается внутри графика.`;
      // Дополнительная высота оставляет место для подписи поставщика под графиком.
      frame.className = "block h-[512px] w-full min-w-0 border-0 bg-surface";
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
      frame.setAttribute("referrerpolicy", "no-referrer");
      frame.setAttribute("aria-describedby", "stocks-help");
      // Обновляет статус после загрузки iframe.
      frame.addEventListener("load", () => {
        if (activeFrame !== frame) return;
        clearTimeout(timer);
        refresh.disabled = false;
        // load срабатывает и для HTTP-ошибки: наличие котировок внутри чужого iframe не проверяем.
        status.textContent = `${description}. Если график не появился, откройте Investing.com по ссылке ниже.`;
      });
      // Показывает ошибку, если iframe не удалось открыть.
      frame.addEventListener("error", () => {
        if (activeFrame !== frame) return;
        clearTimeout(timer);
        refresh.disabled = false;
        status.textContent = `${description}. Не удалось открыть график. Повторите загрузку или откройте источник.`;
      });
      activeFrame = frame;
      frame.src = url.href;
      byId("stocks-empty").hidden = true;
      chart.hidden = false;
      status.textContent = `${description}. Открываем график…`;
      chart.replaceChildren(frame);
      // Разрешает повторить загрузку при долгом ожидании.
      timer = setTimeout(() => {
        if (activeFrame !== frame) return;
        refresh.disabled = false;
        status.textContent = `${description}. Загрузка занимает больше обычного. Можно повторить или открыть источник.`;
      }, 10000);
    }

    company.addEventListener("change", render);
    refresh.addEventListener("click", render);
    // Подстраивает график под новую ширину после изменения размера окна.
    const resizeChart = () => {
      clearTimeout(resizeTimer);
      const width = Math.floor(chart.clientWidth);
      if (!activeFrame || !width || width === frameWidth) return;
      // Перезагружает график, если ширина после паузы всё ещё изменилась.
      resizeTimer = setTimeout(() => {
        if (activeFrame && Math.floor(chart.clientWidth) !== frameWidth) render();
      }, 250);
    };
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(resizeChart).observe(chart);
    } else {
      window.addEventListener("resize", resizeChart);
    }
    window.addEventListener("offline", render);
    // Предлагает обновить график после восстановления связи.
    window.addEventListener("online", () => {
      if (instruments.has(company.value)) {
        refresh.disabled = false;
        status.textContent = "Подключение восстановлено. Нажмите «Обновить», чтобы открыть график.";
      }
    });
    render();
  }

  // Проверяет обязательное имя, его длину и допустимые символы.
  function getFeedbackNameError(value) {
    const name = value.trim();
    if (name === "") {
      return "Введите имя и фамилию.";
    }
    if ([...name].length > 100) {
      return "Имя и фамилия должны быть не длиннее 100 символов.";
    }
    if (!/^\p{L}+(?:-\p{L}+)*(?: \p{L}+(?:-\p{L}+)*)+$/u.test(name)) {
      return "Введите имя и фамилию буквами через пробел. Дефис допустим между буквами.";
    }
    return "";
  }

  // Проверяет пробелы, длину и формат необязательного E-mail.
  function getFeedbackEmailError(value) {
    const email = value.trim();
    if (value !== email || /\s/u.test(email)) {
      return "Введите E-mail без пробелов.";
    }
    if (email === "") {
      return "";
    }
    if (email.length > 254) {
      return "E-mail должен содержать не более 254 символов.";
    }

    const parts = email.split("@");
    const [localPart, domain] = parts;
    if (parts.length !== 2 || !localPart || !domain) {
      return "Введите E-mail в формате name@example.com.";
    }

    const localSegmentPattern = /^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+$/i;
    // Проверяет символы до @ и пустые части между точками.
    const invalidLocalPart = localPart.split(".").some((segment) => !localSegmentPattern.test(segment));
    if (invalidLocalPart) {
      return "Проверьте символы и точки в части E-mail до @.";
    }

    const domainParts = domain.split(".");
    const domainPartPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
    // Проверяет символы и длину каждой части домена.
    const invalidDomain = domainParts.some((part) => !domainPartPattern.test(part));
    if (domainParts.length < 2 || invalidDomain) {
      return "Введите домен после @, например example.com.";
    }
    return "";
  }

  // Расставляет скобки и пробелы по мере ввода цифр телефона.
  function formatFeedbackPhone(digits) {
    if (digits === "") return "";
    const country = `+${digits[0]}`;
    if (digits.length === 1) return country;
    const area = `(${digits.slice(1, 4)}`;
    if (digits.length <= 4) return `${country} ${area}`;
    return [country, `${area})`, digits.slice(4, 7), digits.slice(7, 9), digits.slice(9, 11)]
      .filter(Boolean)
      .join(" ");
  }

  // Обновляет маску и сохраняет цифры справа от курсора при правке номера.
  function updateFeedbackPhoneInput(input) {
    const { value, selectionStart } = input;
    const digitsAfterCaret = value.slice(selectionStart).replace(/\D/g, "").slice(0, 11);
    const digitsBeforeCaret = value.slice(0, selectionStart).replace(/\D/g, "")
      .slice(0, 11 - digitsAfterCaret.length);
    const formatted = formatFeedbackPhone(digitsBeforeCaret + digitsAfterCaret);
    if (formatted !== value) {
      input.value = formatted;
      const caret = formatFeedbackPhone(digitsBeforeCaret).length;
      input.setSelectionRange(caret, caret);
    }
  }

  // При Backspace или Delete удаляет соседнюю цифру вместе с разделителем маски.
  function deleteFeedbackPhoneDigit(event) {
    const input = event.currentTarget;
    const { value, selectionStart, selectionEnd } = input;
    if (selectionStart !== selectionEnd || !event.cancelable) return;

    let start = selectionStart;
    let end = selectionStart;
    if (event.inputType === "deleteContentBackward") {
      const digit = value.slice(0, start).search(/\d\D+$/);
      if (digit !== -1) start = digit;
    } else if (event.inputType === "deleteContentForward") {
      const next = value.slice(end);
      if (/^\D+\d/.test(next)) end += next.search(/\d/) + 1;
    }
    if (start !== end) {
      event.preventDefault();
      input.setRangeText("", start, end, "start");
      updateFeedbackPhoneInput(input);
    }
  }

  // Проверяет первую цифру и полноту необязательного номера телефона.
  function getFeedbackPhoneError(value) {
    const phone = value.trim();
    if (phone === "") return "";
    if (!phone.startsWith("+7")) return "Введите 7 первой цифрой номера.";
    if (!/^\+7 \(\d{3}\) \d{3} \d{2} \d{2}$/.test(phone)) {
      return "Введите 11 цифр номера телефона.";
    }
    return "";
  }

  // Проверяет длину сообщения с учётом пробелов и переносов строк.
  function getFeedbackMessageError(value) {
    if ([...value].length > 300) {
      return "Введите не более 300 символов.";
    }
    return "";
  }

  // Настраивает локальную проверку формы обратной связи.
  function initFeedback() {
    const form = byId("feedback-form");
    const nameInput = byId("feedback-name");
    const emailInput = byId("feedback-email");
    const phoneInput = byId("feedback-phone");
    const messageInput = byId("feedback-message");
    const status = byId("feedback-status");
    const emailErrorId = "feedback-email-error";
    const fields = [
      [nameInput, "feedback-name-error", getFeedbackNameError],
      [emailInput, emailErrorId, getFeedbackEmailError],
      [phoneInput, "feedback-phone-error", getFeedbackPhoneError],
      [messageInput, "feedback-message-error", getFeedbackMessageError],
    ];

    phoneInput.addEventListener("beforeinput", deleteFeedbackPhoneDigit);
    // Форматирует номер после ввода, вставки или удаления.
    phoneInput.addEventListener("input", () => { updateFeedbackPhoneInput(phoneInput); });

    // Убирает сообщение, когда формат e-mail исправлен или поле очищено.
    emailInput.addEventListener("input", () => {
      if (getFeedbackEmailError(emailInput.value) === "") {
        showFieldError(emailInput, emailErrorId, "", false);
      }
    });

    // Проверяет поля и показывает ошибку или подтверждение отправки.
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      let firstInvalidInput = null;
      for (const [input, errorId, getError] of fields) {
        const error = getError(input.value);
        showFieldError(input, errorId, error, true);
        if (error && firstInvalidInput === null) firstInvalidInput = input;
      }
      if (firstInvalidInput !== null) {
        status.textContent = "";
        firstInvalidInput.focus({ preventScroll: true });
        firstInvalidInput.parentElement.scrollIntoView({ block: "nearest" });
      } else {
        form.reset();
        status.textContent = "Спасибо, сообщение получено";
      }
    });
  }

  renderConverter(false);
  refreshRates();
  renderDiscount();
  initCalculator();
  initNotes();
  initCalendar();
  initFeedback();
  initStocks();
  initWeather();
})();
