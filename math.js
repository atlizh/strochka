// Математика: дроби, разбор уравнения из текста, решение.
// Любое выражение здесь хранится как k·x + c, где k и c это точные дроби.

// ---------- Дроби ----------

function gcd(a, b) {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

function lcm(a, b) {
  return (a * b) / gcd(a, b);
}

function frac(n, d = 1) {
  if (d === 0) throw new Error("На ноль делить нельзя.");
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) throw new Error("Слишком большие числа.");
  const g = gcd(n, d) * (d < 0 ? -1 : 1);
  return { n: n / g + 0, d: d / g };
}

const addF = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const mulF = (a, b) => frac(a.n * b.n, a.d * b.d);
const divF = (a, b) => frac(a.n * b.d, a.d * b.n);
const negF = (a) => frac(-a.n, a.d);
const eqF = (a, b) => a.n === b.n && a.d === b.d;

// ---------- Выражения вида k·x + c ----------

const line = (k, c) => ({ k, c });
const addL = (a, b) => line(addF(a.k, b.k), addF(a.c, b.c));
const mulL = (a, m) => line(mulF(a.k, m), mulF(a.c, m));
const subL = (a, b) => addL(a, mulL(b, frac(-1)));
const eqL = (a, b) => eqF(a.k, b.k) && eqF(a.c, b.c);

// ---------- Разбор текста ----------

// Приводим разные способы записи к одному: русская «х», запятая, «·», «:».
function normalize(text) {
  return text
    .toLowerCase()
    .replace(/х/g, "x")
    .replace(/,/g, ".")
    .replace(/[−–—]/g, "-")
    .replace(/[·×]/g, "*")
    .replace(/[:÷]/g, "/")
    .replace(/\s/g, "");
}

// Разбираем одну часть уравнения.
// Возвращаем её значение и список слагаемых: он нужен, чтобы искать ошибки.
function parseSide(text) {
  let pos = 0;

  function number() {
    const match = /^\d+(\.\d+)?/.exec(text.slice(pos));
    pos += match[0].length;
    const digits = (match[1] || ".").length - 1;
    return frac(Number(match[0].replace(".", "")), 10 ** digits);
  }

  // Множитель: число, x или скобка
  function factor() {
    const ch = text[pos];
    if (ch === undefined) throw new Error("Запись оборвалась. Допиши строку.");
    if (/\d/.test(ch)) return { value: line(frac(0), number()) };
    if (ch === "x") {
      pos++;
      return { value: line(frac(1), frac(0)) };
    }
    if (ch === "(") {
      pos++;
      const inside = sum();
      if (text[pos] !== ")") throw new Error("Не хватает закрывающей скобки.");
      pos++;
      return { value: inside.value, inner: inside.terms.map((t) => t.value) };
    }
    if ("+-*/)".includes(ch)) throw new Error(`Проверь запись рядом со знаком «${ch}».`);
    throw new Error(`Не понимаю символ «${ch}».`);
  }

  // Слагаемое: множители через · и /, знак умножения можно пропустить
  function term(sign) {
    const start = pos;
    const first = factor();
    let value = first.value;
    let inner = first.inner || null; // слагаемые внутри скобки
    let outer = frac(1); // множитель перед скобкой

    while (pos < text.length && (/[*/x(]/.test(text[pos]) || /\d/.test(text[pos]))) {
      const divide = text[pos] === "/";
      if (text[pos] === "*" || divide) pos++;
      const next = factor();
      if (divide) {
        if (next.value.k.n !== 0) throw new Error("Делить на x пока нельзя.");
        value = mulL(value, divF(frac(1), next.value.c));
        if (inner) outer = divF(outer, next.value.c);
      } else if (next.value.k.n === 0) {
        value = mulL(value, next.value.c);
        if (inner) outer = mulF(outer, next.value.c);
      } else if (value.k.n === 0) {
        if (next.inner) {
          inner = next.inner;
          outer = value.c;
        } else if (inner) {
          inner = null;
        }
        value = mulL(next.value, value.c);
      } else {
        throw new Error("Здесь x умножается на x. Такие уравнения пока не разбираем.");
      }
    }

    const s = frac(sign);
    const hasBracket = inner !== null && inner.length > 1;
    return {
      value: mulL(value, s),
      text: (sign < 0 ? "-" : "") + text.slice(start, pos),
      bracket: hasBracket ? { outer: mulF(outer, s), inner } : null,
    };
  }

  function sum() {
    const terms = [];
    let sign = 1;
    if (text[pos] === "+" || text[pos] === "-") sign = text[pos++] === "-" ? -1 : 1;
    terms.push(term(sign));
    while (text[pos] === "+" || text[pos] === "-") {
      sign = text[pos++] === "-" ? -1 : 1;
      terms.push(term(sign));
    }
    return { terms, value: terms.map((t) => t.value).reduce(addL) };
  }

  const result = sum();
  if (pos < text.length) {
    throw new Error(text[pos] === ")" ? "Лишняя закрывающая скобка." : `Не понимаю символ «${text[pos]}».`);
  }
  return result;
}

function parseEquation(input) {
  const text = normalize(input);
  if (text.length > 80) throw new Error("Слишком длинная строка.");
  const parts = text.split("=");
  if (parts.length !== 2) throw new Error("В строке должен быть один знак «=».");
  if (!parts[0] || !parts[1]) throw new Error("С обеих сторон от «=» должно что-то стоять.");
  const left = parseSide(parts[0]);
  const right = parseSide(parts[1]);
  // diff: всё перенесено влево, то есть «левая часть минус правая»
  return { text, left, right, diff: subL(left.value, right.value) };
}

// Корень уравнения. null, если корня нет или подходит любое число.
function solve(eq) {
  return eq.diff.k.n === 0 ? null : divF(negF(eq.diff.c), eq.diff.k);
}

// Две строки равносильны, если у них один и тот же корень.
function sameRoot(a, b) {
  const x = solve(a);
  const y = solve(b);
  return x !== null && y !== null && eqF(x, y);
}

// Решение закончено, когда записано x = число.
function isFinished(eq) {
  const isX = (side) => side.terms.length === 1 && side.terms[0].text === "x";
  const isNumber = (side) =>
    side.terms.length === 1 &&
    (/^-?\d+(\.\d+)?$/.test(side.terms[0].text) || side.terms[0].text === fracText(side.value.c));
  return (isX(eq.left) && isNumber(eq.right)) || (isX(eq.right) && isNumber(eq.left));
}

// ---------- Запись обратно в текст ----------

function fracText(f) {
  return f.d === 1 ? String(f.n) : `${f.n}/${f.d}`;
}

function termText(value) {
  if (value.k.n === 0) return fracText(value.c);
  const { n, d } = value.k;
  const head = n === 1 ? "x" : n === -1 ? "-x" : `${n}x`;
  return d === 1 ? head : `${head}/${d}`;
}

function sumText(values) {
  const parts = values.filter((v) => v.k.n !== 0 || v.c.n !== 0).map(termText);
  if (parts.length === 0) return "0";
  return parts.map((p, i) => (i === 0 || p[0] === "-" ? p : "+" + p)).join("");
}

// Красивый вид для экрана
function pretty(text) {
  return normalize(text)
    .replace(/\./g, ",")
    .replace(/\*/g, " · ")
    .replace(/=/g, " = ")
    .replace(/([\dx)])\+/g, "$1 + ")
    .replace(/([\dx)])-/g, "$1 − ")
    .replace(/-/g, "−");
}
