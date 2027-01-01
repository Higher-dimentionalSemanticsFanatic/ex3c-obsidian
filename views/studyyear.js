// Academic year. Usage: await dv.view("Meta/views/studyyear")
// Top: the academic year's terms and holidays (Edit changes them; they are saved as list lines in its note,
// "10 Areas/Study/2026-2027 Academic year.md", or "… Study year.md" from before 01-2027) and where today falls ("Semester 1 · week 9 of 19").
// Below: one term week by week. A row per course in that term, a column per term week (holiday weeks marked), each
// cell holding the course's open tasks planned (⏳) in that week, or due (📅) there when not planned, with the hours
// against the course's hours-per-week. Drag a task to another week (on a phone: tap it, then tap a week) to plan it
// there: that writes ⏳ (the same weekday in the new week), never 📅. "Unscheduled" takes ⏳ off again.
// Week maths and course term syncing live in the EX3C AgendA plugin (studyYears, studyTermWeeks, syncCourseTerms).
const ex3c = app.plugins.plugins["ex3c-agenda"];
if (!ex3c?.studyYears) { dv.paragraph("Turn on (or update) the EX3C AgendA plugin to show the academic year."); return; }
const STUDY_DIR = "10 Areas/Study";
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const asDate = s => new Date(`${s}T12:00:00`);
const addDays = (s, n) => { const d = asDate(s); d.setDate(d.getDate() + n); return iso(d); };
const days = (a, b) => Math.round((asDate(b) - asDate(a)) / 86400000);
const TODAY = iso(new Date());
const mondayOf = s => addDays(s, -((asDate(s).getDay() + 6) % 7));
const dmy = s => (s ? `${s.slice(8, 10)}-${s.slice(5, 7)}-${s.slice(0, 4)}` : "");
const dm = s => `${s.slice(8, 10)}-${s.slice(5, 7)}`;
const str = v => (v == null ? "" : typeof v === "object" && v.toFormat ? v.toFormat("yyyy-MM-dd") : String(v)).slice(0, 10);
const parseEst = s => { const v = String(s ?? "").trim().toLowerCase().replace(",", "."); if (/^\d+(\.\d+)?$/.test(v)) return parseFloat(v); let m = 0, hit = false; for (const x of v.matchAll(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)(?![a-z])/g)) { hit = true; m += parseFloat(x[1]) * (x[2].startsWith("h") ? 60 : 1); } return hit ? m : null; };
const fmt = m => { const h = Math.floor(m / 60), r = Math.round(m % 60); return [h ? `${h}h` : "", r ? `${r}m` : ""].filter(Boolean).join(" ") || "0h"; };
const label = s => s.replace(/^\s*[-*+] \[.\] /, "").replace(/^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}\s+/, "").replace(/\[[\w-]+::[^\]]*\]/g, "").replace(/\s*(📅|⏳|🛫|➕|✅|❌) \d{4}-\d{2}-\d{2}/gu, "").replace(/\s*🔁[^📅⏳🛫➕✅❌#^]*/u, "").replace(/\[\[(?:\d{4}-\d{2}-\d{2} )?([^\]|]+)(\|[^\]]+)?\]\]/g, "$1").replace(/[🔺⏫🔼🔽⏬]/gu, "").replace(/\s*(🆔|⛔) [\w-]+(?:\s*,\s*[\w-]+)*/gu, "").replace(/\s\^[\w-]+\s*$/, "").replace(/\s+/g, " ").trim();
const dateOf = (raw, e) => raw.match(new RegExp(`${e} (\\d{4}-\\d{2}-\\d{2})`, "u"))?.[1] ?? null;
const obs = (() => { try { return require("obsidian"); } catch (e) { return {}; } })();
const notify = msg => (obs.Notice ? new obs.Notice(msg) : console.warn(msg));
const TASK_RE = /^(\s*)[-*+] \[(.)\] /;
const strip = s => s.replace(TASK_RE, "").replace(/\s*✅ \d{4}-\d{2}-\d{2}/, "").trim();
function findLine(lines, r) {
  const key = strip(r.raw);
  if (lines[r.line] !== undefined && TASK_RE.test(lines[r.line]) && strip(lines[r.line]) === key) return r.line;
  let best = -1;
  lines.forEach((l, i) => { if (TASK_RE.test(l) && strip(l) === key && (best < 0 || Math.abs(i - r.line) < Math.abs(best - r.line))) best = i; });
  return best;
}
// rewrites one task line in its note; fn gets the line and returns the new one
async function writeLine(r, fn) {
  const f = app.vault.getAbstractFileByPath(r.path);
  if (!f) { notify(`Note not found: ${r.path}`); return false; }
  let ok = false;
  await app.vault.process(f, data => {
    const L = data.split("\n"), j = findLine(L, r);
    if (j < 0) return data;
    L[j] = fn(L[j]); ok = true;
    return L.join("\n");
  });
  if (!ok) notify("That task changed in its note. Reopen this page to refresh.");
  return ok;
}
function setDate(line, emoji, date) {
  const out = line.replace(new RegExp(`\\s*${emoji} \\d{4}-\\d{2}-\\d{2}`, "u"), "");
  if (!date) return out;
  const m = out.match(/\s\^[\w-]+\s*$/);
  return m ? `${out.slice(0, m.index)} ${emoji} ${date}${out.slice(m.index)}` : `${out.trimEnd()} ${emoji} ${date}`;
}
// Plans a task in the week starting `monday` (null: not planned). It keeps its weekday, and a task spread over days
// (🛫 before ⏳) keeps its length; 📅 is never touched.
function planInWeek(line, monday) {
  const sched = dateOf(line, "⏳"), start = dateOf(line, "🛫");
  const spread = !!(sched && start && start < sched);
  if (!monday) return spread ? setDate(setDate(line, "🛫", null), "⏳", null) : setDate(line, "⏳", null);
  const target = sched ? addDays(monday, (asDate(sched).getDay() + 6) % 7) : monday;
  if (!sched) return setDate(line, "⏳", target);
  const n = days(sched, target);
  return spread ? setDate(setDate(line, "🛫", addDays(start, n)), "⏳", target) : setDate(line, "⏳", target);
}

const S = (window.__ex3cStudyYear ??= { year: null, term: null, edit: null, picked: null });
const years = ex3c.studyYears();
const root = dv.container.createEl("div", { cls: "syw" });
root.createEl("style", { text: `
.syw { font-size: 13px; }
.syw-head { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-bottom: 6px; }
.syw-now { font-weight: 600; }
.syw-sub { color: var(--text-muted); font-size: 12px; }
.syw-chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 6px 0; }
.syw-chips button.is-on { background: var(--interactive-accent); color: var(--text-on-accent); }
.syw-scroll { overflow-x: auto; border: 1px solid var(--background-modifier-border); border-radius: 8px; }
.syw-grid { border-collapse: separate; border-spacing: 0; font-size: 12px; }
.syw-grid th, .syw-grid td { border-right: 1px solid var(--background-modifier-border); border-bottom: 1px solid var(--background-modifier-border); vertical-align: top; padding: 4px; min-width: 96px; max-width: 140px; }
.syw-grid th { font-weight: 600; text-align: left; background: var(--background-secondary); position: sticky; top: 0; }
.syw-grid .syw-name { position: sticky; left: 0; z-index: 1; background: var(--background-secondary); min-width: 110px; font-weight: 600; cursor: pointer; }
.syw-grid th.syw-name { z-index: 2; }
.syw-grid .is-now { box-shadow: inset 0 0 0 2px var(--interactive-accent); }
.syw-grid .is-break { background: repeating-linear-gradient(135deg, transparent 0 6px, var(--background-modifier-hover) 6px 12px); }
.syw-grid .is-drop { background: var(--background-modifier-hover); }
.syw-grid .is-target { cursor: pointer; outline: 1px dashed var(--interactive-accent); outline-offset: -3px; }
.syw-task { display: block; margin: 0 0 3px; padding: 2px 5px; border-radius: 5px; border: 1px solid var(--background-modifier-border); background: var(--background-primary); cursor: grab; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.syw-task.is-due { border-style: dashed; }
.syw-task.is-late { border-color: var(--color-red); }
.syw-task.is-picked { border-color: var(--interactive-accent); box-shadow: 0 0 0 1px var(--interactive-accent); }
.syw-hours { color: var(--text-muted); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.syw-hours.is-over { color: var(--color-orange); }
.syw-edit { border: 1px solid var(--background-modifier-border); border-radius: 8px; padding: 8px; margin: 6px 0; }
.syw-edit table { border-collapse: collapse; width: 100%; }
.syw-edit td { padding: 2px 4px; }
.syw-edit input[type=text] { width: 100%; min-width: 90px; }
.syw-edit .is-bad { color: var(--color-red); }
.syw-bar { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; align-items: center; }
@media (max-width: 600px) { .syw-edit tr { display: flex; flex-wrap: wrap; } .syw-edit td:first-child { flex: 1 0 100%; } }
` });

// ---- the year editor ----
function blankYear() {
  // a draft from the usual European academic year; nothing is written until Save
  const y = TODAY.slice(5) >= "08-01" ? +TODAY.slice(0, 4) : +TODAY.slice(0, 4) - 1;
  const firstMon = s => { let d = s; while (asDate(d).getDay() !== 1) d = addDays(d, 1); return d; };
  return {
    path: null, label: `${y}-${y + 1}`, countBreaks: false,
    terms: [{ name: "Semester 1", start: firstMon(`${y}-09-01`), end: `${y + 1}-01-31` }, { name: "Semester 2", start: firstMon(`${y + 1}-02-01`), end: `${y + 1}-07-10` }],
    breaks: [{ name: "Christmas holiday", start: firstMon(`${y}-12-20`), end: addDays(firstMon(`${y}-12-20`), 13) }],
  };
}
function nextYear(y) {
  // the same terms and holidays 52 weeks later (same weekdays), as a draft
  const sh = r => ({ name: r.name, start: addDays(r.start, 364), end: addDays(r.end, 364) });
  const m = y.label.match(/^(\d{4})-(\d{4})$/);
  return { path: null, label: m ? `${+m[1] + 1}-${+m[2] + 1}` : `${y.label} next`, countBreaks: y.countBreaks, terms: y.terms.map(sh), breaks: y.breaks.map(sh) };
}
const yearText = y => `## Terms\n${y.terms.map(r => `- ${r.name}: ${r.start} to ${r.end}`).join("\n")}\n\n## Holidays\n${y.breaks.map(r => `- ${r.name}: ${r.start} to ${r.end}`).join("\n")}\n`;
function problems(y) {
  const out = [];
  if (!y.label.trim() || /[\\/:*?"<>|#^[\]]/.test(y.label)) out.push("The year needs a name without / : * ? \" < > | # ^ [ ].");
  if (!y.terms.length) out.push("Add at least one term.");
  const names = new Set();
  for (const r of [...y.terms, ...y.breaks]) {
    if (!r.name.trim()) out.push("Every row needs a name.");
    else if (/:/.test(r.name)) out.push(`"${r.name}": a name cannot hold a colon.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.start) || !/^\d{4}-\d{2}-\d{2}$/.test(r.end)) out.push(`"${r.name || "a row"}" needs a start and an end date.`);
    else if (r.end < r.start) out.push(`"${r.name}" ends before it starts.`);
  }
  for (const r of y.terms) { const k = r.name.trim().toLowerCase(); if (names.has(k)) out.push(`Two terms are called "${r.name}".`); names.add(k); }
  return [...new Set(out)];
}
async function saveYear(y) {
  const path = `${STUDY_DIR}/${y.label.trim()} Academic year.md`;
  let f = y.path ? app.vault.getAbstractFileByPath(y.path) : null;
  const taken = [path, path.replace(/ Academic year\.md$/, " Study year.md")].find(x => app.vault.getAbstractFileByPath(x)); // the second: its name before 01-2027
  if (!f && taken) { notify(`${taken} already exists. Pick another name.`); return false; }
  y.terms.sort((a, b) => a.start.localeCompare(b.start)); y.breaks.sort((a, b) => a.start.localeCompare(b.start));
  if (!f) {
    if (!app.vault.getAbstractFileByPath(STUDY_DIR)) await app.vault.createFolder(STUDY_DIR);
    f = await app.vault.create(path, `---\ntype: study-year\narea: study\ncount_breaks: ${y.countBreaks}\n---\nTerms and holidays of this academic year. Change them on the Study tab (Academic year, Edit); the lists below are what it saves. Courses with a matching term property take their term-start and term-end from here.\n\n${yearText(y)}`);
  } else {
    await app.vault.process(f, data => {
      // replace the ## Terms and ## Holidays sections; the rest of the note stays as it is
      const L = data.split("\n"), out = [];
      let skip = false, put = false;
      for (const l of L) {
        if (/^##\s+(terms|holidays)\s*$/i.test(l)) { skip = true; if (!put) { out.push(...yearText(y).trimEnd().split("\n"), ""); put = true; } continue; }
        if (skip && /^#{1,2}\s/.test(l)) skip = false;
        if (!skip) out.push(l);
      }
      if (!put) out.push("", ...yearText(y).trimEnd().split("\n"));
      return out.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n");
    });
    await app.fileManager.processFrontMatter(f, fm => { fm.count_breaks = y.countBreaks; });
    if (f.path !== path) await app.fileManager.renameFile(f, path);
  }
  S.year = path; S.edit = null;
  const n = await ex3c.syncCourseTerms?.();
  notify(`Academic year saved${n ? `; ${n} course${n === 1 ? "" : "s"} took the new term dates` : ""}.`);
  return true;
}
function editor(box) {
  const y = S.edit;
  const ed = box.createEl("div", { cls: "syw-edit" });
  const top = ed.createEl("div", { cls: "syw-bar" });
  top.createEl("span", { text: "Year" });
  const nm = top.createEl("input", { type: "text", value: y.label, attr: { style: "width:120px", "aria-label": "Name of the academic year" } });
  nm.addEventListener("input", () => { y.label = nm.value; });
  const cbL = top.createEl("label", { cls: "syw-sub" });
  const cb = cbL.createEl("input", { type: "checkbox" }); cb.checked = y.countBreaks;
  cbL.appendText(" count holiday weeks in the week numbers");
  cb.addEventListener("change", () => { y.countBreaks = cb.checked; });
  for (const [key, title, word] of [["terms", "Terms", "term"], ["breaks", "Holidays", "holiday"]]) {
    ed.createEl("div", { text: title, attr: { style: "font-weight:600;margin-top:6px" } });
    const t = ed.createEl("table");
    y[key].forEach((r, i) => {
      const tr = t.createEl("tr");
      const n = tr.createEl("td").createEl("input", { type: "text", value: r.name, attr: { placeholder: key === "terms" ? "Semester 1, Period 2, Block A ..." : "Autumn break, Christmas ...", "aria-label": `${word} name` } });
      n.addEventListener("input", () => { r.name = n.value; });
      for (const k of ["start", "end"]) {
        const td = tr.createEl("td"); td.createEl("span", { cls: "syw-sub", text: k === "start" ? "from " : "to " });
        const d = td.createEl("input", { type: "date", value: r[k], attr: { "aria-label": `${word} ${k}` } });
        d.addEventListener("change", () => { r[k] = d.value; });
      }
      const x = tr.createEl("td").createEl("button", { text: "×", attr: { "aria-label": `Remove this ${word}` } });
      x.addEventListener("click", () => { y[key].splice(i, 1); draw(); });
    });
    const add = ed.createEl("button", { text: `+ ${word[0].toUpperCase()}${word.slice(1)}` });
    add.addEventListener("click", () => {
      const last = y[key][y[key].length - 1] ?? y.terms[y.terms.length - 1];
      const s = last ? addDays(last.end, 1) : TODAY;
      y[key].push({ name: "", start: s, end: addDays(s, key === "terms" ? 139 : 6) }); draw();
    });
  }
  const bad = ed.createEl("div", { cls: "is-bad" });
  const bar = ed.createEl("div", { cls: "syw-bar" });
  const save = bar.createEl("button", { text: "Save", cls: "mod-cta" });
  save.addEventListener("click", async () => {
    const p = problems(y);
    if (p.length) { bad.setText(p.join(" ")); return; }
    save.disabled = true;
    if (!(await saveYear(y))) save.disabled = false;
  });
  bar.createEl("button", { text: "Cancel" }).addEventListener("click", () => { S.edit = null; draw(); });
  bar.createEl("span", { cls: "syw-sub", text: "A week counts as holiday when all its weekdays in the term are in a holiday." });
}

// ---- the week grid ----
function courseTasks(c) {
  const lectures = dv.pages().where(p => p.course?.path === c.file.path && (p.file.tags ?? []).includes("#lecture")).array();
  return [c, ...lectures].flatMap(p => p.file.tasks.array().map(t => ({ t, path: p.file.path }))).filter(x => x.t.text.trim());
}
function grid(box, year, term) {
  const weeks = ex3c.studyTermWeeks(year, term);
  const wkey = s => (s ? mondayOf(s) : null);
  const inTerm = c => {
    const t = ex3c.studyTermOf(c, years);
    if (t) return t.name === term.name && t.start === term.start;
    const s = str(c["term-start"]), e = str(c["term-end"]) || s;
    return !!s && s <= term.end && e >= term.start;
  };
  const courses = dv.pages().where(p => p.kind === "course" && !/(^|\/)(templates|\.trash)\//i.test(p.file.path) && !/^(done|archived)$/i.test(String(p.status ?? "")) && !(p.file.tags ?? []).includes("#example")).array().filter(inTerm)
    .sort((a, b) => String(a.course ?? a.file.name).localeCompare(String(b.course ?? b.file.name)));
  const hint = box.createEl("div", { cls: "syw-sub", attr: { style: "margin:4px 0" } });
  if (!courses.length) { hint.setText(`No courses in ${term.name} yet. Give a course note term: ${term.name} (or term dates inside it); its tasks then show here week by week.`); return; }
  const picked = S.picked;
  if (picked) {
    hint.empty();
    hint.appendText(`Moving "${picked.text}". Tap a week in its row to plan it there, or `);
    const c = hint.createEl("a", { text: "cancel", attr: { style: "cursor:pointer" } });
    c.addEventListener("click", () => { S.picked = null; draw(); });
    hint.appendText(" · ");
    const o = hint.createEl("a", { text: "open the task", attr: { style: "cursor:pointer" } });
    o.addEventListener("click", () => app.workspace.openLinkText(picked.path, "", false, { eState: { line: picked.line } }));
  } else hint.setText("Each task sits in the week it is scheduled (⏳), or, dashed, in the week it is due (📅). Drag a task to another week, or tap it and then tap a week, to schedule it there; the deadline stays.");
  const scroll = box.createEl("div", { cls: "syw-scroll" });
  const table = scroll.createEl("table", { cls: "syw-grid" });
  const hr = table.createEl("tr");
  hr.createEl("th", { cls: "syw-name", text: term.name });
  hr.createEl("th", { text: "Unscheduled" });
  const nowCol = weeks.findIndex(w => w.monday === mondayOf(TODAY));
  weeks.forEach((w, i) => {
    const th = hr.createEl("th", { cls: `${i === nowCol ? "is-now" : ""} ${w.brk ? "is-break" : ""}` });
    th.createEl("div", { text: w.brk ? (w.n ? `${w.n} · ${w.brk}` : w.brk) : `Week ${w.n}` });
    th.createEl("div", { cls: "syw-sub", text: `${dm(w.monday)} to ${dm(addDays(w.monday, 6))}` });
  });
  const totals = Array(weeks.length + 1).fill(0);
  const move = async (x, monday) => {
    S.picked = null;
    const ok = await writeLine({ path: x.path, line: x.line, raw: x.raw }, l => planInWeek(l, monday));
    if (ok && monday && x.due && addDays(monday, 6) > x.due && mondayOf(x.due) < monday) notify(`Scheduled after its deadline (${dmy(x.due)}).`);
    if (!ok) draw();
  };
  for (const c of courses) {
    const tr = table.createEl("tr");
    const nameTd = tr.createEl("td", { cls: "syw-name", text: c.course ?? c.file.name, attr: { title: "Open the course note" } });
    nameTd.addEventListener("click", () => app.workspace.openLinkText(c.file.path, "", false));
    const target = (Number(c["hours-per-week"]) || 0) * 60;
    if (target) nameTd.createEl("div", { cls: "syw-sub", text: `${c["hours-per-week"]}h a week` });
    const cells = [], mins = Array(weeks.length + 1).fill(0), doneN = Array(weeks.length).fill(0);
    const col = monday => { if (!monday) return 0; const i = weeks.findIndex(w => w.monday === monday); return i < 0 ? -1 : i + 1; };
    for (let i = 0; i <= weeks.length; i++) {
      const td = tr.createEl("td", { cls: i && weeks[i - 1].brk ? "is-break" : "" });
      if (i && i - 1 === nowCol) td.addClass("is-now");
      const monday = i ? weeks[i - 1].monday : null;
      if (picked && picked.course === c.file.path) {
        td.addClass("is-target");
        td.addEventListener("click", e => { if (e.target.closest(".syw-task")) return; void move(picked, monday); });
      }
      td.addEventListener("dragover", e => { if (S.dragging?.course === c.file.path) { e.preventDefault(); td.addClass("is-drop"); } });
      td.addEventListener("dragleave", () => td.removeClass("is-drop"));
      td.addEventListener("drop", e => { e.preventDefault(); td.removeClass("is-drop"); const x = S.dragging; S.dragging = null; if (x && x.course === c.file.path) void move(x, monday); });
      cells.push(td);
    }
    for (const { t, path } of courseTasks(c)) {
      const raw = t.text, sched = dateOf(raw, "⏳"), due = dateOf(raw, "📅");
      if (t.completed) { const k = col(wkey(dateOf(raw, "✅"))); if (k > 0) doneN[k - 1]++; continue; }
      if (t.status === "-") continue;
      const k = col(wkey(sched ?? due));
      if (k < 0) continue; // planned or due outside this term
      const est = parseEst(t.est ?? raw.match(/\[est::\s*([^\]]+)\]/)?.[1]) ?? 15;
      mins[k] += est;
      const x = { path, line: t.line, raw: `- [${t.status}] ${raw}`, text: label(raw), due, course: c.file.path };
      const chip = cells[k].createEl("span", { cls: `syw-task${!sched && due ? " is-due" : ""}${due && due < TODAY ? " is-late" : ""}${picked && picked.line === x.line && picked.path === x.path ? " is-picked" : ""}`, text: `${due && k === col(wkey(due)) ? "⚑ " : ""}${x.text}`, attr: { draggable: "true", title: `${x.text}${sched ? `\nscheduled ${dmy(sched)}` : ""}${due ? `\ndue ${dmy(due)}` : ""}\n${fmt(est)}` } });
      // a planned task still shows its deadline in the week it is due
      const kd = due && sched ? col(wkey(due)) : 0;
      if (kd > 0 && kd !== k) cells[kd].createEl("div", { cls: "syw-hours", text: `⚑ due: ${x.text}`, attr: { title: `due ${dmy(due)}, scheduled ${dmy(sched)}` } });
      chip.addEventListener("dragstart", e => { S.dragging = x; e.dataTransfer?.setData("text/plain", x.text); });
      chip.addEventListener("click", e => { e.stopPropagation(); S.picked = picked && picked.line === x.line && picked.path === x.path ? null : x; draw(); });
      chip.addEventListener("dblclick", () => app.workspace.openLinkText(path, "", false, { eState: { line: t.line } }));
    }
    cells.forEach((td, i) => {
      totals[i] += mins[i];
      if (!i) { if (mins[0]) td.createEl("div", { cls: "syw-hours", text: fmt(mins[0]) }); return; }
      const goal = weeks[i - 1].brk ? 0 : target; // no study target in a holiday week
      if (!mins[i] && !doneN[i - 1] && !goal) return;
      td.createEl("div", { cls: `syw-hours${goal && mins[i] > goal ? " is-over" : ""}`, text: `${fmt(mins[i])}${goal ? ` of ${fmt(goal)}` : ""}${doneN[i - 1] ? ` · ✓ ${doneN[i - 1]}` : ""}` });
    });
  }
  const tt = table.createEl("tr");
  tt.createEl("td", { cls: "syw-name", text: "All courses" });
  totals.forEach((m, i) => tt.createEl("td", { cls: `syw-hours${i && i - 1 === nowCol ? " is-now" : ""}`, text: m ? fmt(m) : "" }));
  // open on the current week
  // open with last week and this week in view, right of the course names
  if (nowCol > 0) window.setTimeout(() => { const th = hr.children[nowCol + 2], prev = hr.children[nowCol + 1]; if (th) scroll.scrollLeft = Math.max(0, prev.offsetLeft - hr.children[0].offsetWidth); }, 0);
}

function draw() {
  root.querySelectorAll(":scope > :not(style)").forEach(e => e.remove());
  const box = root.createEl("div");
  const now = ex3c.studyWeek(TODAY);
  if (S.edit) { editor(box); return; }
  if (!years.length) {
    box.createEl("p", { cls: "syw-sub", text: "No academic year yet. Set your terms and holidays once: week numbers, the week grid below and your courses' term dates follow them." });
    box.createEl("button", { text: "Set up the academic year", cls: "mod-cta" }).addEventListener("click", () => { S.edit = blankYear(); draw(); });
    return;
  }
  const year = years.find(y => y.path === S.year) ?? now?.year ?? years.find(y => (y.terms[y.terms.length - 1]?.end ?? "") >= TODAY) ?? years[years.length - 1];
  const head = box.createEl("div", { cls: "syw-head" });
  if (years.length > 1) {
    const sel = head.createEl("select", { attr: { "aria-label": "Academic year" } });
    for (const y of years) sel.createEl("option", { text: y.label, value: y.path }).selected = y.path === year.path;
    sel.addEventListener("change", () => { S.year = sel.value; S.term = null; S.picked = null; draw(); });
  } else head.createEl("span", { text: year.label, attr: { style: "font-weight:600" } });
  head.createEl("span", { cls: "syw-now", text: now ? `Today: ${now.label}` : "Today is outside the academic year" });
  head.createEl("button", { text: "Edit" }).addEventListener("click", () => { S.edit = JSON.parse(JSON.stringify({ path: year.path, label: year.label, countBreaks: year.countBreaks, terms: year.terms, breaks: year.breaks })); draw(); });
  head.createEl("button", { text: "+ Next year", attr: { title: "A new academic year with the same terms and holidays 52 weeks later, to adjust before saving" } }).addEventListener("click", () => { S.edit = nextYear(years[years.length - 1]); draw(); });
  head.createEl("a", { text: "Open note", attr: { style: "cursor:pointer" } }).addEventListener("click", () => app.workspace.openLinkText(year.path, "", false));
  if (!year.terms.length) { box.createEl("p", { cls: "syw-sub", text: "This academic year has no terms yet. Press Edit to add them." }); return; }
  const chips = box.createEl("div", { cls: "syw-chips" });
  const cur = year.terms.find(t => t.name === S.term) ?? (now?.year.path === year.path && now.term ? year.terms.find(t => t.name === now.term.name) : null) ?? year.terms.find(t => t.end >= TODAY) ?? year.terms[0];
  for (const t of year.terms) {
    const b = chips.createEl("button", { cls: t === cur ? "is-on" : "", text: `${t.name} · ${dm(t.start)} to ${dm(t.end)}` });
    b.addEventListener("click", () => { S.term = t.name; S.picked = null; draw(); });
  }
  const hol = year.breaks.filter(b => b.end >= cur.start && b.start <= cur.end);
  if (hol.length) chips.createEl("span", { cls: "syw-sub", text: `Holidays: ${hol.map(b => `${b.name} ${dm(b.start)} to ${dm(b.end)}`).join(", ")}` });
  grid(box, year, cur);
}
draw();
