"use strict";
const $ = (selector, node = document) => node.querySelector(selector);
const all = (selector, node = document) => [...node.querySelectorAll(selector)];
const icon = (name) =>
  '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
const lessons = all("#lessons section").map((section) => ({
  ...section.dataset,
  title: $("h2", section).textContent,
  why: $("p", section).textContent,
  check: $("section > strong", section).textContent,
  actions: all("li", section)
    .map((li) => "<li><span>" + li.innerHTML + "</span></li>")
    .join(""),
  modes: all("dt", section).map((dt) => dt.textContent),
  feedback: all("dd", section).map((dd) => dd.textContent),
  alt: $("img", section).alt,
  still: $("img", section).getAttribute("src"),
  film: $("a", section).getAttribute("href"),
}));
const viewer = $(".viewer"),
  film = $("#film"),
  picture = $("#picture");
const seek = $("#seek"),
  play = $("#watch"),
  size = $("#expandBtn");
const states = all(".states button"),
  finding = $(".finding");
const help = $("#help"),
  check = $("#check");
let step = 0,
  mode = 1;
const checks = [],
  chapters = [];
const number = (n) => String(n + 1).padStart(2, "0");
const asset = (lesson, suffix) =>
  window.guideAssets?.[lesson.file + suffix] ||
  "media/" + lesson.file + suffix + ".webp";

function setPlayState(id, label) {
  $("use", play).setAttribute("href", "#" + id);
  $("span", play).textContent = label;
}
function time(value) {
  seek.value = value;
  seek.style.setProperty("--played", (value / 12) * 100 + "%");
  $("#now").textContent = "0:" + String(Math.floor(value)).padStart(2, "0");
  seek.setAttribute("aria-valuetext", Math.floor(value) + " 秒，共 12 秒");
}
function showStill(index) {
  const lesson = lessons[step];
  mode = index;
  film.pause();
  film.hidden = true;
  picture.hidden = false;
  $("#issue").hidden = true;
  picture.src =
    index === 1 ? lesson.still : asset(lesson, index === 0 ? "-a" : "-b");
  picture.alt = index === 1 ? lesson.alt : lesson.feedback[index];
  if (film.readyState) film.currentTime = 0;
  time(0);
  setPlayState("play", "播放演示");
  states.forEach((button, i) => {
    button.setAttribute("aria-pressed", i === mode);
    button.innerHTML = (i === 1 ? icon("tick") : "") + lesson.modes[i];
  });
  finding.classList.toggle("warn", mode !== 1);
  finding.textContent = lesson.feedback[mode];
}
function showFilm() {
  if (!film.hidden) return;
  film.hidden = false;
  picture.hidden = true;
  states.forEach((button) => button.setAttribute("aria-pressed", false));
  finding.classList.remove("warn");
  finding.textContent = "拖动进度条可反复看动作，点上方选项可切回对照图。";
}
function mediaError() {
  showStill(mode);
  $("#issue").textContent = "视频暂时无法播放，可切换三张对照图查看动作。";
  $("#issue").hidden = false;
}
async function togglePlayback() {
  if (!film.paused) {
    film.pause();
    return;
  }
  showFilm();
  if (film.ended || film.currentTime >= 11.99) film.currentTime = 0;
  try {
    await film.play();
  } catch (e) {
    if (e.name !== "AbortError") mediaError();
  }
}
play.onclick = togglePlayback;
film.onclick = togglePlayback;
film.onplay = () => setPlayState("pause", "暂停演示");
film.onpause = () => {
  if (!film.hidden && !film.ended) setPlayState("play", "继续播放");
};
film.onended = () => {
  if (film.hidden) return;
  time(12);
  setPlayState("replay", "重新播放");
  finding.textContent = lessons[step].feedback[1];
};
film.ontimeupdate = () => {
  if (!film.hidden) time(film.currentTime);
};
film.onerror = mediaError;
seek.oninput = () => {
  const t = seek.valueAsNumber;
  showFilm();
  if (!film.readyState) film.preload = "auto";
  film.currentTime = t;
  time(t);
  if (film.paused) setPlayState("play", "继续播放");
};
states.forEach((btn, i) => {
  btn.onclick = () => showStill(i);
});

function changeSize() {
  const big = viewer.classList.toggle("big");
  document.body.classList.toggle("frozen", big);
  for (const node of [
    $(".heading"),
    $(".directions"),
    $(".stepper"),
    $("nav"),
    $("footer"),
    $("header"),
  ])
    node.inert = big;
  size.title = big ? "退出放大" : "放大查看";
  size.setAttribute("aria-label", size.title);
  $("use", size).setAttribute("href", big ? "#exit" : "#expand");
  size.focus({ preventScroll: true });
}
size.onclick = changeSize;

function show(index, scroll = true) {
  step = index;
  const lesson = lessons[step];
  showStill(1);
  film.preload = "metadata";
  film.src = lesson.film;
  film.poster = lesson.still;
  film.setAttribute("aria-label", lesson.name + "调节演示，中文字幕，无声");
  $("#category").textContent = lesson.name;
  $("#part").textContent = number(step);
  $("#title").textContent = lesson.title;
  $("#actions").innerHTML = lesson.actions;
  $("#reason").textContent = lesson.why;
  $("#back").disabled = step === 0;
  $("#next span").textContent = lessons[step + 1]
    ? "下一步 · " + lessons[step + 1].label
    : "开始坐姿自查";
  chapters.forEach((btn, i) => {
    if (step === i) btn.setAttribute("aria-current", "step");
    else btn.removeAttribute("aria-current");
  });
  if (scroll) {
    try {
      history.replaceState(null, "", "#" + lesson.file);
    } catch {}
    $("#title").focus({ preventScroll: true });
    if (window.scrollY > 0) window.scrollTo(0, 0);
  }
}
function updateCheck() {
  const n = checks.filter((box) => box.checked).length;
  $("#summary").textContent =
    n === checks.length
      ? "七项都很舒服。工作时也记得换姿势，每小时起身活动 5～10 分钟。"
      : "已确认 " + n + " / 7 项。勾选舒服的部位，需要重调就点右侧名称。";
  $("#go").textContent = n === checks.length ? "完成自查" : "查看未完成项";
  $("#clear").disabled = !n;
}
function openChecklist() {
  film.pause();
  updateCheck();
  check.showModal();
}
$("#go").onclick = () => {
  check.close();
  const first = checks.findIndex((box) => !box.checked);
  if (first >= 0) show(first);
};
$("#clear").onclick = () => {
  checks.forEach((box) => {
    box.checked = false;
  });
  updateCheck();
};
$("#openCheck").onclick = openChecklist;
$("#openHelp").onclick = () => {
  film.pause();
  help.showModal();
  help.scrollTop = 0;
};
$("#sources").onclick = () => {
  $("#openHelp").click();
  $("#refTitle").focus({ preventScroll: true });
  help.scrollTop = help.scrollHeight;
};
for (const d of [help, check]) {
  $("[data-close]", d).onclick = () => d.close();
  d.onclick = (e) => {
    if (e.target !== d) return;
    const rect = d.getBoundingClientRect();
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      d.close();
  };
}
$("#back").onclick = () => {
  if (step > 0) show(step - 1);
};
$("#next").onclick = () => (step < 6 ? show(step + 1) : openChecklist());
document.addEventListener("keydown", (e) => {
  if (help.open || check.open || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === "Escape" && viewer.classList.contains("big")) changeSize();
  if (e.target === seek || viewer.classList.contains("big")) return;
  if (e.key === "ArrowLeft" && step > 0) show(step - 1);
  if (e.key === "ArrowRight" && step < 6) show(step + 1);
});
lessons.forEach((lesson, i) => {
  const button = document.createElement("button");
  button.className = "chapter";
  button.innerHTML =
    '<img alt="" width="400" height="300"><span class="label"><span class="num">' +
    number(i) +
    "</span>" +
    lesson.label +
    "</span>";
  $("img", button).src = asset(lesson, "-thumb");
  button.onclick = () => show(i);
  chapters.push(button);
  $(".chapters").append(button);
  const line = document.createElement("div");
  line.className = "checkline";
  line.innerHTML =
    '<label><input type="checkbox">' +
    lesson.check +
    "</label><button>" +
    lesson.label +
    icon("right") +
    "</button>";
  $("button", line).onclick = () => {
    check.close();
    show(i);
  };
  const box = $("input", line);
  box.onchange = updateCheck;
  checks.push(box);
  $("#items").append(line);
});
show(
  Math.max(
    0,
    lessons.findIndex((l) => l.file === location.hash.slice(1)),
  ),
  false,
);
document.body.classList.add("js");
