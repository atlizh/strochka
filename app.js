// Экраны и кнопки. Математика в math.js, поиск ошибок в checker.js.

const SAVE_KEY = "strochka";
const TRAIN_GOAL = 4; // сколько уравнений решить до второй проверки
const $ = (id) => document.getElementById(id);

let state = load();
let task = null; // уравнение, которое решают по строкам
let test = null; // текущая проверка

// ---------- Сохранение (только в этом браузере) ----------

function newState() {
  return { grade: null, before: null, after: null, solved: 0, weights: {}, errors: {}, lastSkill: null };
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) || newState();
  } catch {
    return newState();
  }
}

function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Хранилище закрыто: решать можно, но прогресс не сохранится.
  }
}

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function show(screen) {
  for (const id of ["start", "home", "solve", "test", "result"]) $(id).hidden = id !== screen;
  $("place").textContent = state.grade ? `${state.grade} класс` : "";
  window.scrollTo(0, 0);
}

// ---------- Главная ----------

const score = (r) => `${r.correct} из ${r.total}, ${r.seconds} сек`;

function showHome() {
  task = null;
  test = null;
  if (!state.grade) return show("start");

  const ready = state.solved >= TRAIN_GOAL;
  const next = !state.before ? "btnBefore" : ready && !state.after ? "btnAfter" : "btnTrain";
  for (const id of ["btnBefore", "btnTrain", "btnAfter"]) $(id).className = id === next ? "main" : "";
  $("homeTitle").textContent = {
    btnBefore: "Сначала узнаем, что уже получается",
    btnTrain: "Решай по строкам",
    btnAfter: "Проверь, что изменилось",
  }[next];

  $("btnBefore").disabled = state.before !== null;
  $("btnTrain").disabled = state.before === null;
  $("btnAfter").disabled = !ready;
  $("infoBefore").textContent = state.before ? score(state.before) : "5 уравнений";
  $("infoTrain").textContent = ready ? `Решено: ${state.solved}` : `Решено: ${state.solved} из ${TRAIN_GOAL}`;
  $("infoAfter").textContent = state.after ? score(state.after) : "5 похожих уравнений";
  $("ownError").textContent = "";
  drawProfile();
  show("home");
}

function drawProfile() {
  const list = Object.entries(state.errors).sort((a, b) => b[1] - a[1]);
  $("profile").innerHTML = "";
  if (list.length === 0) {
    $("profile").append(element("p", "note", "Ошибок по строкам пока нет. Они появятся здесь после тренировки."));
    return;
  }
  for (const [skill, count] of list) {
    const row = element("div", "row");
    const bar = element("span", "bar");
    bar.style.width = `${(count / list[0][1]) * 100}%`;
    row.append(element("span", "", SKILLS[skill].title), element("b", "", count), bar);
    $("profile").append(row);
  }
}

// ---------- Решение по строкам ----------

function startTraining() {
  const skill = chooseSkill(state.weights, state.grade, state.lastSkill);
  state.lastSkill = skill;
  save();
  startTask(createEquation(skill, state.grade), skill);
}

function startTask(text, skill) {
  const eq = parseEquation(text);
  // good: последняя верная строка, от неё ищем ошибку в следующей
  task = { first: eq, good: eq, skill, fails: 0, mistakes: 0, shown: false };
  $("skill").textContent = skill ? SKILLS[skill].title : "Своё уравнение";
  $("lines").innerHTML = "";
  $("feedback").innerHTML = "";
  $("btnNext").hidden = true;
  $("btnShow").hidden = true;
  $("lineForm").hidden = false;
  $("btnCopy").hidden = false;
  document.querySelector(".keys").hidden = false;
  $("lineInput").value = "";
  addLine(eq.text, "given");
  show("solve");
  $("lineInput").focus();
}

function addLine(text, status) {
  const mark = { given: "условие", ok: "верно", bad: "ошибка", shown: "подсказка" }[status];
  const item = element("li", status);
  item.append(element("span", "math", pretty(text)), element("span", "mark", mark));
  $("lines").append(item);
}

function removeBadLine() {
  const bad = $("lines").querySelector(".bad");
  if (bad) bad.remove();
}

function feedback(title, skill, className) {
  $("feedback").innerHTML = "";
  $("feedback").append(element("p", className, title));
  if (skill) {
    $("feedback").append(element("p", "", SKILLS[skill].rule), element("p", "math example", SKILLS[skill].example));
  }
}

function checkLine(event) {
  event.preventDefault();
  if (!task) return;
  const input = $("lineInput").value;
  if (!input.trim()) return;

  let eq;
  try {
    eq = parseEquation(input);
  } catch (error) {
    // Опечатка в записи не считается ошибкой в математике
    return feedback(error.message, null, "bad");
  }
  if (eq.text === task.good.text) return feedback("Это та же строка. Сделай следующий шаг.", null, "");

  removeBadLine();
  if (sameRoot(task.first, eq)) {
    addLine(eq.text, "ok");
    acceptLine(eq);
  } else {
    addLine(eq.text, "bad");
    rejectLine(eq);
  }
}

function acceptLine(eq) {
  task.good = eq;
  task.fails = 0;
  $("lineInput").value = "";
  $("btnShow").hidden = true;
  if (isFinished(eq)) return finishTask();
  feedback("Верно, идём дальше.", null, "good");
  $("lineInput").focus();
}

function rejectLine(eq) {
  const { skill, text } = diagnose(task.good, eq);
  task.fails++;
  task.mistakes++;
  state.errors[skill] = (state.errors[skill] || 0) + 1;
  state.weights[skill] = (state.weights[skill] || 1) + 2;
  save();
  feedback(text, skill, "bad");
  $("btnShow").hidden = task.fails < 2;
  $("lineInput").focus();
}

function showStep() {
  const text = nextStep(task.good);
  task.shown = true;
  removeBadLine();
  addLine(text, "shown");
  acceptLine(parseEquation(text));
}

function finishTask() {
  const root = solve(task.first);
  const value = (side) => fracText(addF(mulF(side.value.k, root), side.value.c));
  $("feedback").innerHTML = "";
  $("feedback").append(
    element("p", "good", task.mistakes === 0 && !task.shown ? "Решено без ошибок!" : "Решено!"),
    element("p", "", `Подставим x = ${pretty(fracText(root))} в условие. Слева ${pretty(value(task.first.left))}, справа ${pretty(value(task.first.right))}. Сошлось.`)
  );
  if (task.skill) {
    state.solved++;
    if (task.mistakes === 0 && !task.shown) {
      state.weights[task.skill] = Math.max(1, (state.weights[task.skill] || 1) - 1);
    }
    save();
  }
  $("lineForm").hidden = true;
  $("btnCopy").hidden = true;
  document.querySelector(".keys").hidden = true;
  $("btnNext").hidden = false;
  $("btnNext").focus();
}

function afterTask() {
  const goToTest = state.solved >= TRAIN_GOAL && !state.after;
  if (task.skill && !goToTest) startTraining();
  else showHome();
}

// ---------- Проверка до и после ----------

function startTest(name) {
  const list = PLAN[state.grade].map((skill) => ({ skill, text: createEquation(skill, state.grade) }));
  test = { name, list, number: 0, correct: 0, start: Date.now() };
  showTest();
}

function showTest() {
  if (test.number === test.list.length) return finishTest();
  $("testCount").textContent = `Уравнение ${test.number + 1} из ${test.list.length}`;
  $("testEquation").textContent = pretty(test.list[test.number].text);
  $("testInput").value = "";
  $("testError").textContent = "";
  show("test");
  $("testInput").focus();
}

function checkTest(event) {
  event.preventDefault();
  if (!test) return;
  const input = normalize($("testInput").value).replace(/^x=/, "");
  if (!input) return;
  let answer;
  try {
    answer = parseSide(input).value;
    if (answer.k.n !== 0) throw new Error("Впиши число, без x.");
  } catch (error) {
    $("testError").textContent = error.message;
    return;
  }
  const { text } = test.list[test.number];
  nextTest(eqF(answer.c, solve(parseEquation(text))));
}

function nextTest(isCorrect) {
  const { skill } = test.list[test.number];
  if (isCorrect) test.correct++;
  else state.weights[skill] = (state.weights[skill] || 1) + 1;
  test.number++;
  showTest();
}

function finishTest() {
  const result = {
    correct: test.correct,
    total: test.list.length,
    seconds: Math.round((Date.now() - test.start) / 1000),
  };
  state[test.name] = result;
  save();
  $("resultTitle").textContent = `Верно ${result.correct} из ${result.total}`;
  $("compare").innerHTML = "";
  if (test.name === "before") {
    $("resultText").textContent = "В тренировке раньше появится то, что пока не получается.";
  } else {
    const diff = result.correct - state.before.correct;
    $("resultText").textContent =
      diff > 0 ? `Верных ответов стало больше на ${diff}.` :
      diff < 0 ? "В этот раз верных меньше. Посмотри на главной, где чаще ошибки." :
      "Верных столько же. Потренируйся ещё.";
    drawCompare();
  }
  test = null;
  show("result");
}

function drawCompare() {
  for (const [name, r] of [["До", state.before], ["После", state.after]]) {
    const row = element("div", "row");
    const bar = element("span", "bar");
    bar.style.width = `${(r.correct / r.total) * 100}%`;
    row.append(element("span", "", name), element("b", "", score(r)), bar);
    $("compare").append(row);
  }
}

// ---------- Кнопки ----------

function insert(text) {
  const input = $("lineInput");
  input.setRangeText(text, input.selectionStart, input.selectionEnd, "end");
  input.focus();
}

for (const key of ["x", "+", "−", "·", "/", "(", ")", "="]) {
  const button = element("button", "", key);
  button.type = "button";
  button.onpointerdown = (event) => event.preventDefault(); // не прячем клавиатуру телефона
  button.onclick = () => insert(key);
  document.querySelector(".keys").append(button);
}

for (const button of document.querySelectorAll("[data-grade]")) {
  button.onclick = () => {
    state.grade = Number(button.dataset.grade);
    save();
    showHome();
  };
}

$("ownForm").onsubmit = (event) => {
  event.preventDefault();
  try {
    const eq = parseEquation($("own").value);
    if (solve(eq) === null) throw new Error("Здесь нет одного корня: x сокращается. Попробуй другое уравнение.");
    if (isFinished(eq)) throw new Error("Это уже ответ. Впиши уравнение, которое нужно решить.");
    startTask(eq.text, null);
  } catch (error) {
    $("ownError").textContent = error.message;
  }
};

$("lineForm").onsubmit = checkLine;
$("testForm").onsubmit = checkTest;
$("btnSkip").onclick = () => nextTest(false);
$("btnCopy").onclick = () => {
  $("lineInput").value = pretty(task.good.text);
  $("lineInput").focus();
};
$("btnShow").onclick = showStep;
$("btnNext").onclick = afterTask;
$("btnBefore").onclick = () => startTest("before");
$("btnAfter").onclick = () => startTest("after");
$("btnTrain").onclick = startTraining;
$("btnHome").onclick = showHome;
$("btnLogo").onclick = showHome;
$("btnReset").onclick = () => {
  if (confirm("Стереть все результаты и начать с начала?")) {
    state = newState();
    save();
    showHome();
  }
};

showHome();
