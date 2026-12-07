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
  classes: [],
  students: [],
  subjects: [],
  teachers: [],
  attendanceRows: []
};

const roleTitles = {
  teacher: "معلم",
  parent: "والد",
  student: "دانش‌آموز"
};

function makeButton(text, onClick, className = "app-action-button") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}

function statusLabel(status) {
  return ({
    active: "فعال",
    inactive: "غیرفعال",
    graduated: "فارغ‌التحصیل",
    transferred: "انتقال‌یافته"
  })[status] || status || "—";
}

function classOptions() {
  return [
    { value: "", label: "بدون کلاس" },
    ...state.classes.map((item) => ({
      value: item.id,
      label: `${item.name} · پایه ${item.grade_level}`
    }))
  ];
}

function studentOptions() {
  return state.students.map((item) => ({
    value: item.id,
    label: `${item.full_name} · ${item.student_number}`
  }));
}

function subjectOptions() {
  return state.subjects.map((item) => ({
    value: item.id,
    label: item.name
  }));
}

async function fetchClasses() {
  const { data, error } = await supabase
    .from("school_classes")
    .select("id, name, grade_level, academic_year")
    .order("grade_level")
    .order("name");

  if (error) throw error;
  state.classes = data || [];
}

async function fetchSubjects() {
  const { data, error } = await supabase
    .from("subjects")
    .select("id, name, subject_code")
    .order("name");

  if (error) throw error;
  state.subjects = data || [];
}

async function fetchStudents() {
  const { data, error } = await supabase
    .from("students")
    .select("id, profile_id, student_number, class_id, status, enrollment_date")
    .order("created_at", { ascending: false });

  if (error) throw error;

  const students = data || [];
  const profileIds = [...new Set(students.map((item) => item.profile_id))];
  const classIds = [...new Set(students.map((item) => item.class_id).filter(Boolean))];

  const [profilesResult, classesResult] = await Promise.all([
    profileIds.length
      ? supabase.from("profiles").select("id, full_name, phone").in("id", profileIds)
      : Promise.resolve({ data: [], error: null }),
    classIds.length
      ? supabase.from("school_classes").select("id, name, grade_level").in("id", classIds)
      : Promise.resolve({ data: [], error: null })
  ]);

  if (profilesResult.error) throw profilesResult.error;
  if (classesResult.error) throw classesResult.error;

  const profilesById = new Map((profilesResult.data || []).map((item) => [item.id, item]));
  const classesById = new Map((classesResult.data || []).map((item) => [item.id, item]));

  state.students = students.map((item) => ({
    ...item,
    full_name: profilesById.get(item.profile_id)?.full_name || "بدون نام",
    phone: profilesById.get(item.profile_id)?.phone || "",
    school_class: classesById.get(item.class_id) || null
  }));
}

function ensureActionColumn(table) {
  const header = table.querySelector("thead tr");
  if (header && !header.querySelector('[data-action-heading="true"]')) {
    const th = document.createElement("th");
    th.textContent = "عملیات";
    th.dataset.actionHeading = "true";
    header.append(th);
  }
}

async function renderStudents() {
  const table = document.querySelector("#students table");
  if (!table) return;

  const tbody = table.querySelector("tbody");
  if (!tbody) return;

  ensureActionColumn(table);
  tbody.replaceChildren();

  if (!state.students.length) {
    setEmptyState(tbody, 6, "هنوز دانش‌آموزی در سامانه ثبت نشده است.");
    return;
  }

  state.students.forEach((student) => {
    const row = document.createElement("tr");

    const nameCell = createCell(student.full_name);
    const numberCell = createCell(student.student_number);
    const gradeCell = createCell(student.school_class?.grade_level ?? "—");
    const classCell = createCell(student.school_class?.name ?? "تخصیص‌نیافته");
    const statusCell = createCell(statusLabel(student.status));

    const actionCell = document.createElement("td");
    const editButton = makeButton("ویرایش", () => editStudent(student), "app-row-action");
    const statusButton = makeButton(
      student.status === "active" ? "غیرفعال‌کردن" : "فعال‌کردن",
      async () => {
        const nextStatus = student.status === "active" ? "inactive" : "active";
        const { error } = await supabase
          .from("students")
          .update({ status: nextStatus })
          .eq("id", student.id);

        if (error) {
          showToast(error.message, "error");
          return;
        }
        showToast("وضعیت دانش‌آموز به‌روزرسانی شد.");
        await fetchStudents();
        await renderStudents();
      },
      "app-row-action"
    );

    actionCell.append(editButton, statusButton);
    row.append(nameCell, numberCell, gradeCell, classCell, statusCell, actionCell);
    tbody.append(row);
  });
}

function editStudent(student) {
  openFormDialog({
    title: `ویرایش پرونده ${student.full_name}`,
    fields: [
      { name: "fullName", label: "نام و نام خانوادگی", required: true, value: student.full_name },
      { name: "studentNumber", label: "شماره دانش‌آموزی", required: true, value: student.student_number },
      { name: "phone", label: "شماره موبایل", value: student.phone || "" },
      { name: "classId", label: "کلاس", type: "select", options: classOptions(), value: student.class_id || "" }
    ],
    submitText: "ذخیره تغییرات",
    onSubmit: async (values) => {
      const { error: studentError } = await supabase
        .from("students")
        .update({
          student_number: values.studentNumber.trim(),
          class_id: values.classId || null
        })
        .eq("id", student.id);
      if (studentError) throw studentError;

      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          full_name: values.fullName.trim(),
          phone: values.phone.trim() || null
        })
        .eq("id", student.profile_id);
      if (profileError) throw profileError;

      await fetchStudents();
      await renderStudents();
      showToast("پرونده دانش‌آموز به‌روزرسانی شد.");
    }
  });
}

async function fetchDirectory(role) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, phone, created_at")
    .eq("role", role)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

function renderDirectory(section, title, records) {
  if (!section) return;

  let panel = section.querySelector(`[data-directory="${title}"]`);
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.directory = title;
    const heading = document.createElement("h3");
    heading.className = "app-data-panel-title";
    heading.textContent = title;
    panel.append(heading);
    section.append(panel);
  }

  const table = document.createElement("table");
  table.className = "app-data-table";
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  ["نام و نام خانوادگی", "شماره تماس", "وضعیت حساب"].forEach((label) => {
    const th = document.createElement("th");
    th.textContent = label;
    headerRow.append(th);
  });
  thead.append(headerRow);

  const tbody = document.createElement("tbody");
  if (!records.length) {
    setEmptyState(tbody, 3, "هنوز اطلاعاتی ثبت نشده است.");
  } else {
    records.forEach((record) => {
      const row = document.createElement("tr");
      row.append(
        createCell(record.full_name),
        createCell(record.phone || "ثبت نشده"),
        createCell("حساب فعال")
      );
      tbody.append(row);
    });
  }

  table.append(thead, tbody);
  panel.querySelector("table")?.remove();
  panel.append(table);
}

async function loadDirectories() {
  const [teachers, parents] = await Promise.all([
    fetchDirectory("teacher"),
    fetchDirectory("parent")
  ]);
  state.teachers = teachers;
  renderDirectory(document.querySelector("#teachers"), "فهرست معلمان", teachers);
  renderDirectory(document.querySelector("#parents"), "فهرست والدین", parents);
}

function addAccount(role) {
  const fields = [
    { name: "fullName", label: "نام و نام خانوادگی", required: true },
    { name: "email", label: "ایمیل حساب", type: "email", required: true },
    { name: "password", label: "رمز عبور اولیه (حداقل ۱۰ کاراکتر)", type: "password", required: true },
    { name: "phone", label: "شماره موبایل", placeholder: "اختیاری" }
  ];

  if (role === "student") {
    fields.push(
      { name: "studentNumber", label: "شماره دانش‌آموزی", required: true },
      { name: "classId", label: "کلاس", type: "select", options: classOptions(), placeholder: "انتخاب کلاس" }
    );
  }

  if (role === "parent") {
    fields.push({
      name: "guardianStudentId",
      label: "اتصال به دانش‌آموز (اختیاری)",
      type: "select",
      options: [{ value: "", label: "فعلاً متصل نشود" }, ...studentOptions()]
    });
  }

  openFormDialog({
    title: `ایجاد حساب ${roleTitles[role]}`,
    fields,
    submitText: "ساخت حساب",
    onSubmit: async (values) => {
      const payload = {
        ...values,
        role,
        classId: values.classId || null,
        guardianStudentId: values.guardianStudentId || null
      };
      const { data, error } = await supabase.functions.invoke("admin-create-user", {
        body: payload
      });

      if (error) {
        const response = error.context;
        const responseBody =
          response && typeof response.clone === "function"
            ? await response.clone().json().catch(() => null)
            : null;
        const serverMessage =
          typeof responseBody?.error === "string" ? responseBody.error : "";

        const translatedMessages = {
          "Full name and a valid email address are required.": "نام کامل و ایمیل معتبر لازم است.",
          "Use a password with at least 10 characters.": "رمز عبور باید حداقل ۱۰ نویسه داشته باشد.",
          "Role must be teacher, student, or parent.": "نقش انتخاب‌شده معتبر نیست.",
          "Student number is required for student accounts.": "برای حساب دانش‌آموز، شماره دانش‌آموزی لازم است.",
          "Only an administrator can create accounts.": "فقط مدیر سامانه اجازه ساخت حساب دارد.",
          "Your session is invalid or expired.": "نشست ورود منقضی شده است؛ دوباره وارد شوید."
        };

        if (serverMessage) {
          throw new Error(translatedMessages[serverMessage] || serverMessage);
        }

        if (error.name === "FunctionsFetchError") {
          throw new Error("ارتباط با سرویس ساخت حساب برقرار نشد. اتصال اینترنت و سرویس پشتیبان را بررسی کنید.");
        }

        throw new Error("سرویس ساخت حساب درخواست را نپذیرفت. اطلاعات واردشده را بررسی کنید.");
      }

      if (data?.error) throw new Error(data.error);
      showToast(`حساب ${roleTitles[role]} ساخته شد.`);
      if (role === "student") {
        await fetchStudents();
        await renderStudents();
      } else {
        await loadDirectories();
      }
    }
  });
}

function addClass() {
  openFormDialog({
    title: "افزودن کلاس جدید",
    fields: [
      { name: "name", label: "نام کلاس", required: true, placeholder: "مثلاً ۱۰۱" },
      { name: "grade_level", label: "پایه تحصیلی", type: "number", min: 1, max: 12, required: true },
      { name: "academic_year", label: "سال تحصیلی", required: true, value: "۱۴۰۵-۱۴۰۶" }
    ],
    onSubmit: async (values) => {
      const { error } = await supabase.from("school_classes").insert({
        name: values.name.trim(),
        grade_level: Number(values.grade_level),
        academic_year: values.academic_year.trim()
      });
      if (error) throw error;
      await fetchClasses();
      renderClasses();
      showToast("کلاس جدید اضافه شد.");
    }
  });
}

function renderClasses() {
  const section = document.querySelector("#classes");
  if (!section) return;

  let panel = section.querySelector('[data-directory="کلاس‌ها"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.directory = "کلاس‌ها";
    section.append(panel);
  }

  const table = document.createElement("table");
  table.className = "app-data-table";
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  ["کلاس", "پایه", "سال تحصیلی"].forEach((label) => {
    const th = document.createElement("th");
    th.textContent = label;
    headRow.append(th);
  });
  head.append(headRow);

  const body = document.createElement("tbody");
  if (!state.classes.length) {
    setEmptyState(body, 3, "هنوز کلاسی تعریف نشده است.");
  } else {
    state.classes.forEach((item) => {
      const row = document.createElement("tr");
      row.append(createCell(item.name), createCell(item.grade_level), createCell(item.academic_year));
      body.append(row);
    });
  }

  table.append(head, body);
  panel.querySelector("table")?.remove();
  panel.append(table);
}

function addSubject() {
  openFormDialog({
    title: "افزودن درس",
    fields: [
      { name: "name", label: "نام درس", required: true },
      { name: "subject_code", label: "کد درس", placeholder: "اختیاری" }
    ],
    onSubmit: async (values) => {
      const { error } = await supabase.from("subjects").insert({
        name: values.name.trim(),
        subject_code: values.subject_code.trim() || null
      });
      if (error) throw error;
      await fetchSubjects();
      showToast("درس جدید اضافه شد.");
    }
  });
}

function addGrade() {
  if (!state.classes.length || !state.students.length || !state.subjects.length) {
    showToast("ابتدا کلاس، دانش‌آموز و درس را ثبت کنید.", "error");
    return;
  }

  openFormDialog({
    title: "ثبت نمره جدید",
    fields: [
      { name: "classId", label: "کلاس", type: "select", required: true, options: state.classes.map((x) => ({ value: x.id, label: x.name })) },
      { name: "studentId", label: "دانش‌آموز", type: "select", required: true, options: studentOptions() },
      { name: "subjectId", label: "درس", type: "select", required: true, options: subjectOptions() },
      { name: "assessmentTitle", label: "عنوان ارزیابی", required: true, placeholder: "مثلاً آزمون فصل اول" },
      { name: "term", label: "نیم‌سال / دوره", required: true, value: "نیم‌سال اول ۱۴۰۵" },
      { name: "score", label: "نمره", type: "number", min: 0, step: 0.25, required: true },
      { name: "maxScore", label: "حداکثر نمره", type: "number", min: 0.1, step: 0.25, required: true, value: "20" },
      { name: "note", label: "توضیحات", type: "textarea", placeholder: "اختیاری", fullWidth: true }
    ],
    onSubmit: async (values) => {
      const selectedStudent = state.students.find((x) => x.id === values.studentId);
      if (!selectedStudent || selectedStudent.class_id !== values.classId) {
        throw new Error("دانش‌آموز انتخاب‌شده متعلق به این کلاس نیست.");
      }

      const { error } = await supabase.from("grades").insert({
        student_id: values.studentId,
        class_id: values.classId,
        subject_id: values.subjectId,
        teacher_id: state.user.id,
        assessment_title: values.assessmentTitle.trim(),
        term: values.term.trim(),
        score: Number(values.score),
        max_score: Number(values.maxScore),
        note: values.note.trim() || null
      });

      if (error) throw error;
      showToast("نمره با موفقیت ثبت شد.");
      await loadRecentGrades();
    }
  });
}

async function loadRecentGrades() {
  const section = document.querySelector("#grades");
  if (!section) return;

  const { data, error } = await supabase
    .from("grades")
    .select("id, assessment_title, term, score, max_score, graded_at, student_id, subject_id")
    .order("graded_at", { ascending: false })
    .limit(20);

  if (error) throw error;

  const studentIds = [...new Set((data || []).map((x) => x.student_id))];
  const subjectIds = [...new Set((data || []).map((x) => x.subject_id))];

  const [studentResult, subjectResult] = await Promise.all([
    studentIds.length
      ? supabase.from("students").select("id, profile_id, student_number").in("id", studentIds)
      : Promise.resolve({ data: [], error: null }),
    subjectIds.length
      ? supabase.from("subjects").select("id, name").in("id", subjectIds)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (studentResult.error) throw studentResult.error;
  if (subjectResult.error) throw subjectResult.error;

  const profileIds = [...new Set((studentResult.data || []).map((x) => x.profile_id))];
  const profileResult = profileIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", profileIds)
    : { data: [], error: null };
  if (profileResult.error) throw profileResult.error;

  const profiles = new Map((profileResult.data || []).map((x) => [x.id, x.full_name]));
  const students = new Map((studentResult.data || []).map((x) => [x.id, profiles.get(x.profile_id) || x.student_number]));
  const subjects = new Map((subjectResult.data || []).map((x) => [x.id, x.name]));

  let panel = section.querySelector('[data-directory="نمرات ثبت‌شده"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.directory = "نمرات ثبت‌شده";
    const title = document.createElement("h3");
    title.className = "app-data-panel-title";
    title.textContent = "آخرین نمرات ثبت‌شده";
    panel.append(title);
    section.append(panel);
  }

  const table = document.createElement("table");
  table.className = "app-data-table";
  const head = document.createElement("thead");
  const hr = document.createElement("tr");
  ["دانش‌آموز", "درس", "ارزیابی", "نمره", "دوره"].forEach((x) => {
    const th = document.createElement("th");
    th.textContent = x;
    hr.append(th);
  });
  head.append(hr);

  const tbody = document.createElement("tbody");
  if (!data?.length) {
    setEmptyState(tbody, 5, "هنوز نمره‌ای ثبت نشده است.");
  } else {
    data.forEach((item) => {
      const row = document.createElement("tr");
      row.append(
        createCell(students.get(item.student_id)),
        createCell(subjects.get(item.subject_id)),
        createCell(item.assessment_title),
        createCell(`${item.score} از ${item.max_score}`),
        createCell(item.term)
      );
      tbody.append(row);
    });
  }
  table.append(head, tbody);
  panel.querySelector("table")?.remove();
  panel.append(table);
}

function mountAttendancePanel() {
  const section = document.querySelector("#attendance");
  if (!section || section.querySelector("[data-attendance-tool]")) return;

  const panel = document.createElement("article");
  panel.className = "app-data-panel";
  panel.dataset.attendanceTool = "true";

  const title = document.createElement("h3");
  title.className = "app-data-panel-title";
  title.textContent = "ثبت حضور و غیاب روزانه";

  const controls = document.createElement("div");
  controls.className = "app-inline-controls";

  const classSelect = document.createElement("select");
  classSelect.className = "app-modal-input";
  classSelect.setAttribute("aria-label", "انتخاب کلاس");
  classSelect.innerHTML = '<option value="">انتخاب کلاس</option>';

  state.classes.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = `${item.name} · پایه ${item.grade_level}`;
    classSelect.append(option);
  });

  const dateInput = document.createElement("input");
  dateInput.type = "date";
  dateInput.className = "app-modal-input";
  dateInput.value = new Date().toISOString().slice(0, 10);

  const loadButton = makeButton("نمایش دانش‌آموزان", () => loadAttendanceList());
  const saveButton = makeButton("ذخیره حضور و غیاب", () => saveAttendance());
  saveButton.disabled = true;

  controls.append(classSelect, dateInput, loadButton, saveButton);

  const table = document.createElement("table");
  table.className = "app-data-table";
  const head = document.createElement("thead");
  const hr = document.createElement("tr");
  ["دانش‌آموز", "شماره دانش‌آموزی", "وضعیت حضور"].forEach((label) => {
    const th = document.createElement("th");
    th.textContent = label;
    hr.append(th);
  });
  head.append(hr);
  const tbody = document.createElement("tbody");
  setEmptyState(tbody, 3, "برای نمایش فهرست، کلاس را انتخاب کنید.");
  table.append(head, tbody);

  panel.append(title, controls, table);
  section.append(panel);

  async function loadAttendanceList() {
    const classId = classSelect.value;
    const date = dateInput.value;
    if (!classId || !date) {
      showToast("کلاس و تاریخ را انتخاب کنید.", "error");
      return;
    }

    const classStudents = state.students.filter((x) => x.class_id === classId);
    if (!classStudents.length) {
      state.attendanceRows = [];
      setEmptyState(tbody, 3, "برای این کلاس دانش‌آموزی ثبت نشده است.");
      saveButton.disabled = true;
      return;
    }

    const { data: records, error } = await supabase
      .from("attendance_records")
      .select("student_id, status")
      .eq("class_id", classId)
      .eq("attendance_date", date);

    if (error) {
      showToast(error.message, "error");
      return;
    }

    const previous = new Map((records || []).map((x) => [x.student_id, x.status]));
    state.attendanceRows = classStudents.map((student) => ({
      student,
      status: previous.get(student.id) || "present"
    }));

    tbody.replaceChildren();
    state.attendanceRows.forEach((item, index) => {
      const row = document.createElement("tr");
      row.append(createCell(item.student.full_name), createCell(item.student.student_number));

      const statusCell = document.createElement("td");
      const select = document.createElement("select");
      select.className = "app-modal-input";
      select.dataset.attendanceIndex = String(index);
      [
        ["present", "حاضر"],
        ["absent", "غایب"],
        ["late", "تأخیر"],
        ["excused", "موجه"]
      ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        select.append(option);
      });
      select.value = item.status;
      select.addEventListener("change", () => {
        state.attendanceRows[index].status = select.value;
      });
      statusCell.append(select);
      row.append(statusCell);
      tbody.append(row);
    });

    saveButton.disabled = false;
  }

  async function saveAttendance() {
    const classId = classSelect.value;
    const date = dateInput.value;
    if (!state.attendanceRows.length || !classId || !date) return;

    const records = state.attendanceRows.map((item) => ({
      student_id: item.student.id,
      class_id: classId,
      attendance_date: date,
      status: item.status,
      recorded_by: state.user.id
    }));

    const { error } = await supabase
      .from("attendance_records")
      .upsert(records, { onConflict: "student_id,class_id,attendance_date" });

    if (error) {
      showToast(error.message, "error");
      return;
    }
    showToast("حضور و غیاب با موفقیت ذخیره شد.");
  }
}



async function loadPerformanceChart() {
  const chart = document.querySelector("#dashboard .chart");
  if (!chart) return;

  const start = new Date();
  start.setMonth(start.getMonth() - 5);
  start.setDate(1);

  const { data, error } = await supabase
    .from("grades")
    .select("score,max_score,graded_at")
    .gte("graded_at", start.toISOString())
    .order("graded_at", { ascending: true });
  if (error) throw error;

  const buckets = new Map();
  (data || []).forEach((item) => {
    const date = new Date(item.graded_at);
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    const current = buckets.get(key) || { date, sum: 0, count: 0 };
    current.sum += Number(item.score) / Number(item.max_score) * 100;
    current.count += 1;
    buckets.set(key, current);
  });

  const entries = [...buckets.values()].sort((a, b) => a.date - b.date);
  chart.replaceChildren();

  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "پس از ثبت نمرات، روند عملکرد ماهانه اینجا نمایش داده می‌شود.";
    chart.append(empty);
    return;
  }

  entries.forEach((item) => {
    const column = document.createElement("div");
    column.className = "chart-column";

    const bar = document.createElement("div");
    bar.className = "chart-bar";
    const average = Math.max(0, Math.min(100, item.sum / item.count));
    bar.style.height = `${Math.max(4, average)}%`;

    const label = document.createElement("span");
    label.className = "chart-label";
    label.textContent = item.date.toLocaleDateString("fa-IR", { month: "short" });

    column.append(bar, label);
    chart.append(column);
  });
}

async function loadAdminStats() {
  const values = document.querySelectorAll("#dashboard .stats-grid .stat-number");
  const notes = document.querySelectorAll("#dashboard .stats-grid .stat-note");

  const activeStudents = state.students.filter((item) => item.status === "active").length;
  if (values[0]) values[0].textContent = state.students.length.toLocaleString("fa-IR");
  if (notes[0]) notes[0].textContent = `${activeStudents.toLocaleString("fa-IR")} دانش‌آموز فعال`;

  if (values[1]) values[1].textContent = state.teachers.length.toLocaleString("fa-IR");
  if (notes[1]) notes[1].textContent = "حساب‌های معلم ثبت‌شده";

  if (values[2]) values[2].textContent = state.classes.length.toLocaleString("fa-IR");
  if (notes[2]) notes[2].textContent = "کلاس‌های تعریف‌شده در سامانه";

  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("attendance_records")
    .select("status")
    .eq("attendance_date", today);
  if (error) throw error;

  const records = data || [];
  const attended = records.filter((x) => ["present", "late"].includes(x.status)).length;
  const percentage = records.length ? (attended / records.length) * 100 : null;
  if (values[3]) values[3].textContent = percentage === null ? "—" : `${fmtNumber(percentage, 1)}٪`;
  if (notes[3]) notes[3].textContent = records.length
    ? `${records.length.toLocaleString("fa-IR")} ثبت حضور امروز`
    : "هنوز حضوری برای امروز ثبت نشده است";
}

async function addAnnouncement() {
  const classOpts = [{ value: "", label: "همه کلاس‌ها" }, ...classOptions().filter((x) => x.value)];
  openFormDialog({
    title: "انتشار اطلاعیه جدید",
    fields: [
      { name: "title", label: "عنوان", required: true },
      { name: "body", label: "متن اطلاعیه", type: "textarea", required: true, fullWidth: true },
      {
        name: "audience",
        label: "مخاطب",
        type: "select",
        required: true,
        options: [
          { value: "all", label: "همه کاربران" },
          { value: "student", label: "دانش‌آموزان" },
          { value: "parent", label: "والدین" },
          { value: "teacher", label: "معلمان" }
        ]
      },
      { name: "classId", label: "محدود به کلاس", type: "select", options: classOpts }
    ],
    onSubmit: async (values) => {
      const audienceRoles = values.audience === "all"
        ? ["admin", "teacher", "student", "parent"]
        : [values.audience];

      const { error } = await supabase.from("announcements").insert({
        created_by: state.user.id,
        title: values.title.trim(),
        body: values.body.trim(),
        audience_roles: audienceRoles,
        class_id: values.classId || null
      });

      if (error) throw error;
      showToast("اطلاعیه منتشر شد.");
      await loadAnnouncements();
    }
  });
}

async function loadAnnouncements() {
  const section = document.querySelector("#announcements-list");
  if (!section) return;

  const { data, error } = await supabase
    .from("announcements")
    .select("id,title,body,published_at")
    .order("published_at", { ascending: false })
    .limit(10);

  if (error) throw error;

  let panel = section.querySelector('[data-directory="اطلاعیه‌های ثبت‌شده"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.directory = "اطلاعیه‌های ثبت‌شده";
    section.append(panel);
  }

  const heading = document.createElement("h3");
  heading.className = "app-data-panel-title";
  heading.textContent = "اطلاعیه‌های ثبت‌شده در سامانه";

  const list = document.createElement("div");
  list.className = "app-announcement-list";

  if (!data?.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "هنوز اطلاعیه‌ای منتشر نشده است.";
    list.append(empty);
  } else {
    data.forEach((item) => {
      const entry = document.createElement("article");
      entry.className = "app-announcement-item";
      const title = document.createElement("strong");
      title.textContent = item.title;
      const body = document.createElement("p");
      body.textContent = item.body;
      const time = document.createElement("time");
      time.textContent = new Date(item.published_at).toLocaleString("fa-IR");
      entry.append(title, body, time);
      list.append(entry);
    });
  }

  panel.replaceChildren(heading, list);
}


async function loadAdminInbox() {
  const section = document.querySelector("#messages");
  if (!section) return;

  const { data: participation, error: participationError } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("profile_id", state.user.id);

  if (participationError) throw participationError;

  const ids = [...new Set((participation || []).map((item) => item.conversation_id))];
  let panel = section.querySelector('[data-admin-inbox="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.adminInbox = "true";
    const title = document.createElement("h3");
    title.className = "app-data-panel-title";
    title.textContent = "صندوق پیام‌های مدرسه";
    panel.append(title);
    section.append(panel);
  }

  if (!ids.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "هنوز گفت‌وگویی دریافت نشده است.";
    panel.querySelector(".app-admin-inbox-list")?.remove();
    const list = document.createElement("div");
    list.className = "app-announcement-list app-admin-inbox-list";
    list.append(empty);
    panel.append(list);
    return;
  }

  const [conversationsResult, messagesResult] = await Promise.all([
    supabase.from("conversations").select("id,subject,created_at,created_by").in("id", ids).order("created_at", { ascending: false }),
    supabase.from("messages").select("id,conversation_id,sender_id,body,sent_at").in("conversation_id", ids).order("sent_at", { ascending: true }).limit(300)
  ]);
  if (conversationsResult.error) throw conversationsResult.error;
  if (messagesResult.error) throw messagesResult.error;

  const messages = new Map();
  const senderIds = [...new Set((messagesResult.data || []).map((item) => item.sender_id))];
  const profilesResult = senderIds.length
    ? await supabase.from("profiles").select("id,full_name,role").in("id", senderIds)
    : { data: [], error: null };
  if (profilesResult.error) throw profilesResult.error;
  const profiles = new Map((profilesResult.data || []).map((item) => [item.id, item]));

  (messagesResult.data || []).forEach((item) => {
    const group = messages.get(item.conversation_id) || [];
    group.push(item);
    messages.set(item.conversation_id, group);
  });

  const list = document.createElement("div");
  list.className = "app-announcement-list app-admin-inbox-list";

  (conversationsResult.data || []).forEach((conversation) => {
    const card = document.createElement("article");
    card.className = "app-conversation-card";
    const heading = document.createElement("strong");
    heading.textContent = conversation.subject;

    const thread = document.createElement("div");
    thread.className = "app-conversation-thread";
    (messages.get(conversation.id) || []).forEach((message) => {
      const sender = profiles.get(message.sender_id);
      const bubble = document.createElement("div");
      bubble.className = message.sender_id === state.user.id
        ? "app-message-bubble app-message-mine"
        : "app-message-bubble";
      const label = document.createElement("small");
      label.textContent = sender?.full_name || (sender?.role === "parent" ? "والد" : "دانش‌آموز");
      const body = document.createElement("p");
      body.textContent = message.body;
      const time = document.createElement("time");
      time.textContent = new Date(message.sent_at).toLocaleString("fa-IR");
      bubble.append(label, body, time);
      thread.append(bubble);
    });

    const reply = makeButton("پاسخ به گفت‌وگو", () => {
      openFormDialog({
        title: `پاسخ: ${conversation.subject}`,
        fields: [
          { name: "body", label: "متن پاسخ", type: "textarea", required: true, rows: 4, fullWidth: true }
        ],
        submitText: "ارسال پاسخ",
        onSubmit: async (values) => {
          const { error } = await supabase.from("messages").insert({
            conversation_id: conversation.id,
            sender_id: state.user.id,
            body: values.body.trim()
          });
          if (error) throw error;
          showToast("پاسخ برای گفت‌وگو ارسال شد.");
          await loadAdminInbox();
        }
      });
    });

    card.append(heading, thread, reply);
    list.append(card);
  });

  panel.querySelector(".app-admin-inbox-list")?.remove();
  panel.append(list);
}


async function loadSchedules() {
  const section = document.querySelector("#schedule");
  if (!section) return;

  const { data, error } = await supabase
    .from("schedule_entries")
    .select("id,class_id,subject_id,teacher_id,day_of_week,starts_at,ends_at,room")
    .order("day_of_week")
    .order("starts_at");
  if (error) throw error;

  const subjectIds = [...new Set((data || []).map((x) => x.subject_id))];
  const teacherIds = [...new Set((data || []).map((x) => x.teacher_id))];
  const classIds = [...new Set((data || []).map((x) => x.class_id))];

  const [subjectResult, teacherResult, classResult] = await Promise.all([
    subjectIds.length ? supabase.from("subjects").select("id,name").in("id", subjectIds) : Promise.resolve({ data: [], error: null }),
    teacherIds.length ? supabase.from("profiles").select("id,full_name").in("id", teacherIds) : Promise.resolve({ data: [], error: null }),
    classIds.length ? supabase.from("school_classes").select("id,name").in("id", classIds) : Promise.resolve({ data: [], error: null })
  ]);
  if (subjectResult.error) throw subjectResult.error;
  if (teacherResult.error) throw teacherResult.error;
  if (classResult.error) throw classResult.error;

  const subjects = new Map((subjectResult.data || []).map((x) => [x.id, x.name]));
  const teachers = new Map((teacherResult.data || []).map((x) => [x.id, x.full_name]));
  const classes = new Map((classResult.data || []).map((x) => [x.id, x.name]));
  const days = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];

  let panel = section.querySelector('[data-live-schedule="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.liveSchedule = "true";
    const title = document.createElement("h3");
    title.className = "app-data-panel-title";
    title.textContent = "برنامه‌های ثبت‌شده در سامانه";
    panel.append(title);
    section.append(panel);
  }

  const table = document.createElement("table");
  table.className = "app-data-table";
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  ["روز", "ساعت", "درس", "کلاس", "معلم", "محل"].forEach((value) => {
    const th = document.createElement("th");
    th.textContent = value;
    hr.append(th);
  });
  thead.append(hr);

  const tbody = document.createElement("tbody");
  if (!data?.length) {
    setEmptyState(tbody, 6, "هنوز برنامه‌ای ثبت نشده است.");
  } else {
    data.forEach((item) => {
      const row = document.createElement("tr");
      row.append(
        createCell(days[item.day_of_week] || "—"),
        createCell(`${String(item.starts_at).slice(0, 5)} تا ${String(item.ends_at).slice(0, 5)}`),
        createCell(subjects.get(item.subject_id) || "—"),
        createCell(classes.get(item.class_id) || "—"),
        createCell(teachers.get(item.teacher_id) || "—"),
        createCell(item.room || "—")
      );
      tbody.append(row);
    });
  }
  table.append(thead, tbody);
  panel.querySelector("table")?.remove();
  panel.append(table);
}

function addScheduleEntry() {
  if (!state.classes.length || !state.subjects.length || !state.teachers.length) {
    showToast("ابتدا کلاس، درس و حساب معلم را ثبت کنید.", "error");
    return;
  }

  openFormDialog({
    title: "افزودن جلسه به برنامه هفتگی",
    fields: [
      { name: "classId", label: "کلاس", type: "select", required: true, options: state.classes.map((x) => ({ value: x.id, label: x.name })) },
      { name: "subjectId", label: "درس", type: "select", required: true, options: subjectOptions() },
      { name: "teacherId", label: "معلم", type: "select", required: true, options: state.teachers.map((x) => ({ value: x.id, label: x.full_name })) },
      { name: "day", label: "روز هفته", type: "select", required: true, options: ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"].map((label, value) => ({ value: String(value), label })) },
      { name: "startsAt", label: "ساعت شروع", type: "time", required: true },
      { name: "endsAt", label: "ساعت پایان", type: "time", required: true },
      { name: "room", label: "کلاس/مکان", placeholder: "اختیاری" }
    ],
    submitText: "ثبت برنامه",
    onSubmit: async (values) => {
      if (values.endsAt <= values.startsAt) throw new Error("ساعت پایان باید بعد از ساعت شروع باشد.");

      const { error: mappingError } = await supabase
        .from("class_subjects")
        .upsert({
          class_id: values.classId,
          subject_id: values.subjectId,
          teacher_id: values.teacherId
        }, { onConflict: "class_id,subject_id" });
      if (mappingError) throw mappingError;

      const { error } = await supabase.from("schedule_entries").insert({
        class_id: values.classId,
        subject_id: values.subjectId,
        teacher_id: values.teacherId,
        day_of_week: Number(values.day),
        starts_at: values.startsAt,
        ends_at: values.endsAt,
        room: values.room.trim() || null
      });
      if (error) throw error;
      await loadSchedules();
      showToast("برنامه هفتگی ذخیره شد.");
    }
  });
}

async function loadAssignmentsAdmin() {
  const section = document.querySelector("#classes");
  if (!section) return;

  const { data, error } = await supabase
    .from("assignments")
    .select("id,title,description,due_at,class_id,subject_id")
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw error;

  const classIds = [...new Set((data || []).map((x) => x.class_id))];
  const subjectIds = [...new Set((data || []).map((x) => x.subject_id).filter(Boolean))];

  const [classResult, subjectResult] = await Promise.all([
    classIds.length ? supabase.from("school_classes").select("id,name").in("id", classIds) : Promise.resolve({ data: [], error: null }),
    subjectIds.length ? supabase.from("subjects").select("id,name").in("id", subjectIds) : Promise.resolve({ data: [], error: null })
  ]);
  if (classResult.error) throw classResult.error;
  if (subjectResult.error) throw subjectResult.error;

  const classes = new Map((classResult.data || []).map((x) => [x.id, x.name]));
  const subjects = new Map((subjectResult.data || []).map((x) => [x.id, x.name]));
  let panel = section.querySelector('[data-live-assignments-admin="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.liveAssignmentsAdmin = "true";
    const title = document.createElement("h3");
    title.className = "app-data-panel-title";
    title.textContent = "تکالیف منتشرشده";
    panel.append(title);
    section.append(panel);
  }

  const table = document.createElement("table");
  table.className = "app-data-table";
  const head = document.createElement("thead");
  const hr = document.createElement("tr");
  ["عنوان تکلیف", "کلاس", "درس", "مهلت تحویل"].forEach((label) => {
    const th = document.createElement("th");
    th.textContent = label;
    hr.append(th);
  });
  head.append(hr);
  const tbody = document.createElement("tbody");
  if (!data?.length) {
    setEmptyState(tbody, 4, "هنوز تکلیفی منتشر نشده است.");
  } else {
    data.forEach((item) => {
      const row = document.createElement("tr");
      row.append(
        createCell(item.title),
        createCell(classes.get(item.class_id) || "—"),
        createCell(subjects.get(item.subject_id) || "—"),
        createCell(item.due_at ? new Date(item.due_at).toLocaleString("fa-IR") : "بدون مهلت")
      );
      tbody.append(row);
    });
  }
  table.append(head, tbody);
  panel.querySelector("table")?.remove();
  panel.append(table);
}

function addAssignment() {
  if (!state.classes.length || !state.subjects.length) {
    showToast("ابتدا کلاس و درس را ثبت کنید.", "error");
    return;
  }
  openFormDialog({
    title: "تعریف تکلیف جدید",
    fields: [
      { name: "title", label: "عنوان تکلیف", required: true },
      { name: "classId", label: "کلاس", type: "select", required: true, options: state.classes.map((x) => ({ value: x.id, label: x.name })) },
      { name: "subjectId", label: "درس", type: "select", required: true, options: subjectOptions() },
      { name: "dueAt", label: "مهلت تحویل", type: "datetime-local" },
      { name: "description", label: "توضیحات تکلیف", type: "textarea", rows: 4, fullWidth: true }
    ],
    submitText: "انتشار تکلیف",
    onSubmit: async (values) => {
      const { error } = await supabase.from("assignments").insert({
        title: values.title.trim(),
        class_id: values.classId,
        subject_id: values.subjectId,
        due_at: values.dueAt ? new Date(values.dueAt).toISOString() : null,
        description: values.description.trim() || null,
        created_by: state.user.id
      });
      if (error) throw error;
      await loadAssignmentsAdmin();
      showToast("تکلیف برای کلاس انتخاب‌شده منتشر شد.");
    }
  });
}

async function loadInvoicesAdmin() {
  const section = document.querySelector("#finance");
  if (!section) return;

  const { data, error } = await supabase
    .from("fee_invoices")
    .select("id,student_id,title,amount,due_date,status,created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;

  const studentIds = [...new Set((data || []).map((x) => x.student_id))];
  const studentResult = studentIds.length
    ? await supabase.from("students").select("id,profile_id,student_number").in("id", studentIds)
    : { data: [], error: null };
  if (studentResult.error) throw studentResult.error;
  const profileIds = [...new Set((studentResult.data || []).map((x) => x.profile_id))];
  const profileResult = profileIds.length
    ? await supabase.from("profiles").select("id,full_name").in("id", profileIds)
    : { data: [], error: null };
  if (profileResult.error) throw profileResult.error;

  const names = new Map((profileResult.data || []).map((x) => [x.id, x.full_name]));
  const students = new Map((studentResult.data || []).map((x) => [x.id, names.get(x.profile_id) || x.student_number]));

  const panel = section.querySelector('[data-live-invoices="true"]') || (() => {
    const node = document.createElement("article");
    node.className = "app-data-panel";
    node.dataset.liveInvoices = "true";
    const title = document.createElement("h3");
    title.className = "app-data-panel-title";
    title.textContent = "صورتحساب‌های ثبت‌شده";
    node.append(title);
    section.append(node);
    return node;
  })();

  const table = document.createElement("table");
  table.className = "app-data-table";
  const head = document.createElement("thead");
  const hr = document.createElement("tr");
  ["دانش‌آموز", "عنوان", "مبلغ", "مهلت", "وضعیت"].forEach((label) => {
    const th = document.createElement("th");
    th.textContent = label;
    hr.append(th);
  });
  head.append(hr);
  const tbody = document.createElement("tbody");
  if (!data?.length) {
    setEmptyState(tbody, 5, "صورتحسابی ثبت نشده است.");
  } else {
    data.forEach((item) => {
      const row = document.createElement("tr");
      const status = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "pill";
      badge.textContent = item.status === "paid" ? "پرداخت‌شده" : item.status === "overdue" ? "معوق" : item.status === "partial" ? "پرداخت ناقص" : "پرداخت‌نشده";
      status.append(badge);
      row.append(
        createCell(students.get(item.student_id) || "—"),
        createCell(item.title),
        createCell(Number(item.amount).toLocaleString("fa-IR")),
        createCell(item.due_date ? new Date(item.due_date + "T12:00:00").toLocaleDateString("fa-IR") : "—"),
        status
      );
      tbody.append(row);
    });
  }
  table.append(head, tbody);
  panel.querySelector("table")?.remove();
  panel.append(table);
}

function addFeeInvoice() {
  if (!state.students.length) {
    showToast("ابتدا دانش‌آموز ثبت کنید.", "error");
    return;
  }
  openFormDialog({
    title: "ثبت صورتحساب شهریه",
    fields: [
      { name: "studentId", label: "دانش‌آموز", type: "select", required: true, options: studentOptions() },
      { name: "title", label: "عنوان صورتحساب", required: true, placeholder: "شهریه نیم‌سال اول" },
      { name: "amount", label: "مبلغ", type: "number", min: 0, step: 1, required: true },
      { name: "dueDate", label: "مهلت پرداخت", type: "date" },
      { name: "description", label: "توضیحات", type: "textarea", rows: 3, fullWidth: true }
    ],
    submitText: "ثبت صورتحساب",
    onSubmit: async (values) => {
      const { error } = await supabase.from("fee_invoices").insert({
        student_id: values.studentId,
        title: values.title.trim(),
        amount: Number(values.amount),
        due_date: values.dueDate || null,
        description: values.description.trim() || null,
        status: "unpaid",
        created_by: state.user.id
      });
      if (error) throw error;
      await loadInvoicesAdmin();
      showToast("صورتحساب برای دانش‌آموز ثبت شد.");
    }
  });
}

function addSchoolEvent() {
  openFormDialog({
    title: "افزودن رویداد مدرسه",
    fields: [
      { name: "title", label: "عنوان رویداد", required: true },
      { name: "startsAt", label: "زمان شروع", type: "datetime-local", required: true },
      { name: "endsAt", label: "زمان پایان", type: "datetime-local" },
      { name: "description", label: "توضیحات", type: "textarea", rows: 3, fullWidth: true },
      {
        name: "audience",
        label: "مخاطب",
        type: "select",
        required: true,
        options: [
          { value: "all", label: "همه کاربران" },
          { value: "student", label: "دانش‌آموزان" },
          { value: "parent", label: "والدین" },
          { value: "teacher", label: "معلمان" }
        ]
      }
    ],
    submitText: "ذخیره رویداد",
    onSubmit: async (values) => {
      const starts = new Date(values.startsAt);
      const ends = values.endsAt ? new Date(values.endsAt) : null;
      if (ends && ends < starts) throw new Error("زمان پایان نمی‌تواند قبل از شروع باشد.");
      const audienceRoles = values.audience === "all" ? ["admin", "teacher", "student", "parent"] : [values.audience];

      const { error } = await supabase.from("school_events").insert({
        created_by: state.user.id,
        title: values.title.trim(),
        description: values.description.trim() || null,
        starts_at: starts.toISOString(),
        ends_at: ends?.toISOString() || null,
        audience_roles: audienceRoles
      });
      if (error) throw error;
      showToast("رویداد مدرسه ذخیره شد.");
      await loadSchoolEvents();
    }
  });
}

async function loadSchoolEvents() {
  const section = document.querySelector("#reports");
  if (!section) return;
  const { data, error } = await supabase.from("school_events")
    .select("id,title,description,starts_at,ends_at")
    .order("starts_at", { ascending: true })
    .limit(50);
  if (error) throw error;

  let panel = section.querySelector('[data-live-events="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.liveEvents = "true";
    const title = document.createElement("h3");
    title.className = "app-data-panel-title";
    title.textContent = "تقویم رویدادهای مدرسه";
    panel.append(title);
    section.append(panel);
  }

  const list = document.createElement("div");
  list.className = "app-announcement-list";
  if (!data?.length) {
    const empty = document.createElement("p");
    empty.className = "app-empty-state";
    empty.textContent = "رویدادی ثبت نشده است.";
    list.append(empty);
  } else {
    data.forEach((item) => {
      const card = document.createElement("article");
      card.className = "app-announcement-item";
      const title = document.createElement("strong");
      title.textContent = item.title;
      const body = document.createElement("p");
      body.textContent = item.description || "";
      const time = document.createElement("time");
      time.textContent = new Date(item.starts_at).toLocaleString("fa-IR");
      card.append(title, body, time);
      list.append(card);
    });
  }
  panel.querySelector(".app-announcement-list")?.remove();
  panel.append(list);
}

function addResource() {
  if (!state.subjects.length) {
    showToast("ابتدا درس‌ها را تعریف کنید.", "error");
    return;
  }
  openFormDialog({
    title: "انتشار منبع آموزشی",
    fields: [
      { name: "title", label: "عنوان منبع", required: true },
      { name: "subjectId", label: "درس", type: "select", required: true, options: subjectOptions() },
      { name: "classId", label: "کلاس", type: "select", options: [{ value: "", label: "همه کلاس‌ها" }, ...classOptions().filter((x) => x.value)] },
      { name: "url", label: "لینک منبع", type: "url", required: true, fullWidth: true },
      { name: "description", label: "توضیحات", type: "textarea", rows: 3, fullWidth: true }
    ],
    submitText: "انتشار منبع",
    onSubmit: async (values) => {
      const { error } = await supabase.from("resources").insert({
        title: values.title.trim(),
        subject_id: values.subjectId,
        class_id: values.classId || null,
        external_url: values.url.trim(),
        description: values.description.trim() || null,
        audience_roles: ["student", "parent"],
        published_by: state.user.id
      });
      if (error) throw error;
      showToast("منبع آموزشی منتشر شد.");
    }
  });
}


async function loadResourcesAdmin() {
  const section = document.querySelector("#reports");
  if (!section) return;

  const { data, error } = await supabase
    .from("resources")
    .select("id,title,description,external_url,class_id,subject_id,created_at")
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw error;

  const classIds = [...new Set((data || []).map((x) => x.class_id).filter(Boolean))];
  const subjectIds = [...new Set((data || []).map((x) => x.subject_id).filter(Boolean))];
  const [classResult, subjectResult] = await Promise.all([
    classIds.length ? supabase.from("school_classes").select("id,name").in("id", classIds) : Promise.resolve({ data: [], error: null }),
    subjectIds.length ? supabase.from("subjects").select("id,name").in("id", subjectIds) : Promise.resolve({ data: [], error: null })
  ]);
  if (classResult.error) throw classResult.error;
  if (subjectResult.error) throw subjectResult.error;
  const classes = new Map((classResult.data || []).map((x) => [x.id, x.name]));
  const subjects = new Map((subjectResult.data || []).map((x) => [x.id, x.name]));

  let panel = section.querySelector('[data-live-resources-admin="true"]');
  if (!panel) {
    panel = document.createElement("article");
    panel.className = "app-data-panel";
    panel.dataset.liveResourcesAdmin = "true";
    const title = document.createElement("h3");
    title.className = "app-data-panel-title";
    title.textContent = "منابع آموزشی منتشرشده";
    panel.append(title);
    section.append(panel);
  }

  const table = document.createElement("table");
  table.className = "app-data-table";
  const head = document.createElement("thead");
  const hr = document.createElement("tr");
  ["عنوان", "درس", "کلاس/مخاطب", "لینک"].forEach((label) => {
    const th = document.createElement("th");
    th.textContent = label;
    hr.append(th);
  });
  head.append(hr);

  const tbody = document.createElement("tbody");
  if (!data?.length) {
    setEmptyState(tbody, 4, "هنوز منبع آموزشی منتشر نشده است.");
  } else {
    data.forEach((item) => {
      const row = document.createElement("tr");
      const linkCell = document.createElement("td");
      if (item.external_url) {
        const link = document.createElement("a");
        link.href = item.external_url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "باز کردن منبع";
        link.className = "text-link";
        linkCell.append(link);
      } else {
        linkCell.textContent = "—";
      }
      row.append(
        createCell(item.title),
        createCell(subjects.get(item.subject_id) || "—"),
        createCell(classes.get(item.class_id) || "همه کلاس‌ها"),
        linkCell
      );
      tbody.append(row);
    });
  }
  table.append(head, tbody);
  panel.querySelector("table")?.remove();
  panel.append(table);
}

function awardBadge() {
  if (!state.students.length) {
    showToast("ابتدا دانش‌آموز ثبت کنید.", "error");
    return;
  }
  openFormDialog({
    title: "اعطای نشان افتخار",
    fields: [
      { name: "studentId", label: "دانش‌آموز", type: "select", required: true, options: studentOptions() },
      { name: "badgeId", label: "نشان", type: "select", required: true, options: [
        { value: "perfect-attendance", label: "حضور منظم" },
        { value: "homework-hero", label: "قهرمان تکالیف" },
        { value: "grade-improvement", label: "پیشرفت تحصیلی" },
        { value: "class-helper", label: "یار کلاس" },
        { value: "learning-streak", label: "پشتکار آموزشی" }
      ]}
    ],
    submitText: "اعطای نشان",
    onSubmit: async (values) => {
      const { data: badge, error: badgeError } = await supabase
        .from("badges")
        .select("id")
        .eq("slug", values.badgeId)
        .single();
      if (badgeError) throw badgeError;
      const { error } = await supabase.from("student_badges").insert({
        student_id: values.studentId,
        badge_id: badge.id,
        awarded_by: state.user.id
      });
      if (error) throw error;
      showToast("نشان افتخار به دانش‌آموز اعطا شد.");
    }
  });
}

async function exportStudentsCsv() {
  const records = state.students;
  if (!records.length) {
    showToast("داده‌ای برای خروجی گرفتن وجود ندارد.", "error");
    return;
  }

  const columns = ["نام", "شماره دانش‌آموزی", "پایه", "کلاس", "وضعیت", "تاریخ ثبت‌نام"];
  const rows = records.map((item) => [
    item.full_name,
    item.student_number,
    item.school_class?.grade_level ?? "",
    item.school_class?.name ?? "",
    statusLabel(item.status),
    item.enrollment_date ?? ""
  ]);

  const escapeCsv = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const csv = "\uFEFF" + [columns, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "school-students-report.csv";
  link.click();
  URL.revokeObjectURL(url);
  showToast("گزارش CSV آماده شد.");
}

function setupAdminButtons() {
  addSectionButton(
    document.querySelector("#students"),
    "＋ افزودن دانش‌آموز",
    () => addAccount("student"),
    { id: "add-student" }
  );
  addSectionButton(
    document.querySelector("#teachers"),
    "＋ افزودن معلم",
    () => addAccount("teacher"),
    { id: "add-teacher" }
  );
  addSectionButton(
    document.querySelector("#parents"),
    "＋ افزودن والد",
    () => addAccount("parent"),
    { id: "add-parent" }
  );
  addSectionButton(
    document.querySelector("#classes"),
    "＋ افزودن کلاس",
    addClass,
    { id: "add-class" }
  );
  addSectionButton(
    document.querySelector("#classes"),
    "＋ تعریف تکلیف",
    addAssignment,
    { id: "add-assignment" }
  );
  addSectionButton(
    document.querySelector("#schedule"),
    "＋ افزودن جلسه",
    addScheduleEntry,
    { id: "add-schedule" }
  );
  addSectionButton(
    document.querySelector("#parents"),
    "＋ ثبت صورتحساب شهریه",
    addFeeInvoice,
    { id: "add-invoice" }
  );
  addSectionButton(
    document.querySelector("#reports"),
    "＋ افزودن رویداد",
    addSchoolEvent,
    { id: "add-event" }
  );
  addSectionButton(
    document.querySelector("#reports"),
    "＋ انتشار منبع آموزشی",
    addResource,
    { id: "add-resource" }
  );
  addSectionButton(
    document.querySelector("#students"),
    "＋ اعطای نشان افتخار",
    awardBadge,
    { id: "award-badge" }
  );
  addSectionButton(
    document.querySelector("#grades"),
    "＋ ثبت نمره",
    addGrade,
    { id: "add-grade" }
  );
  addSectionButton(
    document.querySelector("#grades"),
    "＋ افزودن درس",
    addSubject,
    { id: "add-subject" }
  );
  addSectionButton(
    document.querySelector("#announcements-list"),
    "＋ اطلاعیه جدید",
    addAnnouncement,
    { id: "add-announcement" }
  );
  addSectionButton(
    document.querySelector("#reports"),
    "خروجی CSV دانش‌آموزان",
    exportStudentsCsv,
    { id: "export-students" }
  );
}

export async function initAdminPanel(session) {
  state.user = session.user;

  try {
    await Promise.all([fetchClasses(), fetchSubjects(), fetchStudents()]);
    setupAdminButtons();
    renderClasses();
    await Promise.all([
      renderStudents(),
      loadDirectories(),
      loadRecentGrades(),
      loadAnnouncements(),
      loadAdminInbox(),
      loadSchedules(),
      loadAssignmentsAdmin(),
      loadInvoicesAdmin(),
      loadSchoolEvents(),
      loadResourcesAdmin(),
      loadAdminStats(),
      loadPerformanceChart()
    ]);
    mountAttendancePanel();
  } catch (error) {
    console.error("Admin data load error:", error);
    showToast("بخشی از اطلاعات پنل بارگذاری نشد: " + (error?.message || ""), "error");
  }
}
