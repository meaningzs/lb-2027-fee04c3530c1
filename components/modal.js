/**
 * Life Board OS — Shared Drawer Modal Component
 */

let modalBound = false;

export function initModal() {
  if (typeof document === "undefined" || modalBound) return;
  const bg = document.getElementById("modal-bg");
  if (bg) {
    bg.addEventListener("click", (e) => {
      if (e.target === bg) closeModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const m = document.getElementById("modal-bg");
      if (m && m.classList.contains("open")) closeModal();
    }
  });
  modalBound = true;
}

export function openModal({ title = "상세", bodyHtml = "", onOpen = null } = {}) {
  if (typeof document === "undefined") return;
  initModal();
  const titleEl = document.getElementById("modal-title");
  const bodyEl = document.getElementById("modal-body");
  const bgEl = document.getElementById("modal-bg");
  if (titleEl) titleEl.textContent = title;
  if (bodyEl) bodyEl.innerHTML = bodyHtml;
  if (bgEl) {
    bgEl.classList.add("open");
    bgEl.setAttribute("aria-hidden", "false");
  }
  if (typeof onOpen === "function" && bodyEl) {
    onOpen(bodyEl);
  }
}

export function closeModal() {
  if (typeof document === "undefined") return;
  const bgEl = document.getElementById("modal-bg");
  if (bgEl) {
    bgEl.classList.remove("open");
    bgEl.setAttribute("aria-hidden", "true");
  }
}
