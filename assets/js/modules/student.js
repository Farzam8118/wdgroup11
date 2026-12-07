import { supabase } from "../supabase-client.js";
import {
  addSectionButton,
  openFormDialog,
  showToast,
  createCell,
  setEmptyState
} from "./ui.js";

const state = {
  user: null,
  profile: null,
  student: null,
  schoolClass: null,
  grades: [],
  subjects: new Map(),
  attendance: [],
  assignments: [],
  resources: [],
  subscriptions: []
};

function firstText(root, selectors) {
  for (const selector of selectors) {
    const node = root?.querySelector(selector);
    if (node) return node;
  }
  return null;
}

function replaceTableBody(section, rows, emptyMessage, headers, renderRow) {
  const table = section?.querySelector("table");
  const tbody = table?.querySelector("tbody");
  if (!table || !tbody) return;

  const headRow = table.querySelector("thead tr");
  if (headRow && headers) {
    headRow.replaceChildren();
    headers.forEach((text) => {
      const th = document.createElement("th");
      th.textContent = text;
      headRow.append(th);
    });
  }

  if (!rows.length) {
    setEmptyState(tbody, headers?.length || headRow?.children.length || 1, emptyMessage);
    return;
  }

  tbody.replaceChildren();
  rows.forEach((record) => {
    const row = renderRow(record);
    tbody.append(row);
  });
}

function updateText(node, value) {
  if (node) node.textContent = value;
}

function fmtNumber(value, digits = 2) {
  return Number(value || 0).toLocaleString("fa-IR", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0
  });
}

function gradeStatus(score, maxScore) {
  const normalized = maxScore > 0 ? (score / maxScore) * 20 : 0;
  if (normalized >= 17) return "خیلی خوب";
  if (normalized >= 12) return "قابل قبول";
  return "نیازمند تلاش";
}

function gradeStatusClass(score, maxScore) {
  const normalized = maxScore > 0 ? (score / maxScore) * 20 : 0;
  return normalized >= 17 ? "status-green" : normalized >= 12 ? "status-yellow" : "status-red";
}

async function loadStudent() {
  const { data: student, error } = await supabase
    .from("students")
    .select("id, profile_id, student_number, class_id, status, enrollment_date")
    .eq("profile_id", state.user.id)
    .maybeSingle();

  if (error) throw error;
  if (!student) {
    throw new Error("برای این حساب هنوز پرونده دانش‌آموزی ساخته نشده است.");
  }
  state.student = student;

  const [profileResult, classResult] = await Promise.all([
    supabase.from("profiles").select("full_name, phone").eq("id", state.user.id).maybeSingle(),
    student.class_id
      ? supabase.from("school_classes").select("id, name, grade_level, academic_year").eq("id", student.class_id).maybeSingle()
      : Promise.resolve({ data: null, error: null })
  ]);

  if (profileResult.error) throw profileResult.error;
  if (classResult.error) throw classResult.error;
  state.profile = profileResult.data;
  state.schoolClass = classResult.data;

  const name = state.profile?.full_name || "دانش‌آموز";
  const welcome = document.querySelector(".welcome-card h2");
  updateText(welcome, `سلام ${name} عزیز! 👋`);

  const profileName = document.querySelector("#profile h3");
  updateText(profileName, name);

  const profileNumbers = Array.from(document.querySelectorAll("#profile .info-row strong"));
  if (profileNumbers[0]) profileNumbers[0].textContent = name;
  if (profileNumbers[1]) profileNumbers[1].textContent = student.student_number;
  if (profileNumbers[2]) profileNumbers[2].textContent = state.schoolClass?.grade_level ? `پایه ${state.schoolClass.grade_level}` : "تخصیص‌نیافته";
  if (profileNumbers[3]) profileNumbers[3].textContent = state.schoolClass?.name || "تخصیص‌نیافته";

  const subtitle = document.querySelector("#profile .panel-card p");
  updateText(subtitle, state.schoolClass
    ? `دانش‌آموز پایه ${state.schoolClass.grade_level} · کلاس ${state.schoolClass.name}`
    : "هنوز کلاسی برای این پرونده ثبت نشده است");
}


function renderStudentPerformance() {
  const card = Array.from(document.querySelectorAll("#dashboard .panel-card"))
    .find((item) => item.querySelector("h3")?.textContent.includes("عملکرد درسی"));
  if (!card) return;

  const title = card.querySelector("h3");
  Array.from(card.children).forEach((child) => {
    if (child !== title) child.hidden = true;
  });

  let list = card.querySelector("[data-live-performance]");
  if (!list) {
    list = document.createElement("div");
    list.dataset.livePerformance = "true";
    card.append(list);
  }
  list.replaceChildren();

  const bySubject = new Map();
  state.grades.forEach((item) => {
    const current = bySubject.get(item.subject_id) || { sum: 0, count: 0 };
    current.sum += Number(item.score) / Number(item.max_score) * 20;
    current.count += 1;
    bySubject.set(item.subject_id, current);
  });

  const entries = [...bySubject.entries()]
    .map(([id, value]) => ({
      name: state.subjects.get(id) || "درس",
      score: value.sum / value.count
    }))
    .sort((a, b) => b.score - a.score);

  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "پس از ثبت نمره، نمودار عملکرد درسی شما نمایش داده می‌شود.";
    list.append(empty);
    return;
  }

  entries.forEach((item) => {
    const wrapper = document.createElement("div");
    wrapper.className = "mb-5";

    const label = document.createElement("div");
    label.className = "flex justify-between text-xs mb-2";
    const subject = document.createElement("span");
    subject.textContent = item.name;
    const value = document.createElement("span");
    value.className = "font-bold";
    value.textContent = `${fmtNumber(item.score)} از ۲۰`;
    label.append(subject, value);

    const track = document.createElement("div");
    track.className = "progress-track";
    const fill = document.createElement("div");
    fill.className = "progress-fill";
    fill.style.width = `${Math.max(0, Math.min(100, item.score / 20 * 100))}%`;
    track.append(fill);

    wrapper.append(label, track);
    list.append(wrapper);
  });
}

function renderTodaySchedulePreview(data, subjects) {
  const card = Array.from(document.querySelectorAll("#dashboard .panel-card"))
    .find((item) => item.querySelector("h3")?.textContent.includes("برنامه امروز"));
  const list = card?.querySelector(".space-y-3");
  if (!card || !list) return;

  const today = new Date().getDay();
  const entries = (data || []).filter((item) => item.day_of_week === today);
  list.replaceChildren();

  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "برای امروز جلسه‌ای در برنامه ثبت نشده است.";
    list.append(empty);
    return;
  }

  entries.forEach((item) => {
    const row = document.createElement("div");
    row.className = "schedule-item flex justify-between items-center";
    const info = document.createElement("div");
    const subject = document.createElement("p");
    subject.className = "font-bold text-sm";
    subject.textContent = subjects.get(item.subject_id) || "درس";
    const room = document.createElement("p");
    room.className = "text-xs muted mt-1";
    room.textContent = item.room || state.schoolClass?.name || "کلاس";
    info.append(subject, room);

    const time = document.createElement("span");
    time.className = "text-xs font-bold text-indigo-600";
    time.textContent = `${String(item.starts_at).slice(0, 5)} - ${String(item.ends_at).slice(0, 5)}`;
    row.append(info, time);
    list.append(row);
  });
}


function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function printStudentReport() {
  if (!state.grades.length) {
    showToast("برای تهیه کارنامه هنوز نمره‌ای ثبت نشده است.", "error");
    return;
  }

  const average = state.grades.reduce(
    (sum, item) => sum + Number(item.score) / Number(item.max_score) * 20,
    0
  ) / state.grades.length;

  const rows = state.grades.map((item) => `
    <tr>
      <td>${escapeHtml(state.subjects.get(item.subject_id) || "—")}</td>
      <td>${escapeHtml(item.assessment_title)}</td>
      <td>${escapeHtml(item.score)}</td>
      <td>${escapeHtml(item.max_score)}</td>
      <td>${escapeHtml(item.term)}</td>
    </tr>
  `).join("");

  const report = window.open("", "_blank");
  if (!report) {
    showToast("مرورگر پنجره گزارش را مسدود کرد؛ اجازه بازشدن پنجره را بدهید.", "error");
    return;
  }
  report.opener = null;

  report.document.write(`<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>کارنامه ${escapeHtml(state.profile?.full_name || "دانش‌آموز")}</title>
<style>
  body{font-family:Tahoma,sans-serif;color:#1b2840;padding:28px;line-height:1.9}
  h1{font-size:22px;margin:0 0 8px}
  .meta{display:flex;flex-wrap:wrap;gap:18px;margin:18px 0;padding:14px;background:#f5f7fb;border-radius:12px}
  table{width:100%;border-collapse:collapse;margin-top:18px}
  th,td{border:1px solid #dfe4ed;padding:10px;text-align:right;font-size:12px}
  th{background:#f5f7fb}
  @media print{body{padding:0}.no-print{display:none}}
</style>
</head>
<body>
  <h1>کارنامه تحصیلی</h1>
  <p>سامانه مدیریت مدرسه هوشمند</p>
  <div class="meta">
    <span>نام: ${escapeHtml(state.profile?.full_name || "—")}</span>
    <span>شماره دانش‌آموزی: ${escapeHtml(state.student.student_number)}</span>
    <span>کلاس: ${escapeHtml(state.schoolClass?.name || "—")}</span>
    <span>معدل نمرات ثبت‌شده: ${escapeHtml(fmtNumber(average))} از ۲۰</span>
  </div>
  <table>
    <thead><tr><th>درس</th><th>ارزیابی</th><th>نمره</th><th>حداکثر</th><th>دوره</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p>تاریخ تهیه: ${escapeHtml(new Date().toLocaleString("fa-IR"))}</p>
  <button class="no-print" onclick="window.print()">چاپ / ذخیره به PDF</button>
</body>
</html>`);
  report.document.close();
  report.focus();
  report.setTimeout(() => report.print(), 300);
}

async function loadGrades() {
  const section = document.querySelector("#grades");
  const { data, error } = await supabase
    .from("grades")
    .select("id, subject_id, assessment_title, term, score, max_score, graded_at, note")
    .eq("student_id", state.student.id)
    .order("graded_at", { ascending: false });

  if (error) throw error;
  state.grades = data || [];

  const subjectIds = [...new Set(state.grades.map((x) => x.subject_id))];
  const subjectResult = subjectIds.length
    ? await supabase.from("subjects").select("id, name").in("id", subjectIds)
    : { data: [], error: null };

  if (subjectResult.error) throw subjectResult.error;
  const subjects = new Map((subjectResult.data || []).map((x) => [x.id, x.name]));
  state.subjects = subjects;

  const average = state.grades.length
    ? state.grades.reduce((sum, item) => sum + (Number(item.score) / Number(item.max_score)) * 20, 0) / state.grades.length
    : 0;

  const stats = section?.querySelectorAll(".panel-card .text-2xl, .panel-card .text-lg");
  if (stats?.[0]) stats[0].textContent = state.grades.length ? fmtNumber(average) : "—";
  const dashboardStats = document.querySelectorAll("#dashboard .panel-card p.text-2xl");
  if (dashboardStats[0]) dashboardStats[0].textContent = state.grades.length ? fmtNumber(average) : "—";
  if (stats?.[1]) stats[1].textContent = `${new Set(state.grades.map((x) => x.subject_id)).size.toLocaleString("fa-IR")} درس`;
  if (stats?.[2]) stats[2].textContent = state.grades.length ? (average >= 12 ? "قابل قبول" : "نیازمند تلاش") : "ثبت نشده";

  replaceTableBody(
    section,
    state.grades,
    "هنوز نمره‌ای برای شما ثبت نشده است.",
    ["نام درس", "عنوان ارزیابی", "نمره", "از", "وضعیت"],
    (item) => {
      const row = document.createElement("tr");
      const normalized = Number(item.max_score) > 0
        ? (Number(item.score) / Number(item.max_score)) * 20
        : 0;
      const status = document.createElement("span");
      status.className = `status ${gradeStatusClass(item.score, item.max_score)}`;
      status.textContent = gradeStatus(item.score, item.max_score);
      const statusCell = document.createElement("td");
      statusCell.append(status);
      row.append(
        createCell(subjects.get(item.subject_id) || "—"),
        createCell(item.assessment_title),
        createCell(fmtNumber(item.score)),
        createCell(fmtNumber(item.max_score)),
        statusCell
      );
      return row;
    }
  );

  const termLabel = section?.querySelector(".text-xs.muted");
  if (termLabel && state.grades[0]?.term) termLabel.textContent = state.grades[0].term;
  renderStudentPerformance();
  addSectionButton(section, "چاپ کارنامه / PDF", printStudentReport, { id: "print-student-report" });
}

async function loadAttendance() {
  const section = document.querySelector("#attendance");
  const { data, error } = await supabase
    .from("attendance_records")
    .select("id, attendance_date, status, note")
    .eq("student_id", state.student.id)
    .order("attendance_date", { ascending: false })
    .limit(180);

  if (error) throw error;
  state.attendance = data || [];

  const count = (status) => state.attendance.filter((x) => x.status === status).length;
  const summaryNodes = section?.querySelectorAll(".grid .panel-card p.text-2xl");
  if (summaryNodes?.[0]) summaryNodes[0].textContent = count("present").toLocaleString("fa-IR");
  if (summaryNodes?.[1]) summaryNodes[1].textContent = (count("absent") + count("excused")).toLocaleString("fa-IR");
  if (summaryNodes?.[2]) summaryNodes[2].textContent = count("late").toLocaleString("fa-IR");
  const dashboardStats = document.querySelectorAll("#dashboard .panel-card p.text-2xl");
  const total = state.attendance.length;
  const presence = total ? Math.round((count("present") / total) * 100) : null;
  if (dashboardStats[1]) dashboardStats[1].textContent = presence === null ? "—" : `${presence.toLocaleString("fa-IR")}٪`;

  const labels = {
    present: "حاضر",
    absent: "غایب",
    late: "تأخیر",
    excused: "موجه"
  };
  replaceTableBody(
    section,
    state.attendance,
    "هنوز گزارشی از حضور و غیاب ثبت نشده است.",
    ["تاریخ", "وضعیت", "توضیحات"],
    (item) => {
      const row = document.createElement("tr");
      const status = document.createElement("span");
      status.className = `status ${item.status === "present" ? "status-green" : item.status === "late" ? "status-yellow" : "status-red"}`;
      status.textContent = labels[item.status] || item.status;
      const cell = document.createElement("td");
      cell.append(status);
      row.append(createCell(new Date(item.attendance_date + "T12:00:00").toLocaleDateString("fa-IR")), cell, createCell(item.note || "—"));
      return row;
    }
  );
}

async function loadSchedule() {
  const section = document.querySelector("#schedule");
  if (!state.student.class_id) return;

  const { data, error } = await supabase
    .from("schedule_entries")
    .select("id, day_of_week, starts_at, ends_at, room, subject_id, teacher_id")
    .eq("class_id", state.student.class_id)
    .order("day_of_week")
    .order("starts_at");

  if (error) throw error;

  const subjectIds = [...new Set((data || []).map((x) => x.subject_id))];
  const teacherIds = [...new Set((data || []).map((x) => x.teacher_id))];

  const [subjectResult, teacherResult] = await Promise.all([
    subjectIds.length ? supabase.from("subjects").select("id,name").in("id", subjectIds) : Promise.resolve({ data: [], error: null }),
    teacherIds.length ? supabase.from("profiles").select("id,full_name").in("id", teacherIds) : Promise.resolve({ data: [], error: null })
  ]);
  if (subjectResult.error) throw subjectResult.error;
  if (teacherResult.error) throw teacherResult.error;

  const subjects = new Map((subjectResult.data || []).map((x) => [x.id, x.name]));
  const teachers = new Map((teacherResult.data || []).map((x) => [x.id, x.full_name]));
  renderTodaySchedulePreview(data || [], subjects);
  const dayNames = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];

  replaceTableBody(
    section,
    data || [],
    "هنوز برنامه کلاسی برای کلاس شما ثبت نشده است.",
    ["روز", "درس", "ساعت شروع", "ساعت پایان", "معلم", "کلاس"],
    (item) => {
      const row = document.createElement("tr");
      row.append(
        createCell(dayNames[item.day_of_week] || "—"),
        createCell(subjects.get(item.subject_id) || "—"),
        createCell(String(item.starts_at).slice(0, 5)),
        createCell(String(item.ends_at).slice(0, 5)),
        createCell(teachers.get(item.teacher_id) || "—"),
        createCell(item.room || state.schoolClass?.name || "—")
      );
      return row;
    }
  );
}

async function loadAssignments() {
  const section = document.querySelector("#homework");
  if (!state.student.class_id || !section) return;

  const { data, error } = await supabase
    .from("assignments")
    .select("id, title, description, due_at, created_at, subject_id")
    .eq("class_id", state.student.class_id)
    .order("due_at", { ascending: true });

  if (error) throw error;

  const assignmentIds = (data || []).map((x) => x.id);
  const subjectIds = [...new Set((data || []).map((x) => x.subject_id).filter(Boolean))];

  const [submissionsResult, subjectsResult] = await Promise.all([
    assignmentIds.length
      ? supabase.from("assignment_submissions").select("id,assignment_id,status,submitted_at").eq("student_id", state.student.id).in("assignment_id", assignmentIds)
      : Promise.resolve({ data: [], error: null }),
    subjectIds.length
      ? supabase.from("subjects").select("id,name").in("id", subjectIds)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (submissionsResult.error) throw submissionsResult.error;
  if (subjectsResult.error) throw subjectsResult.error;

  const submissions = new Map((submissionsResult.data || []).map((x) => [x.assignment_id, x]));
  const subjects = new Map((subjectsResult.data || []).map((x) => [x.id, x.name]));
  state.assignments = (data || []).map((item) => ({
    ...item,
    submission: submissions.get(item.id) || null,
    subjectName: subjects.get(item.subject_id) || "—"
  }));
  const dashboardStats = document.querySelectorAll("#dashboard .panel-card p.text-2xl");
  const pendingCount = state.assignments.filter((item) => !item.submission).length;
  if (dashboardStats[2]) dashboardStats[2].textContent = pendingCount.toLocaleString("fa-IR");

  let panel = section.querySelector('[data-live-assignments="true"]');
  if (!panel) {
    panel = document.createElement("div");
    panel.className = "app-data-panel";
    panel.dataset.liveAssignments = "true";
    const title = document.createElement("h3");
    title.className = "app-data-panel-title";
    title.textContent = "تکالیف ثبت‌شده در سامانه";
    panel.append(title);
    section.append(panel);
  }

  const list = document.createElement("div");
  list.className = "app-announcement-list";

  if (!state.assignments.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "فعلاً تکلیفی برای کلاس شما ثبت نشده است.";
    list.append(empty);
  } else {
    state.assignments.forEach((assignment) => {
      const card = document.createElement("article");
      card.className = "app-announcement-item";

      const title = document.createElement("strong");
      title.textContent = assignment.title;

      const description = document.createElement("p");
      description.textContent = assignment.description || "توضیحی ثبت نشده است.";

      const meta = document.createElement("time");
      meta.textContent = `${assignment.subjectName} · مهلت: ${assignment.due_at ? new Date(assignment.due_at).toLocaleString("fa-IR") : "تعیین نشده"}`;

      card.append(title, description, meta);

      if (assignment.submission) {
        const status = document.createElement("p");
        status.textContent = assignment.submission.status === "reviewed" ? "ارسال شده و بررسی شده" : "پاسخ شما ارسال شده است";
        card.append(status);
      } else {
        const submitButton = document.createElement("button");
        submitButton.type = "button";
        submitButton.className = "app-action-button";
        submitButton.textContent = "ارسال پاسخ تکلیف";
        submitButton.addEventListener("click", () => submitAssignment(assignment));
        card.append(submitButton);
      }
      list.append(card);
    });
  }

  panel.querySelector(".app-announcement-list")?.remove();
  panel.append(list);
}

function submitAssignment(assignment) {
  openFormDialog({
    title: `ارسال پاسخ: ${assignment.title}`,
    fields: [
      { name: "answer", label: "متن پاسخ یا توضیحات", type: "textarea", required: true, rows: 5, fullWidth: true }
    ],
    submitText: "ارسال پاسخ",
    onSubmit: async (values) => {
      const { error } = await supabase.from("assignment_submissions").insert({
        assignment_id: assignment.id,
        student_id: state.student.id,
        answer_text: values.answer.trim(),
        status: "submitted"
      });
      if (error) throw error;
      showToast("پاسخ تکلیف ارسال شد.");
      await loadAssignments();
    }
  });
}

async function loadResources() {
  const section = document.querySelector("#resources");
  if (!section) return;

  let query = supabase
    .from("resources")
    .select("id,title,description,file_path,external_url,subject_id")
    .order("created_at", { ascending: false })
    .limit(30);

  if (state.student.class_id) {
    query = query.or(`class_id.is.null,class_id.eq.${state.student.class_id}`);
  } else {
    query = query.is("class_id", null);
  }

  const { data, error } = await query;
  if (error) throw error;
  state.resources = data || [];

  const subjectIds = [...new Set(state.resources.map((x) => x.subject_id).filter(Boolean))];
  const subjectResult = subjectIds.length
    ? await supabase.from("subjects").select("id,name").in("id", subjectIds)
    : { data: [], error: null };
  if (subjectResult.error) throw subjectResult.error;
  const subjects = new Map((subjectResult.data || []).map((x) => [x.id, x.name]));

  let panel = section.querySelector('[data-live-resources="true"]');
  if (!panel) {
    panel = document.createElement("div");
    panel.className = "app-data-panel";
    panel.dataset.liveResources = "true";
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "منابع منتشرشده";
    panel.append(heading);
    section.append(panel);
  }

  const list = document.createElement("div");
  list.className = "app-announcement-list";

  if (!state.resources.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "هنوز منبع آموزشی منتشر نشده است.";
    list.append(empty);
  } else {
    state.resources.forEach((item) => {
      const card = document.createElement("article");
      card.className = "app-announcement-item";
      const title = document.createElement("strong");
      title.textContent = item.title;
      const desc = document.createElement("p");
      desc.textContent = item.description || subjects.get(item.subject_id) || "منبع آموزشی";
      card.append(title, desc);
      const target = item.external_url || (item.file_path
        ? supabase.storage.from("school-resources").getPublicUrl(item.file_path).data.publicUrl
        : null);
      if (target) {
        const link = document.createElement("a");
        link.href = target;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "مشاهده منبع";
        card.append(link);
      }
      list.append(card);
    });
  }

  panel.querySelector(".app-announcement-list")?.remove();
  panel.append(list);
}

async function loadAnnouncements() {
  const section = document.querySelector("#notifications");
  if (!section) return;

  const { data, error } = await supabase
    .from("announcements")
    .select("id,title,body,published_at")
    .order("published_at", { ascending: false })
    .limit(30);

  if (error) throw error;

  let panel = section.querySelector('[data-live-announcements="true"]');
  if (!panel) {
    panel = document.createElement("div");
    panel.className = "app-data-panel";
    panel.dataset.liveAnnouncements = "true";
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "اطلاعیه‌های جدید";
    panel.append(heading);
    section.append(panel);
  }

  const list = document.createElement("div");
  list.className = "app-announcement-list";
  if (!data?.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "اطلاعیه جدیدی برای شما ثبت نشده است.";
    list.append(empty);
  } else {
    data.forEach((item) => {
      const card = document.createElement("article");
      card.className = "app-announcement-item";
      const title = document.createElement("strong");
      title.textContent = item.title;
      const body = document.createElement("p");
      body.textContent = item.body;
      const time = document.createElement("time");
      time.textContent = new Date(item.published_at).toLocaleString("fa-IR");
      card.append(title, body, time);
      list.append(card);
    });
  }
  panel.querySelector(".app-announcement-list")?.remove();
  panel.append(list);
}


async function loadNotifications() {
  const section = document.querySelector("#notifications");
  if (!section) return;

  const { data, error } = await supabase
    .from("notifications")
    .select("id,title,body,category,target_url,read_at,created_at")
    .eq("recipient_id", state.user.id)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw error;
  const dashboardStats = document.querySelectorAll("#dashboard .panel-card p.text-2xl");
  const unreadCount = (data || []).filter((item) => !item.read_at).length;
  if (dashboardStats[3]) dashboardStats[3].textContent = unreadCount.toLocaleString("fa-IR");

  let panel = section.querySelector('[data-live-notifications="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.liveNotifications = "true";
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "اعلان‌های حساب من";
    panel.append(heading);
    section.append(panel);
  }

  const list = document.createElement("div");
  list.className = "app-announcement-list";
  if (!data?.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "اعلان جدیدی برای حساب شما ثبت نشده است.";
    list.append(empty);
  } else {
    data.forEach((item) => {
      const card = document.createElement("article");
      card.className = "app-announcement-item";
      if (!item.read_at) card.classList.add("app-notification-unread");

      const title = document.createElement("strong");
      title.textContent = item.title;
      const body = document.createElement("p");
      body.textContent = item.body;
      const time = document.createElement("time");
      time.textContent = new Date(item.created_at).toLocaleString("fa-IR");
      const action = document.createElement("button");
      action.type = "button";
      action.className = "app-row-action";
      action.textContent = item.read_at ? "مشاهده" : "علامت‌گذاری به‌عنوان خوانده‌شده";
      action.addEventListener("click", async () => {
        if (!item.read_at) {
          const { error: updateError } = await supabase
            .from("notifications")
            .update({ read_at: new Date().toISOString() })
            .eq("id", item.id);
          if (updateError) {
            showToast(updateError.message, "error");
            return;
          }
        }
        if (item.target_url) window.location.hash = item.target_url.split("#")[1] || "";
        await loadNotifications();
      });
      card.append(title, body, time, action);
      list.append(card);
    });
  }
  panel.querySelector(".app-announcement-list")?.remove();
  panel.append(list);
}

async function loadBadges() {
  const section = document.querySelector("#dashboard");
  if (!section) return;

  const { data: earned, error } = await supabase
    .from("student_badges")
    .select("badge_id, awarded_at")
    .eq("student_id", state.student.id)
    .order("awarded_at", { ascending: false });

  if (error) throw error;

  const badgeIds = (earned || []).map((x) => x.badge_id);
  const { data: badges, error: badgesError } = badgeIds.length
    ? await supabase.from("badges").select("id,name,description,icon,points").in("id", badgeIds)
    : { data: [], error: null };

  if (badgesError) throw badgesError;
  let panel = section.querySelector('[data-live-badges="true"]');
  if (!panel) {
    panel = document.createElement("div");
    panel.className = "app-data-panel";
    panel.dataset.liveBadges = "true";
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "نشان‌های افتخار من";
    panel.append(heading);
    section.append(panel);
  }

  const list = document.createElement("div");
  list.className = "app-announcement-list";
  if (!badges?.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "هنوز نشانی برای این حساب ثبت نشده است. با تلاش و پیشرفت، نشان‌ها به شما تعلق می‌گیرند.";
    list.append(empty);
  } else {
    badges.forEach((item) => {
      const card = document.createElement("article");
      card.className = "app-announcement-item";
      const title = document.createElement("strong");
      title.textContent = item.name;
      const desc = document.createElement("p");
      desc.textContent = item.description || "";
      const points = document.createElement("time");
      points.textContent = `${Number(item.points).toLocaleString("fa-IR")} امتیاز`;
      card.append(title, desc, points);
      list.append(card);
    });
  }
  panel.querySelector(".app-announcement-list")?.remove();
  panel.append(list);
}

function subscribeToNotifications() {
  const channel = supabase
    .channel(`student-notifications-${state.user.id}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `recipient_id=eq.${state.user.id}`
      },
      (payload) => {
        showToast(payload.new?.title || "اعلان جدید دریافت شد.");
        loadAnnouncements().catch((error) => console.error(error));
        loadNotifications().catch((error) => console.error(error));
      }
    )
    .subscribe();

  state.subscriptions.push(channel);
}

export async function initStudentPanel(session) {
  state.user = session.user;

  try {
    await loadStudent();
    await Promise.all([
      loadGrades(),
      loadAttendance(),
      loadSchedule(),
      loadAssignments(),
      loadResources(),
      loadAnnouncements(),
      loadNotifications(),
      loadBadges()
    ]);
    subscribeToNotifications();
  } catch (error) {
    console.error("Student data load error:", error);
    showToast(error?.message || "بارگذاری اطلاعات دانش‌آموز انجام نشد.", "error");
  }
}
