import { supabase } from "../supabase-client.js";
import { addSectionButton, showToast, createCell, setEmptyState } from "./ui.js";

const state = {
  user: null,
  profile: null,
  children: [],
  selectedChild: null,
  grades: [],
  channels: []
};

function fmt(value) {
  return Number(value || 0).toLocaleString("fa-IR", { maximumFractionDigits: 2 });
}

function updateText(node, value) {
  if (node) node.textContent = value;
}

function statusText(status) {
  return ({
    present: "حاضر",
    absent: "غایب",
    late: "تأخیر",
    excused: "موجه",
    unpaid: "پرداخت‌نشده",
    partial: "پرداخت ناقص",
    paid: "پرداخت‌شده",
    overdue: "معوق",
    pending: "در انتظار",
    submitted: "ارسال‌شده",
    reviewed: "بررسی‌شده",
    late_submission: "ارسال با تأخیر"
  })[status] || status || "—";
}

function statusClass(status) {
  if (["present", "paid", "reviewed", "submitted"].includes(status)) return "status-green";
  if (["late", "partial", "pending"].includes(status)) return "status-yellow";
  return "status-red";
}

function renderTable(section, rows, headers, emptyMessage, renderRow) {
  const table = section?.querySelector("table");
  const tbody = table?.querySelector("tbody");
  if (!table || !tbody) return;

  const headerRow = table.querySelector("thead tr");
  if (headerRow && headers) {
    headerRow.replaceChildren();
    headers.forEach((value) => {
      const th = document.createElement("th");
      th.textContent = value;
      headerRow.append(th);
    });
  }

  if (!rows.length) {
    setEmptyState(tbody, headers?.length || 1, emptyMessage);
    return;
  }

  tbody.replaceChildren();
  rows.forEach((item) => tbody.append(renderRow(item)));
}

function makeStatus(value) {
  const span = document.createElement("span");
  span.className = `pill ${statusClass(value)}`;
  span.textContent = statusText(value);
  return span;
}

async function loadParentAndChildren() {
  const [profileResult, linkResult] = await Promise.all([
    supabase.from("profiles").select("full_name,phone").eq("id", state.user.id).maybeSingle(),
    supabase.from("student_guardians").select("student_id,relationship,is_primary").eq("guardian_profile_id", state.user.id)
  ]);
  if (profileResult.error) throw profileResult.error;
  if (linkResult.error) throw linkResult.error;

  state.profile = profileResult.data;
  const studentIds = (linkResult.data || []).map((item) => item.student_id);

  if (!studentIds.length) {
    state.children = [];
    renderNoChildren();
    return;
  }

  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id,profile_id,student_number,class_id,status")
    .in("id", studentIds);

  if (studentsError) throw studentsError;

  const profileIds = [...new Set((students || []).map((item) => item.profile_id))];
  const classIds = [...new Set((students || []).map((item) => item.class_id).filter(Boolean))];

  const [profilesResult, classesResult] = await Promise.all([
    profileIds.length
      ? supabase.from("profiles").select("id,full_name").in("id", profileIds)
      : Promise.resolve({ data: [], error: null }),
    classIds.length
      ? supabase.from("school_classes").select("id,name,grade_level,academic_year").in("id", classIds)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (profilesResult.error) throw profilesResult.error;
  if (classesResult.error) throw classesResult.error;

  const names = new Map((profilesResult.data || []).map((item) => [item.id, item.full_name]));
  const classes = new Map((classesResult.data || []).map((item) => [item.id, item]));

  state.children = (students || []).map((item) => ({
    ...item,
    full_name: names.get(item.profile_id) || "دانش‌آموز",
    school_class: classes.get(item.class_id) || null
  }));

  const preferred = (linkResult.data || []).find((item) => item.is_primary)?.student_id;
  state.selectedChild =
    state.children.find((item) => item.id === preferred) ||
    state.children[0] ||
    null;

  renderChildSelector();
  renderChildIdentity();
}

function renderNoChildren() {
  const section = document.querySelector("#dashboard");
  if (!section) return;

  let note = section.querySelector("[data-no-linked-child]");
  if (!note) {
    note = document.createElement("div");
    note.className = "app-data-panel";
    note.dataset.noLinkedChild = "true";
    const title = document.createElement("h3");
    title.className = "app-data-panel-title";
    title.textContent = "هنوز فرزندی به این حساب متصل نشده است";
    const body = document.createElement("p");
    body.textContent = "مدیر مدرسه باید حساب والد را به پرونده دانش‌آموز متصل کند. پس از اتصال، کارنامه و سایر اطلاعات اینجا نمایش داده می‌شود.";
    note.append(title, body);
    section.append(note);
  }
  [
    "#attendance",
    "#grades",
    "#schedule",
    "#homework",
    "#finance"
  ].forEach((selector) => {
    const target = document.querySelector(selector);
    if (!target) return;
    let placeholder = target.querySelector("[data-child-not-linked]");
    if (!placeholder) {
      placeholder = document.createElement("p");
      placeholder.className = "app-empty-state";
      placeholder.dataset.childNotLinked = "true";
      placeholder.textContent = "برای نمایش این بخش، ابتدا باید دانش‌آموزی به حساب والد متصل شود.";
      target.append(placeholder);
    }
  });
}

function renderChildSelector() {
  const dashboard = document.querySelector("#dashboard");
  const welcome = dashboard?.querySelector(".welcome");
  if (!dashboard || !welcome || !state.children.length) return;

  let selector = dashboard.querySelector("[data-child-selector]");
  if (!selector) {
    selector = document.createElement("label");
    selector.className = "app-child-selector";
    selector.dataset.childSelector = "true";
    const text = document.createElement("span");
    text.textContent = "انتخاب فرزند";
    const select = document.createElement("select");
    select.className = "app-modal-input";
    select.addEventListener("change", async () => {
      const child = state.children.find((item) => item.id === select.value);
      if (!child) return;
      state.selectedChild = child;
      renderChildIdentity();
      await refreshSelectedChild();
    });
    selector.append(text, select);
    welcome.append(selector);
  }

  const select = selector.querySelector("select");
  select.replaceChildren();
  state.children.forEach((child) => {
    const option = document.createElement("option");
    option.value = child.id;
    option.textContent = child.full_name;
    option.selected = child.id === state.selectedChild?.id;
    select.append(option);
  });

  selector.hidden = state.children.length < 2;
}

function renderChildIdentity() {
  const child = state.selectedChild;
  if (!child) return;

  const welcomeTitle = document.querySelector("#dashboard .welcome h2");
  updateText(welcomeTitle, `سلام، ${state.profile?.full_name || "والد گرامی"} 👋`);

  const childChip = document.querySelector("#dashboard .welcome .tags .pill");
  updateText(childChip, child.school_class
    ? `${child.full_name} · پایه ${child.school_class.grade_level} · کلاس ${child.school_class.name}`
    : `${child.full_name} · بدون کلاس`);

  const topChild = document.querySelector(".top-actions .top-button");
  updateText(topChild, `👦 ${child.full_name}`);

  const profileName = document.querySelector("#profile .section-heading");
  const profileText = profileName?.parentElement?.querySelector(".card strong");
  updateText(profileText, child.full_name);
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

function printChildReport() {
  const child = state.selectedChild;
  if (!child || !state.grades.length) {
    showToast("برای این دانش‌آموز هنوز نمره‌ای ثبت نشده است.", "error");
    return;
  }

  const average = state.grades.reduce(
    (sum, item) => sum + Number(item.score) / Number(item.max_score) * 20,
    0
  ) / state.grades.length;

  const rows = state.grades.map((item) => `
    <tr>
      <td>${escapeHtml(item.subject_name || "—")}</td>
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
<title>کارنامه ${escapeHtml(child.full_name)}</title>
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
  <h1>گزارش تحصیلی فرزند</h1>
  <p>سامانه مدیریت مدرسه هوشمند</p>
  <div class="meta">
    <span>نام دانش‌آموز: ${escapeHtml(child.full_name)}</span>
    <span>شماره دانش‌آموزی: ${escapeHtml(child.student_number)}</span>
    <span>کلاس: ${escapeHtml(child.school_class?.name || "—")}</span>
    <span>معدل نمرات ثبت‌شده: ${escapeHtml(fmt(average))} از ۲۰</span>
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

async function loadChildGrades() {
  const child = state.selectedChild;
  const section = document.querySelector("#grades");
  if (!child || !section) return;

  const { data, error } = await supabase
    .from("grades")
    .select("id,subject_id,assessment_title,term,score,max_score,graded_at")
    .eq("student_id", child.id)
    .order("graded_at", { ascending: false });

  if (error) throw error;
  state.grades = data || [];

  const subjectIds = [...new Set((data || []).map((item) => item.subject_id))];
  const subjectResult = subjectIds.length
    ? await supabase.from("subjects").select("id,name").in("id", subjectIds)
    : { data: [], error: null };
  if (subjectResult.error) throw subjectResult.error;
  const subjects = new Map((subjectResult.data || []).map((item) => [item.id, item.name]));
  state.grades = (data || []).map((item) => ({
    ...item,
    subject_name: subjects.get(item.subject_id) || "—"
  }));

  const average = data?.length
    ? data.reduce((sum, item) => sum + Number(item.score) / Number(item.max_score) * 20, 0) / data.length
    : 0;

  const perSubject = new Map();
  (data || []).forEach((item) => {
    const current = perSubject.get(item.subject_id) || { sum: 0, count: 0 };
    current.sum += Number(item.score) / Number(item.max_score) * 20;
    current.count += 1;
    perSubject.set(item.subject_id, current);
  });
  const progressCard = Array.from(document.querySelectorAll("#dashboard .card"))
    .find((item) => item.querySelector("h3")?.textContent.includes("وضعیت دروس"));
  const progressBody = progressCard?.querySelector(".card-body");
  if (progressBody) {
    progressBody.replaceChildren();
    const entries = [...perSubject.entries()].map(([id, value]) => ({
      name: subjects.get(id) || "درس",
      score: value.sum / value.count
    })).sort((a, b) => b.score - a.score);

    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "app-empty-state";
      empty.textContent = "پس از ثبت نمره، تحلیل عملکرد دروس نمایش داده می‌شود.";
      progressBody.append(empty);
    } else {
      entries.forEach((item) => {
        const row = document.createElement("div");
        row.className = "progress-item";
        const name = document.createElement("span");
        name.textContent = item.name;
        const progress = document.createElement("div");
        progress.className = "progress";
        const fill = document.createElement("span");
        fill.style.width = `${Math.max(0, Math.min(100, item.score / 20 * 100))}%`;
        progress.append(fill);
        const score = document.createElement("span");
        score.className = "score";
        score.textContent = fmt(item.score);
        row.append(name, progress, score);
        progressBody.append(row);
      });
    }
  }

  const gradeCards = section.querySelectorAll(".grade-cards .grade-card strong");
  if (gradeCards[0]) gradeCards[0].textContent = data?.length ? fmt(average) : "—";
  const dashboardStats = document.querySelectorAll("#dashboard .grid.stats .stat-value");
  if (dashboardStats[0]) dashboardStats[0].textContent = data?.length ? fmt(average) : "—";

  renderTable(
    section,
    data || [],
    ["درس", "عنوان ارزیابی", "نمره", "از", "تاریخ ثبت"],
    "هنوز نمره‌ای برای این دانش‌آموز ثبت نشده است.",
    (item) => {
      const row = document.createElement("tr");
      row.append(
        createCell(subjects.get(item.subject_id) || "—"),
        createCell(item.assessment_title),
        createCell(fmt(item.score)),
        createCell(fmt(item.max_score)),
        createCell(new Date(item.graded_at).toLocaleDateString("fa-IR"))
      );
      return row;
    }
  );
  addSectionButton(section, "چاپ گزارش تحصیلی / PDF", printChildReport, { id: "print-parent-report" });
}

async function loadChildAttendance() {
  const child = state.selectedChild;
  const section = document.querySelector("#attendance");
  if (!child || !section) return;

  const { data, error } = await supabase
    .from("attendance_records")
    .select("id,attendance_date,status,note")
    .eq("student_id", child.id)
    .order("attendance_date", { ascending: false })
    .limit(180);

  if (error) throw error;

  const rows = data || [];
  const count = (value) => rows.filter((item) => item.status === value).length;
  const statValues = section.querySelectorAll(".grid.stats .stat-value");
  if (statValues[0]) statValues[0].textContent = count("present").toLocaleString("fa-IR");
  if (statValues[1]) statValues[1].textContent = (count("absent") + count("excused")).toLocaleString("fa-IR");
  if (statValues[2]) statValues[2].textContent = count("late").toLocaleString("fa-IR");
  if (statValues[3]) {
    const total = rows.length;
    statValues[3].textContent = total
      ? `${Math.round((count("present") / total) * 100).toLocaleString("fa-IR")}٪`
      : "—";
  }
  const dashboardStats = document.querySelectorAll("#dashboard .grid.stats .stat-value");
  if (dashboardStats[1]) {
    dashboardStats[1].textContent = rows.length
      ? `${Math.round((count("present") / rows.length) * 100).toLocaleString("fa-IR")}٪`
      : "—";
  }

  renderTable(
    section,
    rows,
    ["تاریخ", "وضعیت", "توضیحات"],
    "هنوز گزارشی از حضور و غیاب ثبت نشده است.",
    (item) => {
      const row = document.createElement("tr");
      const status = document.createElement("td");
      status.append(makeStatus(item.status));
      row.append(
        createCell(new Date(item.attendance_date + "T12:00:00").toLocaleDateString("fa-IR")),
        status,
        createCell(item.note || "—")
      );
      return row;
    }
  );
}

async function loadChildSchedule() {
  const child = state.selectedChild;
  const section = document.querySelector("#schedule");
  if (!child || !section) return;

  if (!child.class_id) {
    renderTable(section, [], ["ساعت", "روز", "درس", "کلاس"], "برای این فرزند هنوز کلاسی تعیین نشده است.", () => document.createElement("tr"));
    return;
  }

  const { data, error } = await supabase
    .from("schedule_entries")
    .select("id,day_of_week,starts_at,ends_at,room,subject_id")
    .eq("class_id", child.class_id)
    .order("day_of_week")
    .order("starts_at");
  if (error) throw error;

  const subjectIds = [...new Set((data || []).map((item) => item.subject_id))];
  const subjectResult = subjectIds.length
    ? await supabase.from("subjects").select("id,name").in("id", subjectIds)
    : { data: [], error: null };
  if (subjectResult.error) throw subjectResult.error;
  const subjects = new Map((subjectResult.data || []).map((item) => [item.id, item.name]));
  const days = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];

  const todayRows = (data || []).filter((item) => item.day_of_week === new Date().getDay());
  const dashboardTableBody = document.querySelector("#dashboard .grid.dashboard-grid table tbody");
  if (dashboardTableBody) {
    dashboardTableBody.replaceChildren();
    if (!todayRows.length) {
      setEmptyState(dashboardTableBody, 3, "برای امروز جلسه‌ای ثبت نشده است.");
    } else {
      todayRows.forEach((item) => {
        const row = document.createElement("tr");
        row.append(
          createCell(String(item.starts_at).slice(0, 5)),
          createCell(subjects.get(item.subject_id) || "—"),
          createCell(item.room || child.school_class?.name || "—")
        );
        dashboardTableBody.append(row);
      });
    }
  }

  renderTable(
    section,
    data || [],
    ["روز", "ساعت شروع", "ساعت پایان", "درس", "کلاس"],
    "هنوز برنامه هفتگی برای این کلاس ثبت نشده است.",
    (item) => {
      const row = document.createElement("tr");
      row.append(
        createCell(days[item.day_of_week] || "—"),
        createCell(String(item.starts_at).slice(0, 5)),
        createCell(String(item.ends_at).slice(0, 5)),
        createCell(subjects.get(item.subject_id) || "—"),
        createCell(item.room || child.school_class?.name || "—")
      );
      return row;
    }
  );
}

async function loadChildHomework() {
  const child = state.selectedChild;
  const section = document.querySelector("#homework");
  if (!child || !section) return;

  if (!child.class_id) return;

  const { data, error } = await supabase
    .from("assignments")
    .select("id,title,description,due_at,subject_id")
    .eq("class_id", child.class_id)
    .order("due_at", { ascending: true });
  if (error) throw error;

  const ids = (data || []).map((item) => item.id);
  const subjectIds = [...new Set((data || []).map((item) => item.subject_id).filter(Boolean))];

  const [submissionsResult, subjectsResult] = await Promise.all([
    ids.length
      ? supabase.from("assignment_submissions").select("assignment_id,status,submitted_at").eq("student_id", child.id).in("assignment_id", ids)
      : Promise.resolve({ data: [], error: null }),
    subjectIds.length
      ? supabase.from("subjects").select("id,name").in("id", subjectIds)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (submissionsResult.error) throw submissionsResult.error;
  if (subjectsResult.error) throw subjectsResult.error;

  const submissions = new Map((submissionsResult.data || []).map((item) => [item.assignment_id, item]));
  const subjects = new Map((subjectsResult.data || []).map((item) => [item.id, item.name]));
  const dashboardStats = document.querySelectorAll("#dashboard .grid.stats .stat-value");
  const pendingCount = (data || []).filter((item) => !submissions.has(item.id)).length;
  if (dashboardStats[2]) dashboardStats[2].textContent = pendingCount.toLocaleString("fa-IR");

  let panel = section.querySelector('[data-parent-live-homework="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.parentLiveHomework = "true";
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "وضعیت تکالیف فرزند";
    panel.append(heading);
    section.append(panel);
  }

  const list = document.createElement("div");
  list.className = "app-announcement-list";
  if (!data?.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "تکلیفی برای این کلاس ثبت نشده است.";
    list.append(empty);
  } else {
    data.forEach((item) => {
      const card = document.createElement("article");
      card.className = "app-announcement-item";
      const title = document.createElement("strong");
      title.textContent = item.title;
      const desc = document.createElement("p");
      desc.textContent = item.description || "توضیحی ثبت نشده است.";
      const submission = submissions.get(item.id);
      const time = document.createElement("time");
      time.textContent = `${subjects.get(item.subject_id) || "—"} · ${submission ? statusText(submission.status) : "هنوز ارسال نشده"}`;
      card.append(title, desc, time);
      list.append(card);
    });
  }
  panel.querySelector(".app-announcement-list")?.remove();
  panel.append(list);
}

async function loadChildInvoices() {
  const child = state.selectedChild;
  const section = document.querySelector("#finance");
  if (!child || !section) return;

  const { data, error } = await supabase
    .from("fee_invoices")
    .select("id,title,description,amount,due_date,status,created_at")
    .eq("student_id", child.id)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const invoiceIds = (data || []).map((item) => item.id);
  const paymentResult = invoiceIds.length
    ? await supabase.from("payments").select("invoice_id,amount,status,paid_at").in("invoice_id", invoiceIds)
    : { data: [], error: null };
  if (paymentResult.error) throw paymentResult.error;

  const payments = new Map();
  (paymentResult.data || []).forEach((item) => {
    const list = payments.get(item.invoice_id) || [];
    list.push(item);
    payments.set(item.invoice_id, list);
  });
  const remainingBalance = (data || []).reduce((sum, invoice) => {
    const paid = (payments.get(invoice.id) || [])
      .filter((payment) => payment.status === "succeeded")
      .reduce((total, payment) => total + Number(payment.amount), 0);
    return sum + Math.max(0, Number(invoice.amount) - paid);
  }, 0);
  const dashboardStats = document.querySelectorAll("#dashboard .grid.stats .stat-value");
  if (dashboardStats[3]) dashboardStats[3].textContent = fmt(remainingBalance);

  let panel = section.querySelector('[data-parent-live-finance="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.parentLiveFinance = "true";
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "صورتحساب‌های ثبت‌شده";
    panel.append(heading);
    section.append(panel);
  }

  const table = document.createElement("table");
  table.className = "app-data-table";
  const head = document.createElement("thead");
  const header = document.createElement("tr");
  ["عنوان", "مبلغ", "مهلت پرداخت", "وضعیت", "پرداخت‌های موفق"].forEach((text) => {
    const th = document.createElement("th");
    th.textContent = text;
    header.append(th);
  });
  head.append(header);

  const tbody = document.createElement("tbody");
  if (!data?.length) {
    setEmptyState(tbody, 5, "صورتحساب جدیدی برای این فرزند ثبت نشده است.");
  } else {
    data.forEach((invoice) => {
      const paid = (payments.get(invoice.id) || [])
        .filter((payment) => payment.status === "succeeded")
        .reduce((sum, payment) => sum + Number(payment.amount), 0);
      const row = document.createElement("tr");
      const statusCell = document.createElement("td");
      statusCell.append(makeStatus(invoice.status));
      row.append(
        createCell(invoice.title),
        createCell(fmt(invoice.amount)),
        createCell(invoice.due_date ? new Date(invoice.due_date + "T12:00:00").toLocaleDateString("fa-IR") : "—"),
        statusCell,
        createCell(fmt(paid))
      );
      tbody.append(row);
    });
  }

  table.append(head, tbody);
  panel.querySelector("table")?.remove();
  panel.append(table);
}

async function loadChildAnnouncements() {
  const { data, error } = await supabase
    .from("announcements")
    .select("id,title,body,published_at")
    .order("published_at", { ascending: false })
    .limit(25);
  if (error) throw error;

  const section = document.querySelector("#notifications");
  if (!section) return;

  let panel = section.querySelector('[data-parent-live-announcements="true"]');
  if (!panel) {
    panel = document.createElement("div");
    panel.className = "app-data-panel";
    panel.dataset.parentLiveAnnouncements = "true";
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "اطلاعیه‌های منتشرشده";
    panel.append(heading);
    section.append(panel);
  }

  const list = document.createElement("div");
  list.className = "app-announcement-list";
  if (!data?.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "اطلاعیه جدیدی منتشر نشده است.";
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


async function loadParentNotifications() {
  const section = document.querySelector("#notifications");
  if (!section) return;

  const { data, error } = await supabase
    .from("notifications")
    .select("id,title,body,category,target_url,read_at,created_at")
    .eq("recipient_id", state.user.id)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw error;

  let panel = section.querySelector('[data-parent-live-notifications="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.parentLiveNotifications = "true";
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "اعلان‌های حساب والد";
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
        await loadParentNotifications();
      });
      card.append(title, body, time, action);
      list.append(card);
    });
  }
  panel.querySelector(".app-announcement-list")?.remove();
  panel.append(list);
}

async function loadParentMessages() {
  const section = document.querySelector("#messages");
  if (!section) return;

  const { data: participation, error: participationError } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("profile_id", state.user.id);
  if (participationError) throw participationError;

  const ids = [...new Set((participation || []).map((item) => item.conversation_id))];
  const { data, error } = ids.length
    ? await supabase.from("messages").select("id,conversation_id,sender_id,body,sent_at").in("conversation_id", ids).order("sent_at", { ascending: true }).limit(80)
    : { data: [], error: null };
  if (error) throw error;

  let panel = section.querySelector('[data-parent-live-messages="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.parentLiveMessages = "true";
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = "پیام‌های متصل به حساب";
    panel.append(heading);
    section.append(panel);
  }

  const list = document.createElement("div");
  list.className = "app-announcement-list";
  if (!data?.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "هنوز گفت‌وگوی فعالی برای این حساب ثبت نشده است.";
    list.append(empty);
  } else {
    data.forEach((item) => {
      const card = document.createElement("article");
      card.className = "app-announcement-item";
      const title = document.createElement("strong");
      title.textContent = item.sender_id === state.user.id ? "پیام شما" : "پیام مدرسه";
      const body = document.createElement("p");
      body.textContent = item.body;
      const time = document.createElement("time");
      time.textContent = new Date(item.sent_at).toLocaleString("fa-IR");
      card.append(title, body, time);
      list.append(card);
    });
  }

  panel.querySelector(".app-announcement-list")?.remove();
  panel.append(list);
}

async function refreshSelectedChild() {
  if (!state.selectedChild) return;

  try {
    await Promise.all([
      loadChildGrades(),
      loadChildAttendance(),
      loadChildSchedule(),
      loadChildHomework(),
      loadChildInvoices(),
      loadChildAnnouncements(),
      loadParentNotifications(),
      loadParentMessages()
    ]);
  } catch (error) {
    console.error("Parent data refresh error:", error);
    showToast(error?.message || "بارگذاری اطلاعات فرزند انجام نشد.", "error");
  }
}

function subscribeToNotifications() {
  const channel = supabase
    .channel(`parent-notifications-${state.user.id}`)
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
        loadParentNotifications().catch((error) => console.error(error));
      }
    )
    .subscribe();

  state.channels.push(channel);
}

export async function initParentPanel(session) {
  state.user = session.user;

  try {
    await loadParentAndChildren();
    if (!state.selectedChild) {
      await Promise.all([
        loadChildAnnouncements(),
        loadParentNotifications(),
        loadParentMessages()
      ]);
      subscribeToNotifications();
      return;
    }
    await refreshSelectedChild();
    subscribeToNotifications();
  } catch (error) {
    console.error("Parent panel load error:", error);
    showToast(error?.message || "بارگذاری پنل والدین انجام نشد.", "error");
  }
}
