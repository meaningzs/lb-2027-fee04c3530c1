/**
 * Life Board OS — Vision Board Module
 * Versioned vision board, 10-photo gallery with canvas resize & validation, and daily 1-line log.
 */

import { apiPost } from "../../js/api.js";
import { store } from "../../js/state.js";
import { postAndRefresh } from "../../js/sync.js";
import { esc, formatDate, localDateStr, parseJsonArr, parseJsonObj } from "../../js/utils.js";
import { validateDailyLogForm, validateImageFile, validatePhotoForm } from "../../js/validation.js";
import { renderEmptyState } from "../../components/cards.js";
import { val, yearOptions } from "../../components/forms.js";
import { toast } from "../../components/toast.js";

function visionVersions(state = store.getState()) {
  return (state.cache.VisionBoard || [])
    .filter((r) => String(r.Year) === state.visionYear)
    .sort((a, b) => Number(b.Version) - Number(a.Version));
}

export async function loadPhotoData(fileId) {
  const state = store.getState();
  if (!fileId || state.photoDataCache[fileId]) return;
  try {
    const r = await apiPost({ mode: "get_photo_data", fileId }, { openModalOnMissing: false });
    if (r && r.dataUrl) {
      state.photoDataCache[fileId] = r.dataUrl;
      if (state.currentTab === "vision") renderVision();
    }
  } catch {
    // Photo lazy load failure is non-fatal
  }
}

export function renderVision() {
  if (typeof document === "undefined") return;
  const el = document.getElementById("tab-vision");
  if (!el) return;

  const state = store.getState();
  const vers = visionVersions(state);
  const latest = vers.find((r) => String(r.IsLatest) === "TRUE") || vers[0] || {};
  const viewing =
    (state.visionViewVer != null ? vers.find((r) => Number(r.Version) === Number(state.visionViewVer)) : null) ||
    latest;
  const taste = parseJsonArr(viewing.TasteKeywordsJSON);
  const reverse = parseJsonArr(viewing.ReverseRoutinesJSON);
  const habit = parseJsonObj(viewing.NextHabitJSON);
  const photos = (state.cache.VisionPhotos || []).filter(
    (r) => String(r.Year) === state.visionYear && String(r.ItemType) === "PHOTO"
  );
  const logs = (state.cache.VisionPhotos || [])
    .filter((r) => String(r.Year) === state.visionYear && String(r.ItemType) === "DAILY_LOG")
    .sort((a, b) => String(b.SlotOrDate).localeCompare(String(a.SlotOrDate)));

  const photoCards = Array.from({ length: 10 }, (_, i) => i + 1)
    .map((slot) => {
      const ph = photos.find((r) => String(r.SlotOrDate) === String(slot)) || {};
      const fid = String(ph.DriveFileID || "");
      let img;
      if (fid && state.photoDataCache[fid]) {
        img = `<img src="${state.photoDataCache[fid]}" alt="비전 사진 ${slot}">`;
      } else if (fid) {
        img = `<div class="photo-empty">사진 불러오는 중…</div>`;
        loadPhotoData(fid);
      } else if (ph.URLOrHabitDone && /^https?:/.test(String(ph.URLOrHabitDone))) {
        img = `<img src="${esc(ph.URLOrHabitDone)}" alt="비전 사진 ${slot}">`;
      } else {
        img = `<div class="photo-empty">사진 ${slot}</div>`;
      }
      return `<div class="photo-card">${img}
        <div class="f-row" style="margin-top:8px"><input id="ph${slot}-title" placeholder="설명" value="${esc(ph.TitleOrDesc || "")}"></div>
        <div class="f-row"><input id="ph${slot}-reason" placeholder="고른 이유" value="${esc(ph.Reason || "")}"></div>
        <div class="f-row"><input id="ph${slot}-repeat" placeholder="반복 요소" value="${esc(ph.RepeatElement || "")}"></div>
        <div class="f-row"><input id="ph${slot}-url" placeholder="이미지 URL (선택)" value="${fid ? "" : esc(ph.URLOrHabitDone || "")}"></div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <label class="btn btn-sm">📷 사진 선택<input type="file" accept="image/*" style="display:none" onchange="onPhotoFile(${slot},this)"></label>
          <span id="ph${slot}-file" style="font-size:.72rem;color:var(--muted)">${state.pendingPhoto[slot] ? "선택됨 ✓" : ""}</span>
          <button type="button" class="btn btn-pri btn-sm" style="margin-left:auto" onclick="savePhoto(${slot})">저장</button>
        </div></div>`;
    })
    .join("");

  const years = store.dynamicYears([state.visionYear]);

  el.innerHTML = `
    <div style="margin-bottom:10px;display:flex;justify-content:flex-end;">
      <button type="button" class="btn btn-sm vision-fs" onclick="openVisionFullscreen()">풀스크린 갤러리</button>
    </div>
    <div class="card"><div class="card-hd"><span>🌈 비전보드 ${esc(state.visionYear)}</span>
      <span style="display:flex;gap:6px;align-items:center">
        <select onchange="setVisionYear(this.value)">${yearOptions(years, state.visionYear)}</select>
        ${
          vers.length
            ? `<select onchange="setVisionViewVer(Number(this.value))">${vers
                .map(
                  (r) =>
                    `<option value="${r.Version}" ${Number(viewing.Version) === Number(r.Version) ? "selected" : ""}>Ver ${r.Version}${String(r.IsLatest) === "TRUE" ? " (최신)" : ""}</option>`
                )
                .join("")}</select>`
            : '<span class="pill p-gray">아직 버전 없음</span>'
        }
      </span></div>
      ${
        viewing.Version
          ? `<div style="font-size:.82rem;line-height:1.7">
              <div><strong>이어가고 싶은 나</strong> · ${esc(viewing.KeepMe || "-")}</div>
              <div><strong>새로 되고 싶은 나</strong> · ${esc(viewing.NewMe || "-")}</div>
              <div><strong>취향 키워드</strong> · ${taste.map((t) => `<span class="pill p-pri">${esc(t)}</span>`).join(" ") || "-"}</div>
              <div><strong>반전 루틴</strong> · ${reverse.map(esc).join(" / ") || "-"}</div>
              <div><strong>다음 달 습관</strong> · ${esc(habit.title || habit.habit || "-")}</div>
              ${viewing.ChangeSummary ? `<div style="color:var(--muted)">바꾼 것: ${esc(viewing.ChangeSummary)}${viewing.ChangeReason ? " · 이유: " + esc(viewing.ChangeReason) : ""}</div>` : ""}
            </div>`
          : '<div style="font-size:.82rem;color:var(--muted)">아래에서 첫 버전을 저장해 보세요.</div>'
      }
    </div>
    <div class="card"><div class="card-hd"><span>✏️ 새 버전 저장 ${latest.Version ? `(Ver ${Number(latest.Version) + 1}로 누적)` : ""}</span></div>
      <div class="f-row"><label>이어가고 싶은 나</label><textarea id="vis-keep" rows="2" style="width:100%">${esc(latest.KeepMe || "")}</textarea></div>
      <div class="f-row"><label>새로 되고 싶은 나</label><textarea id="vis-new" rows="2" style="width:100%">${esc(latest.NewMe || "")}</textarea></div>
      <div class="f-row"><label>취향 키워드 3</label><div class="kw-row">
        <input id="vis-kw1" value="${esc(taste[0] || "")}"><input id="vis-kw2" value="${esc(taste[1] || "")}"><input id="vis-kw3" value="${esc(taste[2] || "")}"></div></div>
      <div class="f-row"><label>반전 루틴 (줄마다 하나)</label><textarea id="vis-reverse" rows="3" style="width:100%">${esc(reverse.join("\n"))}</textarea></div>
      <div class="f-row"><label>다음 달 습관</label><input id="vis-habit" value="${esc(habit.title || habit.habit || "")}"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div class="f-row"><label>바꾼 것</label><input id="vis-change" placeholder="이번에 바꾼 내용"></div>
        <div class="f-row"><label>이유</label><input id="vis-reason" placeholder="바꾼 이유"></div>
      </div>
      <div class="f-row"><label>다음 집중</label><input id="vis-focus" value="${esc(latest.NextFocus || "")}"></div>
      <div style="text-align:right"><button type="button" class="btn btn-pri" onclick="saveVision()">새 버전으로 저장</button></div></div>
    <div class="card"><div class="card-hd"><span>🖼️ 사진 10장</span><span style="font-size:.75rem;color:var(--muted)">폰 사진은 비공개 Drive에 저장돼요</span></div>
      <div class="photo-grid">${photoCards}</div></div>
    <div class="card"><div class="card-hd"><span>✍️ 매일 한 줄</span></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <input type="date" id="daily-date" value="${localDateStr()}">
        <input id="daily-line" style="flex:1;min-width:180px" placeholder="오늘의 한 줄">
        <input id="daily-habit" style="width:140px" placeholder="습관" value="${esc(habit.title || habit.habit || "")}">
        <label style="font-size:.8rem"><input type="checkbox" id="daily-done"> 실행</label>
        <button type="button" class="btn btn-pri btn-sm" onclick="saveDailyLog()">저장</button>
      </div>
      <div style="margin-top:10px">${
        logs
          .slice(0, 31)
          .map(
            (r) => `<div class="tl-row">
              <span style="min-width:92px;color:var(--muted);font-weight:700">${esc(formatDate(String(r.SlotOrDate).slice(0, 10)))}</span>
              <span class="pill ${String(r.URLOrHabitDone) === "TRUE" ? "p-ok" : "p-gray"}">${String(r.URLOrHabitDone) === "TRUE" ? "습관 ✓" : "습관 -"}</span>
              <div style="flex:1;white-space:pre-line">${esc(r.TitleOrDesc || "")}</div></div>`
          )
          .join("") || renderEmptyState({ title: "아직 기록이 없어요." })
      }</div></div>`;
}

export async function saveVision() {
  const state = store.getState();
  const r = await postAndRefresh(
    {
      mode: "save_vision",
      year: state.visionYear,
      keepMe: val("vis-keep"),
      newMe: val("vis-new"),
      tasteKeywords: [val("vis-kw1"), val("vis-kw2"), val("vis-kw3")].filter(Boolean),
      reverseRoutines: val("vis-reverse")
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean),
      nextHabit: { title: val("vis-habit") },
      changeSummary: val("vis-change"),
      changeReason: val("vis-reason"),
      nextFocus: val("vis-focus"),
    },
    "VisionBoard",
    "🌈 비전보드 새 버전 저장"
  );
  if (r && r.version) state.visionViewVer = Number(r.version);
}

export function onPhotoFile(slot, input) {
  const state = store.getState();
  const file = input.files && input.files[0];
  if (!file) return;
  const err = validateImageFile(file);
  if (err) {
    toast(`❌ ${err.message}`, "warn");
    return;
  }
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    state.pendingPhoto[slot] = { base64: c.toDataURL("image/jpeg", 0.85), mimeType: "image/jpeg" };
    URL.revokeObjectURL(url);
    const tag = document.getElementById(`ph${slot}-file`);
    if (tag) tag.textContent = "선택됨 ✓";
    toast(`📷 사진 ${slot} 준비 완료. 저장을 누르세요.`, "ok");
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    toast("❌ 사진을 읽지 못했어요.", "error");
  };
  img.src = url;
}

export async function savePhoto(slot) {
  const state = store.getState();
  const urlVal = val(`ph${slot}-url`);
  const validation = validatePhotoForm({ url: urlVal });
  if (!validation.valid) {
    toast(validation.firstMessage, "warn");
    return;
  }
  const body = {
    mode: "save_photo",
    year: state.visionYear,
    slot: String(slot),
    title: val(`ph${slot}-title`),
    reason: val(`ph${slot}-reason`),
    repeatElement: val(`ph${slot}-repeat`),
  };
  if (state.pendingPhoto[slot]) {
    body.imageBase64 = state.pendingPhoto[slot].base64;
    body.mimeType = state.pendingPhoto[slot].mimeType;
  } else if (urlVal) {
    body.url = urlVal;
  }
  const r = await postAndRefresh(body, "VisionPhotos", `🖼️ 사진 ${slot} 저장`);
  if (r) {
    delete state.pendingPhoto[slot];
    if (r.driveFileId) loadPhotoData(r.driveFileId);
  }
}

export function saveDailyLog() {
  const state = store.getState();
  const date = val("daily-date") || localDateStr();
  const oneLine = val("daily-line");
  const validation = validateDailyLogForm({ date, oneLine });
  if (!validation.valid) {
    toast(validation.firstMessage, "warn");
    return null;
  }
  return postAndRefresh(
    {
      mode: "save_daily_log",
      year: state.visionYear,
      date,
      oneLine,
      habitDone: Boolean(document.getElementById("daily-done") && document.getElementById("daily-done").checked),
      habitTitle: val("daily-habit"),
    },
    "VisionPhotos",
    "✍️ 오늘 한 줄 저장"
  );
}

export function bindVisionGlobals(target = globalThis) {
  target.setVisionYear = (y) => {
    const state = store.getState();
    state.visionYear = y;
    state.visionViewVer = null;
    renderVision();
  };
  target.setVisionViewVer = (ver) => {
    store.getState().visionViewVer = ver;
    renderVision();
  };
  target.openVisionFullscreen = () => {
    const g = document.querySelector("#tab-vision .photo-grid");
    if (g && g.requestFullscreen) g.requestFullscreen().catch(() => {});
  };
  target.saveVision = saveVision;
  target.onPhotoFile = onPhotoFile;
  target.savePhoto = savePhoto;
  target.saveDailyLog = saveDailyLog;
}
