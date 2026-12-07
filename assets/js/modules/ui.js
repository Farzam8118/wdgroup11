export function showToast(message, type = "success") {
  let region = document.querySelector(".app-toast-region");
  if (!region) {
    region = document.createElement("div");
    region.className = "app-toast-region";
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }

  const toast = document.createElement("div");
  toast.className = `app-toast app-toast-${type}`;
  toast.textContent = message;
  region.append(toast);

  window.setTimeout(() => {
    toast.classList.add("is-leaving");
    window.setTimeout(() => toast.remove(), 220);
  }, 3600);
}

export function addSectionButton(section, text, onClick, options = {}) {
  if (!section || section.querySelector(`[data-feature-button="${options.id}"]`)) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = options.className || "app-action-button";
  button.dataset.featureButton = options.id || text;
  button.textContent = text;
  button.addEventListener("click", onClick);

  const holder =
    section.querySelector(".card-header") ||
    section.querySelector(".section-heading") ||
    section.querySelector(".card-head") ||
    section;

  holder.append(button);
}

export function openFormDialog({ title, fields, submitText = "ثبت اطلاعات", onSubmit }) {
  const overlay = document.createElement("div");
  overlay.className = "app-modal-backdrop";
  overlay.setAttribute("role", "presentation");

  const dialog = document.createElement("section");
  dialog.className = "app-modal";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", title);

  const header = document.createElement("header");
  header.className = "app-modal-header";

  const heading = document.createElement("h2");
  heading.textContent = title;

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "app-modal-close";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "بستن پنجره");

  header.append(heading, closeButton);

  const form = document.createElement("form");
  form.className = "app-modal-form";

  const fieldGrid = document.createElement("div");
  fieldGrid.className = "app-modal-grid";

  for (const field of fields) {
    const wrapper = document.createElement("label");
    wrapper.className = "app-modal-field";
    if (field.fullWidth) wrapper.classList.add("app-modal-field-wide");

    const label = document.createElement("span");
    label.textContent = field.label;
    wrapper.append(label);

    let input;
    if (field.type === "select") {
      input = document.createElement("select");
      input.className = "app-modal-input";
      if (field.placeholder) {
        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = field.placeholder;
        input.append(placeholder);
      }
      (field.options || []).forEach((option) => {
        const item = document.createElement("option");
        item.value = String(option.value);
        item.textContent = option.label;
        input.append(item);
      });
    } else if (field.type === "textarea") {
      input = document.createElement("textarea");
      input.rows = field.rows || 4;
      input.className = "app-modal-input";
    } else {
      input = document.createElement("input");
      input.type = field.type || "text";
      input.className = "app-modal-input";
    }

    input.name = field.name;
    input.required = Boolean(field.required);
    input.placeholder = field.placeholder || "";
    if (field.value !== undefined) input.value = field.value;
    if (field.min !== undefined) input.min = String(field.min);
    if (field.max !== undefined) input.max = String(field.max);
    if (field.step !== undefined) input.step = String(field.step);
    wrapper.append(input);
    fieldGrid.append(wrapper);
  }

  const actions = document.createElement("div");
  actions.className = "app-modal-actions";

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "app-modal-cancel";
  cancelButton.textContent = "انصراف";

  const submitButton = document.createElement("button");
  submitButton.type = "submit";
  submitButton.className = "app-modal-submit";
  submitButton.textContent = submitText;

  actions.append(cancelButton, submitButton);
  form.append(fieldGrid, actions);
  dialog.append(header, form);
  overlay.append(dialog);
  document.body.append(overlay);

  const close = () => {
    document.removeEventListener("keydown", onKeyDown);
    overlay.remove();
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape") close();
  };

  closeButton.addEventListener("click", close);
  cancelButton.addEventListener("click", close);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });
  document.addEventListener("keydown", onKeyDown);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    submitButton.disabled = true;
    submitButton.textContent = "در حال ثبت...";
    try {
      await onSubmit(values);
      close();
    } catch (error) {
      showToast(error?.message || "ثبت اطلاعات انجام نشد.", "error");
      submitButton.disabled = false;
      submitButton.textContent = submitText;
    }
  });

  const firstInput = form.querySelector("input, select, textarea");
  firstInput?.focus();
  return { close, form };
}

export function setEmptyState(tbody, columnCount, message) {
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.colSpan = columnCount;
  cell.className = "app-empty-state";
  cell.textContent = message;
  row.append(cell);
  tbody.replaceChildren(row);
}

export function createCell(text) {
  const cell = document.createElement("td");
  cell.textContent = text ?? "—";
  return cell;
}
