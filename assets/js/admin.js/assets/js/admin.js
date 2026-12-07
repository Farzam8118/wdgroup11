
(() => {
  "use strict";
  const store = window.SchoolStore;
  if (!store || !document.getElementById("students")) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = store.escapeHTML;
  const get = () => store.get();

  function studentOptions() {
    return get().students.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.name) + ' (' + esc(s.id) + ')</option>').join("");
  }

  function statusClass(status) {
    if (status === "غایب") return "is-absent";
    if (status === "تأخیر") return "is-late";
    if (status === "در انتظار بررسی") return "is-pending";
    return "";
  }

  function renderStudents() {
    const table = $("#students table");
    if (!table) return;

    const head = $("thead tr", table);
    if (head && !$("th[data-js-actions]", head)) {
      const th = document.createElement("th");
      th.dataset.jsActions = "1";
      th.textContent = "عملیات";
      head.appendChild(th);
    }

    const body = $("tbody", table);
    if (!body) return;

    body.innerHTML = get().students.map((s) => {
      const initials = s.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("‌");

      return '<tr><td><div class="student-info"><div class="avatar">' + esc(initials) + '</div><strong>' + esc(s.name) + '</strong></div></td>' +
        '<td>' + esc(s.id) + '</td><td>' + esc(s.grade) + '</td><td>' + esc(s.className) + '</td>' +
        '<td><span class="school-status ' + statusClass(s.status) + '">' + esc(s.status) + '</span></td>' +
        '<td><div class="school-action-row"><button type="button" class="school-action school-action-small js-edit" data-id="' + esc(s.id) + '">ویرایش</button>' +
        '<button type="button" class="school-action school-action-danger school-action-small js-delete" data-id="' + esc(s.id) + '">حذف</button></div></td></tr>';
    }).join("");

    body.querySelectorAll(".js-edit").forEach((b) => b.addEventListener("click", () => openStudent(b.dataset.id)));
    body.querySelectorAll(".js-delete").forEach((b) => b.addEventListener("click", () => deleteStudent(b.dataset.id)));
  }

  function setupStudentTools() {
    const card = $("#students");
    if (!card || $(".js-student-tools", card)) return;

    const header = $(".card-header", card);
    const tools = document.createElement("div");
    tools.className = "school-action-row js-student-tools";

    tools.innerHTML = '<button type="button" class="school-action school-action-primary js-add-student">＋ افزودن دانش‌آموز</button>' +
      '<button type="button" class="school-action js-export-students">خروجی CSV</button>';

    header.appendChild(tools);

    $(".js-add-student", tools).addEventListener("click", () => openStudent());

    $(".js-export-students", tools).addEventListener("click", () => {
      const rows = [["شماره دانش‌آموزی", "نام", "پایه", "کلاس", "وضعیت"]];
      get().students.forEach((s) => rows.push([s.id, s.name, s.grade, s.className, s.status]));
      store.exportCSV("school-students.csv", rows);
    });

    const dialog = document.createElement("dialog");
    dialog.id = "school-student-modal";
    dialog.className = "school-modal";

    dialog.innerHTML = '<form id="school-student-form"><h3 id="school-modal-title">افزودن دانش‌آموز</h3>' +
      '<div class="school-feature-form"><label>نام و نام خانوادگی<input name="name" required maxlength="80"></label>' +
      '<label>شماره دانش‌آموزی<input name="id" required maxlength="20"></label>' +
      '<label>پایه<select name="grade"><option>دهم</option><option>یازدهم</option><option>دوازدهم</option></select></label>' +
      '<label>کلاس<input name="className" required maxlength="20" placeholder="۱۰۱"></label>' +
      '<label class="school-field-wide">وضعیت<select name="status"><option>فعال</option><option>در انتظار بررسی</option><option>غیرفعال</option></select></label></div>' +
      '<div class="school-modal-actions"><button type="button" class="school-action js-cancel">انصراف</button><button type="submit" class="school-action school-action-primary">ذخیره</button></div></form>';

    document.body.appendChild(dialog);

    $(".js-cancel", dialog).addEventListener("click", () => dialog.close());

    $("#school-student-form", dialog).addEventListener("submit", (event) => {
      event.preventDefault();

      const form = event.currentTarget;
      const data = Object.fromEntries(new FormData(form).entries());
      const oldId = form.dataset.oldId || "";
      const list = get().students;

      if ((!oldId || oldId !== data.id.trim()) && list.some((s) => s.id === data.id.trim())) {
        store.toast("این شماره دانش‌آموزی قبلاً ثبت شده است.", "error");
        return;
      }

      store.update((next) => {
        if (oldId) {
          const current = next.students.find((s) => s.id === oldId);

          if (current) {
            Object.assign(current, {
              id: data.id.trim(),
              name: data.name.trim(),
              grade: data.grade,
              className: data.className.trim(),
              status: data.status
            });
          }

          next.grades.forEach((g) => {
            if (g.studentId === oldId) g.studentId = data.id.trim();
          });

          next.attendance.forEach((a) => {
            if (a.studentId === oldId) a.studentId = data.id.trim();
          });
        } else {
          next.students.push({
            id: data.id.trim(),
            name: data.name.trim(),
            grade: data.grade,
            className: data.className.trim(),
            status: data.status
          });
        }
      });

      delete form.dataset.oldId;
      dialog.close();
      store.toast(oldId ? "اطلاعات ویرایش شد." : "دانش‌آموز اضافه شد.");
    });
  }

  function openStudent(id = "") {
    const dialog = $("#school-student-modal");
    const form = $("#school-student-form");

    form.reset();

    const item = id ? get().students.find((s) => s.id === id) : null;

    $("#school-modal-title").textContent = item ? "ویرایش دانش‌آموز" : "افزودن دانش‌آموز";
    form.dataset.oldId = item ? item.id : "";

    if (item) {
      Object.keys(item).forEach((key) => {
        if (form.elements[key]) form.elements[key].value = item[key];
      });
    }

    dialog.showModal();
  }

  function deleteStudent(id) {
    const item = get().students.find((s) => s.id === id);

    if (!item || !confirm("دانش‌آموز «" + item.name + "» و سوابق وابسته حذف شود؟")) return;

    store.update((next) => {
      next.students = next.students.filter((s) => s.id !== id);
      next.grades = next.grades.filter((g) => g.studentId !== id);
      next.attendance = next.attendance.filter((a) => a.studentId !== id);
    });

    store.toast("دانش‌آموز حذف شد.");
  }

  function setupAttendance() {
    const section = $("#attendance");
    if (!section || $("#js-attendance-form")) return;

    section.insertAdjacentHTML("beforeend", '<article class="card school-feature-card"><h3>ثبت حضور و غیاب</h3>' +
      '<p>ثبت وضعیت دانش‌آموز برای یک تاریخ. ثبت دوباره همان روز، رکورد قبلی را به‌روزرسانی می‌کند.</p>' +
      '<form id="js-attendance-form" class="school-feature-form"><label>دانش‌آموز<select name="studentId" required>' + studentOptions() + '</select></label>' +
      '<label>تاریخ<input type="date" name="date" value="' + store.todayISO() + '" required></label>' +
      '<label>وضعیت<select name="status"><option>حاضر</option><option>غایب</option><option>تأخیر</option></select></label>' +
      '<label>توضیحات<input name="note" maxlength="120" placeholder="اختیاری"></label>' +
      '<div class="school-field-wide"><button class="school-action school-action-primary" type="submit">ثبت وضعیت</button></div></form><div id="js-attendance-list"></div></article>');

    $("#js-attendance-form").addEventListener("submit", (event) => {
      event.preventDefault();

      const d = Object.fromEntries(new FormData(event.currentTarget).entries());

      store.update((next) => {
        const old = next.attendance.find((a) => a.studentId === d.studentId && a.date === d.date);

        const record = {
          id: old ? old.id : store.createId("attendance"),
          studentId: d.studentId,
          date: d.date,
          status: d.status,
          note: d.note.trim()
        };

        if (old) Object.assign(old, record);
        else next.attendance.unshift(record);
      });

      event.currentTarget.elements.note.value = "";
      store.toast("حضور و غیاب ثبت شد.");
    });
  }

  function renderAttendance() {
    const host = $("#js-attendance-list");
    if (!host) return;

    const data = get();
    const names = new Map(data.students.map((s) => [s.id, s.name]));
    const items = data.attendance.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

    host.innerHTML = items.length
      ? '<div class="school-feature-table-wrap"><table class="school-feature-table"><thead><tr><th>دانش‌آموز</th><th>تاریخ</th><th>وضعیت</th><th>توضیحات</th></tr></thead><tbody>' +
        items.map((a) => '<tr><td>' + esc(names.get(a.studentId) || a.studentId) + '</td><td>' + esc(store.formatDate(a.date)) + '</td><td><span class="school-status ' + statusClass(a.status) + '">' + esc(a.status) + '</span></td><td>' + esc(a.note || "—") + '</td></tr>').join("") +
        '</tbody></table></div>'
      : '<div class="school-empty">هنوز رکوردی ثبت نشده است.</div>';
  }

  function setupGrades() {
    const section = $("#grades");
    if (!section || $("#js-grade-form")) return;

    section.insertAdjacentHTML("beforeend", '<article class="card school-feature-card"><h3>ثبت نمره جدید</h3>' +
      '<p>نمره بین صفر تا بیست ثبت می‌شود و در پنل دانش‌آموز و والدین این نسخه آزمایشی قابل مشاهده است.</p>' +
      '<form id="js-grade-form" class="school-feature-form"><label>دانش‌آموز<select name="studentId" required>' + studentOptions() + '</select></label>' +
      '<label>نام درس<input name="subject" required maxlength="50" placeholder="مثلاً ریاضی"></label>' +
      '<label>نمره از ۲۰<input type="number" name="score" min="0" max="20" step="0.25" required></label>' +
      '<label>نوع ارزیابی<select name="type"><option>مستمر</option><option>پایانی</option><option>فعالیت کلاسی</option><option>آزمون</option></select></label>' +
      '<div class="school-field-wide"><button class="school-action school-action-primary" type="submit">ثبت نمره</button></div></form>' +
      '<div id="js-grade-list"></div><div class="school-action-row"><button type="button" class="school-action js-grade-export">خروجی نمرات CSV</button></div></article>');

    $("#js-grade-form").addEventListener("submit", (event) => {
      event.preventDefault();

      const d = Object.fromEntries(new FormData(event.currentTarget).entries());
      const score = Number(d.score);

      if (!Number.isFinite(score) || score < 0 || score > 20) {
        store.toast("نمره باید بین صفر تا بیست باشد.", "error");
        return;
      }

      store.update((next) => next.grades.unshift({
        id: store.createId("grade"),
        studentId: d.studentId,
        subject: d.subject.trim(),
        score,
        type: d.type,
        createdAt: new Date().toISOString()
      }));

      event.currentTarget.elements.subject.value = "";
      event.currentTarget.elements.score.value = "";
      store.toast("نمره ثبت شد.");
    });

    $(".js-grade-export", section).addEventListener("click", () => {
      const rows = [["شماره دانش‌آموزی", "درس", "نمره", "نوع ارزیابی", "تاریخ"]];
      get().grades.forEach((g) => rows.push([g.studentId, g.subject, g.score, g.type, g.createdAt]));
      store.exportCSV("school-grades.csv", rows);
    });
  }

  function renderGrades() {
    const host = $("#js-grade-list");
    if (!host) return;

    const data = get();
    const names = new Map(data.students.map((s) => [s.id, s.name]));
    const items = data.grades.slice(0, 15);

    host.innerHTML = items.length
      ? '<div class="school-feature-table-wrap"><table class="school-feature-table"><thead><tr><th>دانش‌آموز</th><th>درس</th><th>نمره</th><th>ارزیابی</th><th>تاریخ</th></tr></thead><tbody>' +
        items.map((g) => '<tr><td>' + esc(names.get(g.studentId) || g.studentId) + '</td><td>' + esc(g.subject) + '</td><td>' + esc(g.score) + '</td><td>' + esc(g.type) + '</td><td>' + esc(store.formatDate(g.createdAt)) + '</td></tr>').join("") +
        '</tbody></table></div>'
      : '<div class="school-empty">هنوز نمره‌ای توسط مدیر ثبت نشده است.</div>';
  }

  function setupAnnouncements() {
    const section = $("#announcements-list");
    if (!section || $("#js-announcement-form")) return;

    section.insertAdjacentHTML("beforeend", '<article class="card school-feature-card"><h3>ارسال اطلاعیه جدید</h3>' +
      '<p>اطلاعیه در پنل دانش‌آموز و والدین همین مرورگر نمایش داده می‌شود.</p>' +
      '<form id="js-announcement-form" class="school-feature-form"><label class="school-field-wide">عنوان<input name="title" required maxlength="90"></label>' +
      '<label class="school-field-wide">متن اطلاعیه<textarea name="body" required maxlength="500" rows="3"></textarea></label>' +
      '<div class="school-field-wide"><button class="school-action school-action-primary" type="submit">انتشار اطلاعیه</button></div></form><div id="js-announcement-list"></div></article>');

    $("#js-announcement-form").addEventListener("submit", (event) => {
      event.preventDefault();

      const d = Object.fromEntries(new FormData(event.currentTarget).entries());

      store.update((next) => next.announcements.unshift({
        id: store.createId("notice"),
        title: d.title.trim(),
        body: d.body.trim(),
        createdAt: new Date().toISOString()
      }));

      event.currentTarget.reset();
      store.toast("اطلاعیه منتشر شد.");
    });
  }

  function renderAnnouncements() {
    const host = $("#js-announcement-list");
    if (!host) return;

    const items = get().announcements;

    host.innerHTML = items.length
      ? '<div class="school-notice-list">' + items.map((n) => '<div class="school-notice"><strong>' + esc(n.title) + '</strong><p>' + esc(n.body) + '</p><small>' + esc(store.formatDate(n.createdAt)) + '</small></div>').join("") + '</div>'
      : '<div class="school-empty">اطلاعیه‌ای وجود ندارد.</div>';
  }

  function setupInbox() {
    const section = $("#parents");
    if (!section || $("#js-message-inbox")) return;

    const card = document.createElement("article");
    card.id = "js-message-inbox";
    card.className = "card school-feature-card";
    card.innerHTML = '<h3>صندوق پیام‌های والدین و دانش‌آموزان</h3><p>پیام‌های ثبت‌شده در نسخه آزمایشی همین مرورگر اینجا نمایش داده می‌شوند.</p><div id="js-inbox-list"></div>';

    section.appendChild(card);
  }

  function renderInbox() {
    const host = $("#js-inbox-list");
    if (!host) return;

    const items = get().messages.slice().reverse();

    host.innerHTML = items.length
      ? '<div class="school-message-list">' + items.map((m) => '<div class="school-message"><strong>' + esc(m.senderLabel || m.sender) + ' · ' + esc(m.subject || "پیام به مدرسه") + '</strong><p>' + esc(m.body) + '</p><small>' + esc(store.formatDate(m.createdAt)) + '</small></div>').join("") + '</div>'
      : '<div class="school-empty">هنوز پیامی دریافت نشده است.</div>';
  }

  function refresh() {
    renderStudents();
    renderAttendance();
    renderGrades();
    renderAnnouncements();
    renderInbox();

    [
      "#js-attendance-form select[name='studentId']",
      "#js-grade-form select[name='studentId']"
    ].forEach((selector) => {
      const select = $(selector);
      if (!select) return;

      const previous = select.value;
      select.innerHTML = studentOptions();

      if ([...select.options].some((option) => option.value === previous)) {
        select.value = previous;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupStudentTools();
    setupAttendance();
    setupGrades();
    setupAnnouncements();
    setupInbox();
    refresh();

    document.addEventListener("school:data-changed", refresh);
  });
})();
