import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function normalizeText(text: string): string {
  return (text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export const MONTH_OPTIONS = [
  { value: 1, label: "Jan" },
  { value: 2, label: "Fev" },
  { value: 3, label: "Mar" },
  { value: 4, label: "Abr" },
  { value: 5, label: "Mai" },
  { value: 6, label: "Jun" },
  { value: 7, label: "Jul" },
  { value: 8, label: "Ago" },
  { value: 9, label: "Set" },
  { value: 10, label: "Out" },
  { value: 11, label: "Nov" },
  { value: 12, label: "Dez" },
];

export const PLAN_TYPES = [
  "Mensal",
  "Bimestral",
  "Trimestral",
  "Quadrimestral",
  "Semestral",
  "Anual",
] as const;

export function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  });
}

export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Safely evaluates a basic arithmetic expression (+, -, *, /, parentheses)
 * without using eval or Function, returning a number rounded to 2 decimals.
 */
export function evaluateMathExpression(input: string): number | null {
  const sanitized = input.replace(/,/g, ".").replace(/\s+/g, "");
  if (!sanitized || !/^[0-9.+\-*/()]+$/.test(sanitized)) {
    return null;
  }

  let pos = 0;

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;

    while (pos < sanitized.length && (sanitized[pos] === "+" || sanitized[pos] === "-")) {
      const op = sanitized[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }

    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;

    while (pos < sanitized.length && (sanitized[pos] === "*" || sanitized[pos] === "/")) {
      const op = sanitized[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === "/") {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }

    return left;
  };

  const parseFactor = (): number | null => {
    if (pos >= sanitized.length) return null;

    if (sanitized[pos] === "+") {
      pos++;
      return parseFactor();
    }
    if (sanitized[pos] === "-") {
      pos++;
      const val = parseFactor();
      return val === null ? null : -val;
    }

    if (sanitized[pos] === "(") {
      pos++;
      const inner = parseExpr();
      if (inner === null || sanitized[pos] !== ")") return null;
      pos++;
      return inner;
    }

    const start = pos;
    let dotCount = 0;
    let hasDigit = false;
    while (pos < sanitized.length) {
      const ch = sanitized[pos];
      if (ch >= "0" && ch <= "9") {
        hasDigit = true;
        pos++;
      } else if (ch === ".") {
        dotCount++;
        if (dotCount > 1) return null;
        pos++;
      } else {
        break;
      }
    }

    if (!hasDigit) return null;
    const num = Number(sanitized.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  };

  const result = parseExpr();
  if (result === null || pos !== sanitized.length || !Number.isFinite(result)) {
    return null;
  }

  return Math.round(result * 100) / 100;
}

export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "";
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function parseDateBR(
  input: string,
  fallbackYear?: number,
  fallbackMonth?: number
): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let day: number;
  let month: number;
  let year: number;

  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const fullMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  const shortMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})$/);
  const dayOnlyMatch = trimmed.match(/^(\d{1,2})$/);

  const now = new Date();
  const defYear = fallbackYear ?? now.getFullYear();
  const defMonth = fallbackMonth ?? now.getMonth() + 1;

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (fullMatch) {
    day = Number(fullMatch[1]);
    month = Number(fullMatch[2]);
    const rawYear = Number(fullMatch[3]);
    year = rawYear < 100 ? 2000 + rawYear : rawYear;
  } else if (shortMatch) {
    day = Number(shortMatch[1]);
    month = Number(shortMatch[2]);
    year = defYear;
  } else if (dayOnlyMatch) {
    day = Number(dayOnlyMatch[1]);
    month = defMonth;
    year = defYear;
  } else {
    return null;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }

  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
