// Составление уравнений и выбор следующего задания.

// Навыки по классам. В проверке по одному уравнению на каждый пункт.
const PLAN = {
  5: ["divide", "move", "like", "move", "like"],
  6: ["divide", "like", "move", "bracket", "minus"],
  7: ["like", "move", "bracket", "minus", "fraction"],
};

const random = (from, to) => from + Math.floor(Math.random() * (to - from + 1));
const pick = (list) => list[random(0, list.length - 1)];

// Число со знаком для середины выражения: +5 или -5
const signed = (n) => (n < 0 ? String(n) : "+" + n);
const withX = (n) => (n === 1 ? "x" : n === -1 ? "-x" : n + "x");
const signedX = (n) => (n < 0 ? withX(n) : "+" + withX(n));

// Сначала придумываем корень, потом подбираем под него уравнение.
function tryEquation(skill, grade) {
  const young = grade === 5; // в 5 классе без отрицательных чисел
  const root = young ? random(2, 12) : random(1, 9) * pick([1, -1]);
  const a = random(2, 9);
  const b = random(1, 12) * (young ? 1 : pick([1, -1]));
  const c = random(2, 6);

  if (skill === "divide") {
    const k = young ? a : a * pick([1, -1]);
    return `${k}x=${k * root}`;
  }
  if (skill === "like") return `${a}x${signed(b)}+${c}x=${(a + c) * root + b}`;
  if (skill === "bracket") return `${c}(x${signed(b)})=${withX(a)}${signed(c * (root + b) - a * root)}`;
  if (skill === "minus") {
    const m = random(1, 4);
    return `${a}x-${m === 1 ? "" : m}(x${signed(b)})=${a * root - m * (root + b)}`;
  }
  if (skill === "fraction") {
    const [m, n] = pick([[2, 3], [2, 4], [3, 6], [2, 6], [3, 4]]);
    const x = lcm(m, n) * pick([1, 2, -1, -2]);
    return `x/${m}${signed(b)}=x/${n}${signed(x / m + b - x / n)}`;
  }
  // move, а также count: тренируем вычисления на обычных уравнениях
  if (young) return `${a}x${signed(b)}=${a * root + b}`;
  const k = c * pick([1, -1]);
  return `${a}x${signed(b)}=${withX(k)}${signed((a - k) * root + b)}`;
}

function createEquation(skill, grade) {
  while (true) {
    const text = tryEquation(skill, grade);
    // Отбрасываем вырожденные случаи: нет x или лишний ноль
    if (solve(parseEquation(text)) !== null && !/[+-]0(?!\d)/.test(text)) return text;
  }
}

// Чем чаще ошибка, тем больше вес навыка и тем раньше он вернётся.
function chooseSkill(weights, grade, last) {
  const skills = [...new Set(PLAN[grade])];
  const options = skills.filter((s) => s !== last);
  const max = Math.max(...options.map((s) => weights[s] || 1));
  return pick(options.filter((s) => (weights[s] || 1) === max));
}
