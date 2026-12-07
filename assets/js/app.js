import { initLoginPage, enforcePanelRole } from "./modules/auth.js?v=admin-login-20261207-2";
import { initAdminPanel } from "./modules/admin.js";
import { initStudentPanel } from "./modules/student.js";
import { initParentPanel } from "./modules/parent.js";
import { initSupportMessaging } from "./modules/support.js";

function normalizePersianText(value) {
  return String(value ?? "")
    .toLocaleLowerCase("fa")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function setupSchoolTableSearch() {
  const searchInput = document.querySelector('.search-box input[type="search"]');
  if (!searchInput) return;

  const rows = Array.from(document.querySelectorAll("table tbody tr"));
  if (!rows.length) return;

  const searchableRows = rows.map((row) => ({
    element: row,
    text: normalizePersianText(row.textContent)
  }));

  searchInput.addEventListener("input", () => {
    const query = normalizePersianText(searchInput.value);
    searchableRows.forEach(({ element, text }) => {
      element.hidden = query !== "" && !text.includes(query);
    });
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  const path = window.location.pathname;
  const panelRole =
    path.includes("/school-panel/") ? "admin" :
    path.includes("/student-panel/") ? "student" :
    path.includes("/parent-panel/") ? "parent" : null;

  if (!panelRole) {
    initLoginPage();
    return;
  }

  const session = await enforcePanelRole();
  if (!session) return;

  if (panelRole === "admin") {
    await initAdminPanel(session);
  } else if (panelRole === "student") {
    await initStudentPanel(session);
    initSupportMessaging({ user: session.user });
  } else if (panelRole === "parent") {
    await initParentPanel(session);
    initSupportMessaging({ user: session.user });
  }

  setupSchoolTableSearch();
});
