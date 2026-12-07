
(() => {
  "use strict";
  const store = window.SchoolStore;
  if (!store || !document.getElementById("dashboard")) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = store.escapeHTML;
  const studentId = store.studentDemoId;

  function statusClass(status) {
    return status === "غایب" ? "is-absent" : status === "تأخیر" ? "is-late" : "";
  }
  function ensureDemoNote() {
    if ($(".school-demo-note")) return;
    const target = $("#dashboard");
    if (target) target.insertAdjacentHTML("afterbegin", '<div class="school-demo-note">حالت آزمایشی: تغییرات این پنل در حافظه همین مرورگر ذخیره می‌شود و هنوز بین دستگاه‌ها همگام نیست.</div>');
  }
  function renderGrades() {
    const section = $("#grades");
    if (!section || $("#js-student-grades")) return;
    const panel = document.createElement("div");
    panel.id = "js-student-grades";
    panel.className = "school-data-panel";
    section.insertBefore(panel, section.firstElementChild);
    updateGrades();
  }
  function updateGrades() {
    const panel = $("#js-student-grades");
    if (!panel) return;
    const items = store.get().grades.filter((g) => g.studentId === studentId);
    if (!items.length) {
      panel.innerHTML = '<h3>نمرات ثبت‌شده توسط مدیر</h3><div class="school-empty">هنوز نمره جدیدی برای حساب آزمایشی شما ثبت نشده است. اطلاعات نمونه پایین صفحه همچنان نمایشی است.</div>';
      return;
    }
    const average = items.reduce((sum, item) => sum + Number(item.score), 0) / items.length;
    panel.innerHTML = '<h3>نمرات ثبت‌شده توسط مدیر</h3><div class="school-stat-line"><span class="school-stat-chip">تعداد نمرات: ' + items.length + '</span><span class="school-stat-chip">میانگین نمرات جدید: ' + average.toFixed(2) + '</span></div>' +
      '<div class="school-feature-table-wrap"><table class="school-feature-table"><thead><tr><th>درس</th><th>نمره</th><th>نوع ارزیابی</th><th>تاریخ</th></tr></thead><tbody>' +
      items.map((g) => '<tr><td>' + esc(g.subject) + '</td><td>' + esc(g.score) + '</td><td>' + esc(g.type) + '</td><td>' + esc(store.formatDate(g.createdAt)) + '</td></tr>').join("") +
      '</tbody></table></div><div class="school-action-row"><button type="button" class="school-action js-print-report">چاپ / ذخیره گزارش</button></div>';
    $(".js-print-report", panel).addEventListener("click", () => window.print());
  }
  function renderAttendance() {
    const section = $("#attendance");
    if (!section || $("#js-student-attendance")) return;
    const panel = document.createElement("div");
    panel.id = "js-student-attendance";
    panel.className = "school-data-panel";
    section.insertBefore(panel, section.firstElementChild);
    updateAttendance();
  }
  function updateAttendance() {
    const panel = $("#js-student-attendance");
    if (!panel) return;
    const items = store.get().attendance.filter((a) => a.studentId === studentId).slice().sort((a,b) => b.date.localeCompare(a.date));
    const present = items.filter((a) => a.status === "حاضر").length;
    const absent = items.filter((a) => a.status === "غایب").length;
    const late = items.filter((a) => a.status === "تأخیر").length;
    panel.innerHTML = '<h3>سوابق ثبت‌شده توسط مدرسه</h3><div class="school-stat-line"><span class="school-stat-chip">حاضر: ' + present + '</span><span class="school-stat-chip">غایب: ' + absent + '</span><span class="school-stat-chip">تأخیر: ' + late + '</span></div>' +
      (items.length ? '<div class="school-feature-table-wrap"><table class="school-feature-table"><thead><tr><th>تاریخ</th><th>وضعیت</th><th>توضیحات</th></tr></thead><tbody>' +
      items.map((a) => '<tr><td>' + esc(store.formatDate(a.date)) + '</td><td><span class="school-status ' + statusClass(a.status) + '">' + esc(a.status) + '</span></td><td>' + esc(a.note || "—") + '</td></tr>').join("") +
      '</tbody></table></div>' : '<div class="school-empty">هنوز رکوردی از طرف مدیر ثبت نشده است.</div>');
  }
  function setupHomework() {
    const section = $("#homework");
    if (!section || $("#js-student-homework")) return;
    const panel = document.createElement("div");
    panel.id = "js-student-homework";
    panel.className = "school-data-panel";
    panel.innerHTML = '<h3>پیگیری تکالیف در نسخه آزمایشی</h3><p>برای تغییر وضعیت، روی دکمه هر تکلیف بزن.</p><div id="js-student-task-list" class="school-task-list"></div>';
    section.insertBefore(panel, section.firstElementChild);
    renderHomework();
  }
  function renderHomework() {
    const host = $("#js-student-task-list");
    if (!host) return;
    const tasks = store.get().homework;
    host.innerHTML = tasks.length ? tasks.map((task) => '<div class="school-task ' + (task.status === "done" ? "is-done" : "") + '"><div><strong>' + esc(task.title) + '</strong><small>' + esc(task.subject) + ' · مهلت: ' + esc(task.due || "تعیین نشده") + '</small></div>' +
      '<button type="button" class="school-action school-action-small js-task-toggle" data-id="' + esc(task.id) + '">' + (task.status === "done" ? "بازگردانی" : "انجام شد") + '</button></div>').join("") :
      '<div class="school-empty">تکلیفی ثبت نشده است.</div>';
    host.querySelectorAll(".js-task-toggle").forEach((button) => {
      button.addEventListener("click", () => {
        store.update((next) => {
          const task = next.homework.find((item) => item.id === button.dataset.id);
          if (task) task.status = task.status === "done" ? "pending" : "done";
        });
        store.toast("وضعیت تکلیف به‌روزرسانی شد.");
      });
    });
  }
  function setupNotifications() {
    const section = $("#notifications");
    if (!section || $("#js-student-notices")) return;
    const panel = document.createElement("div");
    panel.id = "js-student-notices";
    panel.className = "school-data-panel";
    panel.innerHTML = '<h3>اطلاعیه‌های منتشرشده توسط مدرسه</h3><div id="js-student-notice-list" class="school-notice-list"></div>';
    section.insertBefore(panel, section.firstElementChild);
    renderNotifications();
  }
  function renderNotifications() {
    const host = $("#js-student-notice-list");
    if (!host) return;
    const notices = store.get().announcements;
    host.innerHTML = notices.length ? notices.map((n) => '<div class="school-notice"><strong>' + esc(n.title) + '</strong><p>' + esc(n.body) + '</p><small>' + esc(store.formatDate(n.createdAt)) + '</small></div>').join("") : '<div class="school-empty">اطلاعیه‌ای وجود ندارد.</div>';
  }
  function setupMessages() {
    const section = $("#messages");
    if (!section || $("#js-student-message-form")) return;
    const panel = document.createElement("div");
    panel.className = "school-data-panel";
    panel.innerHTML = '<h3>ارسال پیام به مدرسه</h3><form id="js-student-message-form" class="school-feature-form"><label>موضوع<input name="subject" required maxlength="80"></label><label class="school-field-wide">متن پیام<textarea name="body" rows="3" required maxlength="700"></textarea></label><div class="school-field-wide"><button type="submit" class="school-action school-action-primary">ارسال پیام</button></div></form><div id="js-student-sent-messages" class="school-message-list"></div>';
    section.insertBefore(panel, section.firstElementChild);
    $("#js-student-message-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const d = Object.fromEntries(new FormData(event.currentTarget).entries());
      store.update((next) => next.messages.push({ id:store.createId("message"), sender:"student", senderLabel:"دانش‌آموز", subject:d.subject.trim(), body:d.body.trim(), createdAt:new Date().toISOString() }));
      event.currentTarget.reset();
      store.toast("پیام در نسخه آزمایشی ثبت شد.");
    });
    renderMessages();
  }
  function renderMessages() {
    const host = $("#js-student-sent-messages");
    if (!host) return;
    const messages = store.get().messages.filter((m) => m.sender === "student");
    host.innerHTML = messages.length ? messages.slice().reverse().map((m) => '<div class="school-message"><strong>' + esc(m.subject) + '</strong><p>' + esc(m.body) + '</p><small>' + esc(store.formatDate(m.createdAt)) + '</small></div>').join("") : '<div class="school-empty">هنوز پیامی ارسال نکرده‌اید.</div>';
  }
  function refresh() {
    updateGrades(); updateAttendance(); renderHomework(); renderNotifications(); renderMessages();
  }
  document.addEventListener("DOMContentLoaded", () => {
    ensureDemoNote(); renderGrades(); renderAttendance(); setupHomework(); setupNotifications(); setupMessages();
    document.addEventListener("school:data-changed", refresh);
  });
})();
