(() => {
  "use strict";

  function normalizePersianText(value) {
    return String(value ?? "")
      .toLocaleLowerCase("fa")
      .replace(/[يى]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/\u200c/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function setupDemoLoginValidation() {
    const loginPanels = document.querySelectorAll(".login-form");

    loginPanels.forEach((panel) => {
      const username = panel.querySelector('input[type="text"]');
      const password = panel.querySelector('input[type="password"]');
      const submitLink = panel.querySelector(".submit-link");

      if (!username || !password || !submitLink) return;

      submitLink.addEventListener("click", (event) => {
        const missingField = !username.value.trim()
          ? username
          : !password.value.trim()
            ? password
            : null;

        if (!missingField) return;

        event.preventDefault();
        window.alert("لطفاً نام کاربری و رمز عبور را وارد کنید.");
        missingField.focus();
      });
    });
  }

  function setupSchoolTableSearch() {
    const searchInput = document.querySelector(
      '.search-box input[type="search"]'
    );

    if (!searchInput) return;

    const rows = Array.from(document.querySelectorAll("table tbody tr"));
    if (rows.length === 0) return;

    const searchableRows = rows.map((row) => ({
      element: row,
      text: normalizePersianText(row.textContent),
    }));

    searchInput.addEventListener("input", () => {
      const query = normalizePersianText(searchInput.value);

      searchableRows.forEach(({ element, text }) => {
        element.hidden = query !== "" && !text.includes(query);
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupDemoLoginValidation();
    setupSchoolTableSearch();
  });
})();
