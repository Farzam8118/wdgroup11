
(() => {
  "use strict";

  const STORAGE_KEY = "smart-school-demo-v1";
  let memoryState = null;

  const createInitialState = () => ({
    version: 1,
    students: [
      { id: "14051001", name: "محمد رضایی", grade: "دهم", className: "۱۰۱", status: "فعال" },
      { id: "14051002", name: "علی محمدی", grade: "یازدهم", className: "۲۰۲", status: "فعال" },
      { id: "14051003", name: "سینا کریمی", grade: "دوازدهم", className: "۳۰۱", status: "در انتظار بررسی" }
    ],
    grades: [],
    attendance: [],
    homework: [
      { id: "hw-1", title: "حل تمرین فصل سوم", subject: "ریاضی", due: "۱۴۰۵/۰۹/۱۰", status: "pending" },
      { id: "hw-2", title: "تحقیق درباره انرژی", subject: "فیزیک", due: "۱۴۰۵/۰۹/۰۵", status: "done" },
      { id: "hw-3", title: "تمرین درس پنجم", subject: "زبان انگلیسی", due: "۱۴۰۵/۰۹/۱۲", status: "pending" },
      { id: "hw-4", title: "خلاصه درس چهارم", subject: "ادبیات فارسی", due: "۱۴۰۵/۰۹/۰۹", status: "pending" }
    ],
    announcements: [
      { id: "notice-1", title: "برگزاری آزمون میان‌ترم", body: "برنامه امتحانات میان‌ترم در سامانه قرار گرفت.", createdAt: new Date().toISOString() },
      { id: "notice-2", title: "جلسه اولیا و مربیان", body: "جلسه ماهانه اولیا و مربیان در سالن اجتماعات برگزار می‌شود.", createdAt: new Date().toISOString() }
    ],
    messages: []
  });

  function readState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        memoryState = createInitialState();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryState));
        return memoryState;
      }
      const parsed = JSON.parse(raw);
      const defaults = createInitialState();
      memoryState = {
        ...defaults,
        ...parsed,
        students: Array.isArray(parsed.students) ? parsed.students : defaults.students,
        grades: Array.isArray(parsed.grades) ? parsed.grades : [],
        attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
        homework: Array.isArray(parsed.homework) ? parsed.homework : defaults.homework,
        announcements: Array.isArray(parsed.announcements) ? parsed.announcements : defaults.announcements,
        messages: Array.isArray(parsed.messages) ? parsed.messages : []
      };
      return memoryState;
    } catch (error) {
      console.warn("School demo storage is unavailable; using temporary memory.", error);
      if (!memoryState) memoryState = createInitialState();
      return memoryState;
    }
  }

  function saveState(nextState) {
    memoryState = nextState;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (error) {
      console.warn("Could not save school demo data to this browser.", error);
    }
    document.dispatchEvent(new CustomEvent("school:data-changed", { detail: nextState }));
    return nextState;
  }

  function updateState(mutator) {
    const next = readState();
    mutator(next);
    return saveState(next);
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function normalize(value) {
    return String(value ?? "")
      .toLocaleLowerCase("fa")
      .replace(/[يى]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/\u200c/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function createId(prefix) {
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  }

  function todayISO() {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return escapeHTML(value);
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" }).format(date);
  }

  function showToast(message, type = "success") {
    let host = document.getElementById("school-toast-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "school-toast-host";
      host.className = "school-toast-host";
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    const toast = document.createElement("div");
    toast.className = "school-toast " + (type === "error" ? "is-error" : "");
    toast.textContent = message;
    host.appendChild(toast);
    window.setTimeout(() => toast.remove(), 3500);
  }

  function exportCSV(filename, rows) {
    const csv = rows.map((row) => row.map((cell) => {
      const value = String(cell ?? "").replace(/"/g, '""');
      return '"' + value + '"';
    }).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  window.SchoolStore = Object.freeze({
    get: readState,
    save: saveState,
    update: updateState,
    escapeHTML,
    normalize,
    createId,
    todayISO,
    formatDate,
    toast: showToast,
    exportCSV,
    studentDemoId: "14051002"
  });

  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      document.dispatchEvent(new CustomEvent("school:data-changed", { detail: readState() }));
    }
  });

  readState();
})();
