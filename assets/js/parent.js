
(() => {
  "use strict";
  const store = window.SchoolStore;
  if (!store || !document.getElementById("dashboard")) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = store.escapeHTML;
  let selectedStudentId = store.studentDemoId;

  function childOptions() {
    return store.get().students.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.name) + ' · ' + esc(s.grade) + '</option>').join("");
  }
  function ensureDemoNote() {
    if ($(".school-demo-note")) return;
    const target = $("#dashboard");
    if (target) target.insertAdjacentHTML("afterbegin", '<div class="school-demo-note">حالت آزمایشی: این پنل برای نمایش نمونه به حساب آزمایشی دانش‌آموز متصل است. اطلاعات هنوز با حساب‌های واقعی و دستگاه‌های دیگر همگام نیست.</div>');
  }
  function setupChildSelector() {
    const section = $("#dashboard");
    if (!section || $("#js-parent-child-select")) return;
    const panel = document.createElement("div");
    panel.className = "school-data-panel";
    panel.innerHTML = '<h3>انتخاب فرزند برای مشاهده گزارش</h3><label>دانش‌آموز<select id="js-parent-child-select">' + childOptions() + '</select></label><div id="js-parent-child-summary"></div>';
    section.insertBefore(panel, section.firstElementChild);
    const select = $("#js-parent-child-select");
    if ([...select.options].some((o) => o.value === selectedStudentId)) select.value = selectedStudentId;
    else if (select.options.length) selectedStudentId = select.options[0].value;
    select.addEventListener("change", () => { selectedStudentId = select.value; refresh(); });
    renderChildSummary();
  }
  function renderChildSummary() {
    const host = $("#js-parent-child-summary");
    if (!host) return;
    const student = store.get().students.find((s) => s.id === selectedStudentId);
    host.innerHTML = student ? '<div class="school-stat-line"><span class="school-stat-chip">نام: ' + esc(student.name) + '</span><span class="school-stat-chip">شماره: ' + esc(student.id) + '</span><span class="school-stat-chip">پایه: ' + esc(student.grade) + '</span><span class="school-stat-chip">کلاس: ' + esc(student.className) + '</span></div>' : '<div class="school-empty">دانش‌آموزی انتخاب نشده است.</div>';
  }
  function addLivePanel(sectionId, panelId, heading) {
    const section = $("#" + sectionId);
    if (!section || $("#" + panelId)) return null;
    const panel = document.createElement("div");
    panel.id = panelId;
    panel.className = "school-data-panel";
    panel.innerHTML = "<h3>" + heading + '</h3><div class="js-live-content"></div>';
    section.insertBefore(panel, section.firstElementChild);
    return panel;
  }
  function renderGrades() {
    const panel = addLivePanel("grades", "js-parent-grades", "نمرات ثبت‌شده توسط مدیر");
    const host = panel ? $(".js-live-content", panel) : $("#js-parent-grades .js-live-content");
    if (!host) return;
    const items = store.get().grades.filter((g) => g.studentId === selectedStudentId);
    if (!items.length) { host.innerHTML = '<div class="school-empty">هنوز نمره جدیدی برای این دانش‌آموز ثبت نشده است.</div>'; return; }
    const average = items.reduce((sum,g) => sum + Number(g.score),0) / items.length;
    host.innerHTML = '<div class="school-stat-line"><span class="school-stat-chip">تعداد نمرات جدید: ' + items.length + '</span><span class="school-stat-chip">میانگین: ' + average.toFixed(2) + '</span></div>' +
      '<div class="school-feature-table-wrap"><table class="school-feature-table"><thead><tr><th>درس</th><th>نمره</th><th>ارزیابی</th><th>تاریخ</th></tr></thead><tbody>' +
      items.map((g) => '<tr><td>' + esc(g.subject) + '</td><td>' + esc(g.score) + '</td><td>' + esc(g.type) + '</td><td>' + esc(store.formatDate(g.createdAt)) + '</td></tr>').join("") +
      '</tbody></table></div>';
  }
  function renderAttendance() {
    const panel = addLivePanel("attendance", "js-parent-attendance", "حضور و غیاب ثبت‌شده توسط مدیر");
    const host = panel ? $(".js-live-content", panel) : $("#js-parent-attendance .js-live-content");
    if (!host) return;
    const items = store.get().attendance.filter((a) => a.studentId === selectedStudentId).slice().sort((a,b) => b.date.localeCompare(a.date));
    const present = items.filter((a) => a.status === "حاضر").length;
    const absent = items.filter((a) => a.status === "غایب").length;
    const late = items.filter((a) => a.status === "تأخیر").length;
    host.innerHTML = '<div class="school-stat-line"><span class="school-stat-chip">حاضر: ' + present + '</span><span class="school-stat-chip">غایب: ' + absent + '</span><span class="school-stat-chip">تأخیر: ' + late + '</span></div>' +
      (items.length ? '<div class="school-feature-table-wrap"><table class="school-feature-table"><thead><tr><th>تاریخ</th><th>وضعیت</th><th>توضیحات</th></tr></thead><tbody>' +
      items.map((a) => '<tr><td>' + esc(store.formatDate(a.date)) + '</td><td>' + esc(a.status) + '</td><td>' + esc(a.note || "—") + '</td></tr>').join("") +
      '</tbody></table></div>' : '<div class="school-empty">هنوز رکورد جدیدی برای این دانش‌آموز ثبت نشده است.</div>');
  }
  function renderHomework() {
    const panel = addLivePanel("homework", "js-parent-homework", "وضعیت تکالیف");
    const host = panel ? $(".js-live-content", panel) : $("#js-parent-homework .js-live-content");
    if (!host) return;
    const tasks = store.get().homework;
    host.innerHTML = tasks.length ? '<div class="school-task-list">' + tasks.map((t) => '<div class="school-task ' + (t.status === "done" ? "is-done" : "") + '"><div><strong>' + esc(t.title) + '</strong><small>' + esc(t.subject) + ' · مهلت: ' + esc(t.due || "تعیین نشده") + '</small></div><span class="school-status ' + (t.status === "done" ? "" : "is-pending") + '">' + (t.status === "done" ? "انجام‌شده" : "در انتظار") + '</span></div>').join("") + '</div>' : '<div class="school-empty">تکلیفی وجود ندارد.</div>';
  }
  function renderNotifications() {
    const panel = addLivePanel("notifications", "js-parent-notices", "اطلاعیه‌های جدید مدرسه");
    const host = panel ? $(".js-live-content", panel) : $("#js-parent-notices .js-live-content");
    if (!host) return;
    const notices = store.get().announcements;
    host.innerHTML = notices.length ? '<div class="school-notice-list">' + notices.map((n) => '<div class="school-notice"><strong>' + esc(n.title) + '</strong><p>' + esc(n.body) + '</p><small>' + esc(store.formatDate(n.createdAt)) + '</small></div>').join("") + '</div>' : '<div class="school-empty">اطلاعیه‌ای وجود ندارد.</div>';
  }
  function setupParentMessages() {
    const section = $("#messages");
    if (!section || $("#js-parent-message-form")) return;
    const panel = document.createElement("div");
    panel.className = "school-data-panel";
    panel.innerHTML = '<h3>ارسال پیام به مدرسه</h3><form id="js-parent-message-form" class="school-feature-form"><label>موضوع<input name="subject" required maxlength="80"></label><label class="school-field-wide">متن پیام<textarea name="body" rows="3" required maxlength="700"></textarea></label><div class="school-field-wide"><button type="submit" class="school-action school-action-primary">ارسال پیام</button></div></form><div id="js-parent-sent-messages" class="school-message-list"></div>';
    section.insertBefore(panel, section.firstElementChild);
    $("#js-parent-message-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const d = Object.fromEntries(new FormData(event.currentTarget).entries());
      store.update((next) => next.messages.push({ id:store.createId("message"), sender:"parent", senderLabel:"والدین", subject:d.subject.trim(), body:d.body.trim(), createdAt:new Date().toISOString(), studentId:selectedStudentId }));
      event.currentTarget.reset();
      store.toast("پیام در نسخه آزمایشی ثبت شد.");
    });
    renderMessages();
  }
  function renderMessages() {
    const host = $("#js-parent-sent-messages");
    if (!host) return;
    const messages = store.get().messages.filter((m) => m.sender === "parent");
    host.innerHTML = messages.length ? messages.slice().reverse().map((m) => '<div class="school-message"><strong>' + esc(m.subject) + '</strong><p>' + esc(m.body) + '</p><small>' + esc(store.formatDate(m.createdAt)) + '</small></div>').join("") : '<div class="school-empty">هنوز پیامی ارسال نکرده‌اید.</div>';
  }
  function refresh() {
    const select = $("#js-parent-child-select");
    if (select) {
      const current = selectedStudentId;
      select.innerHTML = childOptions();
      if ([...select.options].some((o) => o.value === current)) select.value = current;
      else if (select.options.length) selectedStudentId = select.options[0].value;
    }
    renderChildSummary(); renderGrades(); renderAttendance(); renderHomework(); renderNotifications(); renderMessages();
  }
  document.addEventListener("DOMContentLoaded", () => {
    ensureDemoNote(); setupChildSelector(); renderGrades(); renderAttendance(); renderHomework(); renderNotifications(); setupParentMessages();
    document.addEventListener("school:data-changed", refresh);
  });
})();
