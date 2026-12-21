// Проверяет обязательное имя, его длину и допустимые символы.
export function getFeedbackNameError(value) {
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
export function getFeedbackEmailError(value) {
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

  const localSegmentPattern = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+$/i;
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

// Сохраняет цифры справа от курсора при вставке в середину номера.
export function maskPhone(value, selectionStart) {
  const digitsAfterCaret = value.slice(selectionStart).replace(/\D/g, "").slice(0, 11);
  const digitsBeforeCaret = value.slice(0, selectionStart).replace(/\D/g, "")
    .slice(0, 11 - digitsAfterCaret.length);
  const formatted = formatFeedbackPhone(digitsBeforeCaret + digitsAfterCaret);
  return { value: formatted, caret: formatFeedbackPhone(digitsBeforeCaret).length }
}

// При Backspace или Delete удаляет соседнюю цифру вместе с разделителем маски.
export function deleteFeedbackPhoneDigit(event, update) {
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
    event.preventDefault()
    update(value.slice(0, start) + value.slice(end), start)
  }
}

// Проверяет первую цифру и полноту необязательного номера телефона.
export function getFeedbackPhoneError(value) {
  const phone = value.trim();
  if (phone === "") return "";
  if (!phone.startsWith("+7")) return "Введите 7 первой цифрой номера.";
  if (!/^\+7 \(\d{3}\) \d{3} \d{2} \d{2}$/.test(phone)) {
    return "Введите 11 цифр номера телефона.";
  }
  return "";
}

// Проверяет длину сообщения с учётом пробелов и переносов строк.
export function getFeedbackMessageError(value) {
  if ([...value].length > 300) {
    return "Введите не более 300 символов.";
  }
  return "";
}
