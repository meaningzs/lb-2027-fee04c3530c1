/**
 * Life Board OS — Toast Notifications & Celebration Effects
 */

export function toast(msg, kind = "info") {
  if (typeof document === "undefined") return;
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = String(msg || "");
  el.className = "toast" + (kind && kind !== "info" ? ` toast-${kind}` : "");
  el.style.display = "block";
  clearTimeout(el._t);
  el._t = setTimeout(() => {
    el.style.display = "none";
  }, 3200);
}

export function confetti() {
  if (typeof document === "undefined") return;
  const c = document.createElement("div");
  c.className = "confetti";
  const cols = ["#7d9b76", "#4f46e5", "#d97706", "#ec4899"];
  for (let i = 0; i < 60; i++) {
    const x = document.createElement("i");
    x.style.left = Math.random() * 100 + "%";
    x.style.background = cols[i % 4];
    x.style.animationDelay = Math.random() * 0.4 + "s";
    c.appendChild(x);
  }
  document.body.appendChild(c);
  setTimeout(() => c.remove(), 2400);
}
