// Поиск ошибки. Главная идея: берём прошлую верную строку, сами делаем в ней
// типичные ошибки и смотрим, какая из них даёт строку ученика.

const SKILLS = {
  move: { title: "Перенос через «=»", rule: "Слагаемое переходит через «=», знак меняется.", example: "x + 4 = 9  →  x = 9 − 4" },
  bracket: { title: "Раскрытие скобок", rule: "Множитель умножаем на каждое слагаемое в скобках.", example: "3(x + 2)  →  3x + 6" },
  minus: { title: "Минус перед скобкой", rule: "Минус перед скобкой меняет знак у каждого слагаемого внутри.", example: "5 − (x − 2)  →  5 − x + 2" },
  like: { title: "Подобные слагаемые", rule: "Складываем иксы с иксами, числа с числами.", example: "3x + 5 + 2x  →  5x + 5" },
  divide: { title: "Деление на коэффициент", rule: "Обе части делим на число перед x.", example: "−4x = 12  →  x = 12 / (−4)" },
  fraction: { title: "Дроби", rule: "На знаменатель умножаем каждое слагаемое с обеих сторон.", example: "x/2 + 1 = 4  →  x + 2 = 8" },
  count: { title: "Вычисления", rule: "Пересчитай этот шаг отдельно на черновике.", example: "−7 + 3 = −4" },
};

// Слагаемые части уравнения, в которой скобки уже раскрыты
function openTerms(side) {
  return side.terms.flatMap((t) =>
    t.bracket ? t.bracket.inner.map((v) => mulL(v, t.bracket.outer)) : [t.value]
  );
}

// Все слагаемые со знаком, с которым они входят в «левая минус правая»
function signedTerms(eq) {
  return [
    ...openTerms(eq.left).map((v) => ({ value: v, signed: v, fromLeft: true })),
    ...openTerms(eq.right).map((v) => ({ value: v, signed: mulL(v, frac(-1)), fromLeft: false })),
  ];
}

// Наборы из одного и из двух слагаемых
function groups(list) {
  const pairs = list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b]));
  return [...list.map((a) => [a]), ...pairs];
}

function diagnose(prev, next) {
  // Строка ученика совпала с тем, что даёт типичная ошибка?
  const matches = (diff) => eqL(next.diff, diff) || eqL(next.diff, mulL(diff, frac(-1)));

  // 1. Скобки
  for (const [side, sign] of [[prev.left, 1], [prev.right, -1]]) {
    for (const t of side.terms) {
      if (!t.bracket) continue;
      const { outer, inner } = t.bracket;
      const first = mulL(inner[0], outer);
      const rest = inner.slice(1).reduce(addL);
      const withWrong = (wrong) => addL(prev.diff, mulL(subL(wrong, t.value), frac(sign)));

      if (outer.n < 0 && matches(withWrong(addL(first, mulL(rest, negF(outer)))))) {
        return { skill: "minus", text: `Раскрываем ${pretty(t.text)}: знак поменялся не у всех слагаемых в скобках.` };
      }
      if (matches(withWrong(addL(first, rest)))) {
        return { skill: "bracket", text: `Раскрываем ${pretty(t.text)}: множитель попал только на первое слагаемое.` };
      }
    }
  }

  // 2. Перенос без смены знака
  const terms = signedTerms(prev);
  const wrongMoves = groups(terms).filter((group) => {
    const moved = group.map((t) => t.signed).reduce(addL);
    return matches(subL(prev.diff, mulL(moved, frac(2))));
  });
  if (wrongMoves.length > 0) {
    // Оставляем варианты, где левая часть как у ученика. Если их несколько, называем все.
    const leftAfter = (group) =>
      group.reduce((sum, t) => (t.fromLeft ? subL(sum, t.value) : addL(sum, t.value)), prev.left.value);
    const fits = wrongMoves.filter((g) => eqL(leftAfter(g), next.left.value));
    const best = fits.length > 0 ? fits : [wrongMoves[0]];
    const options = best
      .filter((g) => g.length === best[0].length)
      .map((g) => g.map((t) => pretty(termText(t.value))).join(" и "));
    const names = [...new Set(options)].join(" или ");
    return { skill: "move", text: `Проверь перенос через «=»: ${names}. Знак должен поменяться.` };
  }

  // 3. Сложили иксы с числами
  for (const side of [prev.left, prev.right]) {
    const sign = frac(side === prev.left ? 1 : -1);
    const values = openTerms(side);
    if (!values.some((v) => v.k.n !== 0)) continue;
    for (const v of values) {
      if (v.k.n !== 0 || v.c.n === 0) continue;
      const wrong = addL(prev.diff, mulL(line(v.c, negF(v.c)), sign));
      if (matches(wrong)) {
        return { skill: "like", text: `Число ${pretty(fracText(v.c))} сложили с иксами. Это разные слагаемые.` };
      }
    }
  }

  // 4. Умножили на знаменатель не всё
  const denominators = terms.map((t) => lcm(t.value.k.d, t.value.c.d));
  const common = denominators.reduce(lcm);
  for (const n of new Set([common, ...denominators])) {
    if (n === 1) continue;
    for (const group of groups(terms)) {
      const skipped = group.map((t) => t.signed).reduce(addL);
      if (matches(subL(mulL(prev.diff, frac(n)), mulL(skipped, frac(n - 1))))) {
        const names = group.map((t) => pretty(termText(t.value))).join(" и ");
        return { skill: "fraction", text: `Умножаем на ${n}, но не умножили ${names}.` };
      }
    }
  }

  // 5. Последний шаг: kx = c
  const step = divisionStep(prev, next);
  if (step) return step;

  // 6. Причина не ясна, но можно сузить место поиска
  const { k, c } = prev.diff;
  const sameX = eqF(next.diff.k, k) || eqF(next.diff.k, negF(k));
  const sameC = eqF(next.diff.c, c) || eqF(next.diff.c, negF(c));
  if (sameX && !sameC) return { skill: "count", text: "Иксы собраны верно. Ошибка в числах." };
  if (sameC && !sameX) return { skill: "count", text: "Числа собраны верно. Ошибка в иксах." };
  return { skill: "count", text: "Эта строка уже не следует из прошлой. Попробуй делать по одному действию." };
}

function divisionStep(prev, next) {
  const split = (eq) => {
    const sides = eq.left.value.k.n !== 0 ? [eq.left.value, eq.right.value] : [eq.right.value, eq.left.value];
    return sides[0].c.n === 0 && sides[1].k.n === 0 ? { k: sides[0].k, c: sides[1].c } : null;
  };
  const from = split(prev);
  const to = split(next);
  if (!from || !to || !eqF(to.k, frac(1)) || from.c.n === 0 || from.k.n === 0) return null;

  const k = pretty(fracText(from.k));
  if (eqF(to.c, negF(divF(from.c, from.k)))) return { skill: "divide", text: `Делим на ${k}: проверь знак ответа.` };
  if (eqF(to.c, divF(from.k, from.c))) return { skill: "divide", text: "Разделили наоборот. Делим на число перед x." };
  if (eqF(to.c, addF(from.c, negF(from.k)))) return { skill: "divide", text: `Число ${k} умножается на x, поэтому на него делим, а не вычитаем.` };
  if (eqF(to.c, mulF(from.c, from.k))) return { skill: "divide", text: `На ${k} нужно разделить, а не умножить.` };
  return { skill: "divide", text: `Пересчитай деление на ${k}.` };
}

// Следующий верный шаг. Показываем, только если ученик застрял.
function nextStep(eq) {
  const sides = [eq.left, eq.right];
  if (sides.some((s) => s.terms.some((t) => t.bracket))) {
    return sides.map((s) => sumText(openTerms(s))).join("=");
  }
  const single = sides.every((s) => s.terms.length === 1);
  const separate = (a, b) => a.value.c.n === 0 && b.value.k.n === 0;
  if (single && (separate(eq.left, eq.right) || separate(eq.right, eq.left))) {
    return `x=${fracText(solve(eq))}`;
  }
  const values = sides.map(openTerms);
  const common = values.flat().map((v) => lcm(v.k.d, v.c.d)).reduce(lcm);
  if (common > 1) {
    return values.map((side) => sumText(side.map((v) => mulL(v, frac(common))))).join("=");
  }
  return `${termText(line(eq.diff.k, frac(0)))}=${fracText(negF(eq.diff.c))}`;
}
