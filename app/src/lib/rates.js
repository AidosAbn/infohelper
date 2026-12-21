import { parseDecimal } from './money'

const bankDate = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", year: "numeric",
});

// Принимает только полную пару курсов с действительной датой не позднее сегодняшней.
export function readBankRates(record) {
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
export async function fetchBankRates() {
  if (!navigator.onLine) throw new Error("Нет связи");
  const response = await fetch("/api/rates", {
    credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
    cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Курсы недоступны");
  return parseBankRates(await response.text());
}
