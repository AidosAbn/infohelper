const ZONE = "Asia/Almaty";
const TTL = 30 * 60 * 1000;
export const endpoint = new URL("https://api.open-meteo.com/v1/forecast");
endpoint.search = new URLSearchParams({
  latitude: "43.25", longitude: "76.95", timezone: ZONE, forecast_days: "7", wind_speed_unit: "ms",
  current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m",
  hourly: "temperature_2m,weather_code,precipitation_probability",
  daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
});

const cityDate = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
export const cityHour = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hourCycle: "h23" });
export const dateLabel = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", day: "numeric", month: "long" });
export const dayLabel = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
export const updatedLabel = new Intl.DateTimeFormat("ru-RU", { timeZone: ZONE, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
export const decimal = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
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

// Возвращает дату по времени Алматы.
export function cityDay(time = Date.now()) {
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
export function decode(data) {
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
export function temperature(value) {
  if (value === null) return "Нет данных";
  const rounded = Math.round(value) || 0;
  return `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${Math.abs(rounded)} °C`;
}

// Форматирует вероятность осадков в процентах.
export function rain(value) {
  return value === null ? "Нет данных" : `${Math.round(value)}%`;
}


export function condition(code) {
  return conditions.get(code)?.[0] ?? 'Нет данных'
}

export function readForecast(saved) {
  if (!saved || !Number.isFinite(saved.fetchedAt) || saved.fetchedAt <= 0 || saved.fetchedAt > Date.now() + 60000) return null
  try {
    const forecast = decode(saved.data)
    if (forecast.days[0].date === cityDay(saved.fetchedAt)) return { ...forecast, fetchedAt: saved.fetchedAt }
  } catch {
    // Повреждённая копия не мешает получить новый прогноз.
  }
  return null
}

export function fresh(forecast, now = Date.now()) {
  return forecast && forecast.hours.length === 7 * 24 &&
    now - forecast.fetchedAt < TTL && forecast.days[0].date === cityDay(now)
}
