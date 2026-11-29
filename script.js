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
    byId("calendar-storage-warning").hidden = false;
    byId("calculator-storage-warning").hidden = false;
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

    // Фиксированная точность позволяет складывать и округлять дроби без погрешности Number.
    function units(text) {
      if (typeof text !== "string" || !/^-?\d{1,16}(?:\.\d{0,10})?$/.test(text)) {
        throw new Error("Не больше 16 цифр до запятой и 10 после неё.");
      }
      const [whole, fraction = ""] = text.replace(/^-/, "").split(".");
      const value = BigInt(whole + fraction.padEnd(10, "0"));
      if (value > LIMIT) throw new Error("Слишком большое число. Уменьшите значение.");
      return text.startsWith("-") ? -value : value;
    }

    function numberText(value) {
      const absolute = value < 0n ? -value : value;
      const fraction = (absolute % SCALE).toString().padStart(10, "0").replace(/0+$/, "");
      return `${value < 0n ? "-" : ""}${absolute / SCALE}${fraction ? `.${fraction}` : ""}`;
    }

    function formatted(text) {
      const [whole, fraction] = text.replace(/^-/, "").split(".");
      return `${text.startsWith("-") ? "−" : ""}${groupDigits(whole)}${fraction !== undefined ? `,${fraction}` : ""}`;
    }

    function rounded(numerator, denominator) {
      const negative = (numerator < 0n) !== (denominator < 0n);
      const result = roundFraction(numerator < 0n ? -numerator : numerator, denominator < 0n ? -denominator : denominator);
      return negative ? -result : result;
    }

    function calculate(first, action, second) {
      const a = units(first);
      const b = units(second);
      if (!Object.hasOwn(symbols, action)) throw new Error("Выберите действие.");
      if (action === "divide" && b === 0n) throw new Error("На ноль делить нельзя");
      const value = action === "add" ? a + b : action === "subtract" ? a - b
        : action === "multiply" ? rounded(a * b, SCALE) : rounded(a * SCALE, b);
      if (value > LIMIT || value < -LIMIT) throw new Error("Слишком большой результат. Уменьшите числа.");
      return numberText(value);
    }

    function completedExpression(first, action, second) {
      return `${formatted(first)} ${symbols[action]} ${formatted(second)} =`;
    }

    function render() {
      byId("calculator-expression").textContent = operation ? `${formatted(left)} ${symbols[operation]}` : expression;
      byId("calculator-value").textContent = formatted(input);
      byId("calculator-error").textContent = error;
      byId("calculator-error").hidden = !error;
      for (const button of keys.querySelectorAll(".calculator-operation")) {
        button.setAttribute("aria-pressed", String(button.dataset.calc === operation));
      }
    }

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

  function initNotes() {
    const KEY = "infohelper.notes.v1";
    const input = byId("notes-text");
    const status = byId("notes-status");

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

    input.addEventListener("input", () => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ text: input.value }));
        showStatus(true);
      } catch {
        showStatus(false);
      }
    });
  }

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

    function daysInMonth(year, month) {
      if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
      return [4, 6, 9, 11].includes(month) ? 30 : 31;
    }

    function dateKey(year, month, day) {
      return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }

    function todayKey() {
      const date = new Date();
      return dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
    }

    function isDate(value) {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const [year, month, day] = value.split("-").map(Number);
      return year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
    }

    // Полдень местного времени нужен только для подписей и дней недели, не для хранения.
    function localDate(key) {
      const [year, month, day] = key.split("-").map(Number);
      const date = new Date(0);
      date.setFullYear(year, month - 1, day);
      date.setHours(12, 0, 0, 0);
      return date;
    }

    function isTime(value) {
      return typeof value === "string" && (value === "" || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value));
    }

    function entryErrors(entry) {
      return {
        title: typeof entry.title !== "string" || !entry.title.trim() ? "Введите название." : entry.title.trim().length > 100 ? "Название — не больше 100 символов." : "",
        type: types.has(entry.type) ? "" : "Выберите тип записи.",
        date: isDate(entry.date) ? "" : "Выберите существующую дату.",
        time: isTime(entry.time) ? "" : "Введите время от 00:00 до 23:59, например 18:00.",
        note: typeof entry.note === "string" && entry.note.length <= 1000 ? "" : "Заметка — не больше 1 000 символов.",
      };
    }

    const stored = load(CALENDAR_KEY);
    const seenIds = new Set();
    let entries = (Array.isArray(stored) ? stored : []).filter((entry) => {
      if (!entry || typeof entry.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(entry.id) || seenIds.has(entry.id)) return false;
      if (Object.values(entryErrors(entry)).some(Boolean)) return false;
      seenIds.add(entry.id);
      return true;
    }).map(({ id, title, type, date, time, note }) => ({ id, title: title.trim(), type, date, time, note }));

    function refreshMiniCalendar() {
      const today = localDate(todayKey());
      byId("mini-calendar-month").textContent = new Intl.DateTimeFormat("ru-RU", { month: "short" }).format(today);
      byId("mini-calendar-day").textContent = today.getDate();
      toggle.setAttribute("aria-label", `Открыть календарь. Сегодня ${fullDate.format(today)}`);
    }

    function entryCount(count) {
      const ending = new Intl.PluralRules("ru-RU").select(count);
      return `${count} ${{ one: "запись", few: "записи", many: "записей", other: "записи" }[ending]}`;
    }

    function renderDays() {
      const [year, month] = selectedDate.split("-").map(Number);
      byId("calendar-month").textContent = monthName.format(localDate(dateKey(year, month, 1)));
      byId("calendar-prev").disabled = year === 1 && month === 1;
      byId("calendar-next").disabled = year === 9999 && month === 12;
      const counts = new Map();
      entries.forEach((entry) => counts.set(entry.date, (counts.get(entry.date) || 0) + 1));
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
        button.className = `calendar-day${count ? " has-entries" : ""}`;
        button.textContent = day;
        button.dataset.date = key;
        button.tabIndex = key === selectedDate ? 0 : -1;
        button.setAttribute("aria-pressed", String(key === selectedDate));
        button.setAttribute("aria-label", `${fullDate.format(localDate(key))}, ${entryCount(count)}`);
        if (key === today) button.setAttribute("aria-current", "date");
        button.addEventListener("click", () => selectDate(key, true));
        fragment.append(button);
      }
      days.replaceChildren(fragment);
    }

    function createEntryCard(entry) {
      const item = document.createElement("li");
      item.className = "calendar-entry";
      item.dataset.entryId = entry.id;
      const meta = document.createElement("div");
      meta.className = "entry-meta";
      const type = document.createElement("span");
      type.className = "entry-type";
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
      title.textContent = entry.title;
      item.append(meta, title);
      if (entry.note) {
        const note = document.createElement("p");
        note.className = "entry-note";
        note.textContent = entry.note;
        item.append(note);
      }
      const actions = document.createElement("div");
      actions.className = "entry-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "quiet-button edit-entry";
      edit.textContent = "Изменить";
      edit.setAttribute("aria-label", `Изменить: ${entry.title}`);
      edit.addEventListener("click", () => openEditor(entry));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "quiet-button delete-entry";
      remove.textContent = "Удалить";
      remove.setAttribute("aria-label", `Удалить: ${entry.title}`);
      remove.addEventListener("click", () => {
        entries = entries.filter((value) => value.id !== entry.id);
        save(CALENDAR_KEY, entries);
        render();
        byId("calendar-status").textContent = storageAvailable ? "Запись удалена." : "Запись удалена в этом окне. Сохранение недоступно.";
        byId("calendar-add").focus();
      });
      actions.append(edit, remove);
      item.append(actions);
      return item;
    }

    function render() {
      refreshMiniCalendar();
      renderDays();
      byId("calendar-selected-date").textContent = fullDate.format(localDate(selectedDate));
      const selectedEntries = entries.filter((entry) => entry.date === selectedDate)
        .sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
      byId("calendar-count").textContent = entryCount(selectedEntries.length);
      byId("calendar-empty").hidden = selectedEntries.length > 0;
      byId("calendar-entries").replaceChildren(...selectedEntries.map(createEntryCard));
    }

    function clearErrors() {
      fields.forEach((field) => showFieldError(byId(`entry-${field}`), `entry-${field}-error`, "", false));
    }

    function closeEditor() {
      form.hidden = true;
      byId("calendar-list-view").hidden = false;
      byId("calendar-add").hidden = false;
      editingId = null;
      submitted = false;
      form.reset();
      clearErrors();
    }

    function selectDate(key, focusDay = false) {
      if (!isDate(key)) return;
      selectedDate = key;
      closeEditor();
      render();
      if (focusDay) days.querySelector(`[data-date="${selectedDate}"]`).focus();
    }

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

    function readForm() {
      return Object.fromEntries(fields.map((field) => [field, byId(`entry-${field}`).value]));
    }

    function showEntryErrors(entry) {
      const errors = entryErrors(entry);
      fields.forEach((field) => showFieldError(byId(`entry-${field}`), `entry-${field}-error`, errors[field], true));
      return fields.find((field) => errors[field]);
    }

    function moveMonth(step) {
      let [year, month, day] = selectedDate.split("-").map(Number);
      month += step;
      if (month === 0) { year--; month = 12; }
      if (month === 13) { year++; month = 1; }
      if (year < 1 || year > 9999) return;
      selectDate(dateKey(year, month, Math.min(day, daysInMonth(year, month))));
    }

    toggle.addEventListener("click", () => {
      closeEditor();
      render();
      byId("calendar-status").textContent = "Выберите день, чтобы посмотреть записи.";
      dialog.showModal();
      toggle.setAttribute("aria-expanded", "true");
      document.body.classList.add("calendar-open");
      byId("calendar-close").focus();
    });
    byId("calendar-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      closeEditor();
      toggle.setAttribute("aria-expanded", "false");
      document.body.classList.remove("calendar-open");
      toggle.focus();
    });
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const focusable = [...dialog.querySelectorAll("button:not(:disabled), input, select, textarea, [tabindex='0']")]
        .filter((element) => element.tabIndex >= 0 && element.getClientRects().length);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    byId("calendar-prev").addEventListener("click", () => moveMonth(-1));
    byId("calendar-next").addEventListener("click", () => moveMonth(1));
    byId("calendar-today").addEventListener("click", () => selectDate(todayKey(), true));
    days.addEventListener("keydown", (event) => {
      const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (!Object.hasOwn(steps, event.key)) return;
      event.preventDefault();
      const date = localDate(selectedDate);
      date.setDate(date.getDate() + steps[event.key]);
      const key = dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
      if (isDate(key)) selectDate(key, true);
    });
    byId("calendar-add").addEventListener("click", () => openEditor());
    byId("calendar-cancel").addEventListener("click", () => { closeEditor(); byId("calendar-add").focus(); });
    form.addEventListener("input", () => { if (submitted) showEntryErrors(readForm()); });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submitted = true;
      const entry = readForm();
      const invalidField = showEntryErrors(entry);
      if (invalidField) { byId(`entry-${invalidField}`).focus(); return; }
      entry.title = entry.title.trim();
      entry.id = editingId || (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
      const index = entries.findIndex((value) => value.id === entry.id);
      if (index === -1) entries.push(entry);
      else entries[index] = entry;
      save(CALENDAR_KEY, entries);
      selectDate(entry.date);
      byId("calendar-status").textContent = storageAvailable ? "Запись сохранена." : "Запись доступна в этом окне. Сохранение недоступно.";
      byId("calendar-entries").querySelector(`[data-entry-id="${entry.id}"] .edit-entry`).focus();
    });
    window.addEventListener("focus", refreshMiniCalendar);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshMiniCalendar(); });
    refreshMiniCalendar();
  }

  renderConverter();
  renderDiscount();
  initCalculator();
  initNotes();
  initCalendar();
})();
