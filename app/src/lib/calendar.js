export const types = new Map([
  ["reminder", "Напоминание"], ["note", "Заметка"], ["deadline", "Дедлайн"],
  ["birthday", "День рождения"], ["event", "Событие"],
]);
export const fullDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });
export const monthName = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" });

// Возвращает число дней в месяце с учётом високосного года.
export function daysInMonth(year, month) {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

// Собирает дату в формате, который календарь использует для хранения.
export function dateKey(year, month, day) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Возвращает сегодняшнюю дату в местном часовом поясе.
export function todayKey() {
  const date = new Date();
  return dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

// Проверяет формат и существование календарной даты.
export function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  return year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

// Преобразует дату записи в местный полдень для подписей и дней недели.
export function localDate(key) {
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
export function entryErrors(entry) {
  const title = typeof entry.title === "string" ? entry.title.trim() : "";
  return {
    title: !title ? "Введите название." : title.length > 100 ? "Название — не больше 100 символов." : "",
    type: types.has(entry.type) ? "" : "Выберите тип записи.",
    date: isDate(entry.date) ? "" : "Выберите существующую дату.",
    time: isTime(entry.time) ? "" : "Введите время от 00:00 до 23:59, например 18:00.",
    note: typeof entry.note === "string" && entry.note.length <= 1000 ? "" : "Заметка — не больше 1 000 символов.",
  };
}

export function readEntries(stored) {
  const seenIds = new Set();
  return (Array.isArray(stored) ? stored : [])
    // Пропускает только корректные записи с неповторяющимися идентификаторами.
    .filter((entry) => {
      if (!entry || typeof entry.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(entry.id) || seenIds.has(entry.id)) return false;
      if (Object.values(entryErrors(entry)).some(Boolean)) return false;
      seenIds.add(entry.id);
      return true;
    })
    // Оставляет поля календаря и убирает пробелы вокруг названия.
    .map(({ id, title, type, date, time, note }) => ({ id, title: title.trim(), type, date, time, note }));
}

// Подставляет подходящее склонение слова «запись».
export function entryCount(count) {
  const ending = new Intl.PluralRules("ru-RU").select(count);
  return `${count} ${{ one: "запись", few: "записи", many: "записей", other: "записи" }[ending]}`;
}

// Переключает месяц, сохраняя номер дня, если он существует.
export function moveMonth(selectedDate, step) {
  const [selectedYear, selectedMonth, day] = selectedDate.split("-").map(Number);
  let year = selectedYear;
  let month = selectedMonth + step;
  if (month === 0) { year--; month = 12; }
  if (month === 13) { year++; month = 1; }
  if (year < 1 || year > 9999) return;
  return dateKey(year, month, Math.min(day, daysInMonth(year, month)));
}
