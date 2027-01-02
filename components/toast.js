/**
 * Life Board OS — Toast Notifications & Celebration Effects (STEP 04)
 * Respects reduced-motion setting & harmonized v3.7 palette.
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
  if (document.documentElement.dataset.reducedMotion === "true") return;
  if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  const c = document.createElement("div");
  c.className = "confetti";
  const cols = ["#FFC6AC", "#C4C1A4", "#9E4726", "#9E9FA5"];
  for (let i = 0; i < 48; i++) {
    const x = document.createElement("i");
    x.style.left = Math.random() * 100 + "%";
    x.style.background = cols[i % 4];
    x.style.animationDelay = Math.random() * 0.35 + "s";
    c.appendChild(x);
  }
  document.body.appendChild(c);
  setTimeout(() => c.remove(), 2200);
}
