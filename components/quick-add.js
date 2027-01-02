/**
 * Life Board OS — Universal Quick Add Sheet (21 Categories, STEP 05)
 *
 * Accessible from the central mobile `＋` dock button, PC sidebar `＋ Quick Add`,
 * Today cards, and `Alt+N`.
 * - 17 implemented categories save directly to their real Data Source Registry source.
 * - 4 unimplemented categories (`식사`, `이체`, `논문`, `책`) display honest `준비 중` status
 *   with saving disabled (zero fake local saves).
 * - Duplicate-save prevention via in-flight lock + stable per-form `operationId`.
 * - Immediate Undo Banner rollback (`unifiedArchiveRecord`) on creation.
 */

import { MOODS } from "../js/config.js";
import {
  QUICK_ADD_CATEGORIES,
  executeQuickAdd,
  getQuickAddCategory,
} from "../js/quick-add-catalog.js";
import { store } from "../js/state.js";
import { esc, genUUID, localDateStr, nowTimeStr } from "../js/utils.js";
import { closeBottomSheet, openBottomSheet, showUndoBanner } from "./overlay.js";
import { toast } from "./toast.js";

let qaState = {
  category: "activity",
  theme: "",
  mood: "😌 잔잔·평온",
  sat: 4,
  durationMin: 0,
  date: "",
  time: "",
  prefill: {},
  operationId: "",
  submitting: false,
};

let onQuickAddSaved = () => {};

export function configureQuickAddHooks(hooks = {}) {
  if (typeof hooks.onSaved === "function") onQuickAddSaved = hooks.onSaved;
}

function renderCategoryFields(cat, state) {
  if (cat.status !== "ready") {
    return `
      <div class="state-box" style="text-align:left;margin-bottom:12px;" data-qa-planned="true">
        <div class="state-box-title">🚧 ${esc(cat.icon)} ${esc(cat.label)} · 기능 준비 중</div>
        <div style="margin-top:4px;line-height:1.55;">${esc(cat.plannedReason)}</div>
        <div style="margin-top:6px;font-size:.73rem;color:var(--muted);">대상 원본: ${esc(cat.sourceLabel)}</div>
      </div>`;
  }

  const themes = store.getThemeNames();
  const goals = state.cache.Goals || [];
  const projects = state.cache.Projects || [];
  const activeHabits = (state.habitState.habits || []).filter((h) => !h.status || h.status === "진행 중");
  const budgetCats = [
    ...new Set([
      ...((state.unifiedCache["finance.budgets"] || []).map((r) => r.data && r.data.budgetCategory).filter(Boolean)),
      "식비",
      "생활비",
      "교통",
      "카페·간식",
      "쇼핑",
      "건강·운동",
      "자기계발",
      "기타",
    ]),
  ];
  const p = qaState.prefill || {};

  const themeChipsHtml = `
    <div class="f-row">
      <label>테마</label>
      <div class="filter-chips" id="qa-theme-chips" role="group" aria-label="테마 선택">
        <button type="button" class="filter-chip ${qaState.theme === "" ? "active" : ""}" onclick="setQuickAddTheme('')">🤖 자동</button>
        ${themes
          .map(
            (t) =>
              `<button type="button" class="filter-chip ${qaState.theme === t ? "active" : ""}" onclick="setQuickAddTheme('${esc(t)}')">${esc(t)}</button>`
          )
          .join("")}
      </div>
    </div>`;

  const recent = state.recentInputs || [];
  const recentHtml =
    cat.id === "activity" && recent.length
      ? `<div class="f-row">
          <label>🕒 최근 입력값 (눌러서 채우기)</label>
          <div class="filter-chips" style="margin-bottom:0;">
            ${recent
              .slice(0, 5)
              .map(
                (r, idx) =>
                  `<button type="button" class="filter-chip" onclick="applyQuickAddRecent(${idx})"><span class="recent-chip-text">${esc(r.text.slice(0, 26))}</span></button>`
              )
              .join("")}
          </div>
        </div>`
      : "";

  switch (cat.id) {
    case "activity":
      return `
        ${recentHtml}
        <div class="f-row">
          <label for="qa-text">무엇을 했거나 어떤 생각이 들었나요?</label>
          <textarea id="qa-text" rows="2" placeholder="예: 논문 30분 정리 완료 / 저녁 산책 후 개운함">${esc(p.text || "")}</textarea>
        </div>
        ${themeChipsHtml}
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;">
            <label for="qa-mood">기분</label>
            <select id="qa-mood">${MOODS.map((m) => `<option value="${esc(m)}" ${qaState.mood === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>
          </div>
          <div class="f-row" style="margin-bottom:0;">
            <label for="qa-sat">만족도</label>
            <select id="qa-sat">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${qaState.sat === n ? "selected" : ""}>★${n}</option>`).join("")}</select>
          </div>
        </div>
        <div class="form-grid" style="margin-bottom:12px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-time">시각</label><input id="qa-time" type="time" value="${esc(qaState.time)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-dur">소요시간 (분)</label><input id="qa-dur" type="number" min="0" max="1440" inputmode="numeric" placeholder="선택" value="${qaState.durationMin || ""}" /></div>
        </div>`;

    case "task":
      return `
        <div class="f-row">
          <label for="qa-task-title">할 일 제목</label>
          <input id="qa-task-title" type="text" placeholder="예: STEP 05 보고서 정리" value="${esc(p.title || p.text || "")}" />
        </div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">기한 날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-time">예정 시각</label><input id="qa-time" type="time" value="${esc(qaState.time)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-dur">예상 시간 (분)</label><input id="qa-dur" type="number" min="0" max="1440" inputmode="numeric" placeholder="30" value="${esc(p.durationMin || 30)}" /></div>
        </div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;">
            <label for="qa-task-role">역할</label>
            <input id="qa-task-role" type="text" placeholder="예: 개인, 직장, 연구" value="${esc(p.role || qaState.theme || "개인")}" />
          </div>
          <div class="f-row" style="margin-bottom:0;">
            <label for="qa-task-project">프로젝트</label>
            <input id="qa-task-project" type="text" list="qa-project-list" placeholder="선택 입력" value="${esc(p.project || "")}" />
            <datalist id="qa-project-list">${projects.map((pr) => `<option value="${esc(pr.Title || pr.Name || "")}"></option>`).join("")}</datalist>
          </div>
          <div class="f-row" style="margin-bottom:0;">
            <label for="qa-task-priority">우선순위</label>
            <select id="qa-task-priority">
              <option value="높음" ${p.priority === "높음" ? "selected" : ""}>높음</option>
              <option value="보통" ${!p.priority || p.priority === "보통" ? "selected" : ""}>보통</option>
              <option value="낮음" ${p.priority === "낮음" ? "selected" : ""}>낮음</option>
            </select>
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:.82rem;font-weight:700;margin-bottom:12px;cursor:pointer;">
          <input id="qa-task-pin" type="checkbox" ${p.pinToTop3 ? "checked" : ""} style="width:18px;height:18px;" />
          <span>📌 오늘의 핵심 업무 TOP 3에 바로 고정</span>
        </label>`;

    case "project":
      return `
        <div class="f-row"><label for="qa-prj-title">프로젝트 이름</label><input id="qa-prj-title" type="text" placeholder="예: 논문 초안 완성" value="${esc(p.title || "")}" /></div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-prj-area">영역</label><input id="qa-prj-area" type="text" placeholder="예: 직업, 연구, OS" value="${esc(p.area || "개인")}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-prj-status">상태</label>
            <select id="qa-prj-status"><option value="Active">진행 중 (Active)</option><option value="Planning">계획</option><option value="On Hold">보류</option></select>
          </div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-prj-due">마감일</label><input id="qa-prj-due" type="date" value="${esc(p.dueDate || qaState.date)}" /></div>
        </div>
        <div class="f-row"><label for="qa-prj-goal">연결 목표 (선택)</label>
          <select id="qa-prj-goal"><option value="">없음</option>${goals.map((g) => `<option value="${esc(g.GoalID)}">[${esc(g.Theme)}] ${esc(g.InitialGoal_2027)}</option>`).join("")}</select>
        </div>`;

    case "schedule":
      return `
        <div class="f-row"><label for="qa-sch-title">일정 제목</label><input id="qa-sch-title" type="text" placeholder="예: 연구 미팅 / 치과 예약" value="${esc(p.title || "")}" /></div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-time">시작 시각</label><input id="qa-time" type="time" value="${esc(qaState.time)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-dur">소요 (분)</label><input id="qa-dur" type="number" min="5" max="1440" value="${esc(p.durationMin || 60)}" /></div>
        </div>
        <div class="f-row"><label for="qa-sch-loc">장소 / 메모</label><input id="qa-sch-loc" type="text" placeholder="예: 회의실 B / 온라인" value="${esc(p.location || "")}" /></div>`;

    case "habit":
      return `
        <div class="f-row">
          <label for="qa-habit-name">습관 선택 (또는 직접 입력)</label>
          ${
            activeHabits.length
              ? `<select id="qa-habit-name">${activeHabits.map((h) => `<option value="${esc(h.name)}">${esc(h.name)} (${esc(h.cycle || "매일")})</option>`).join("")}</select>`
              : `<input id="qa-habit-name" type="text" placeholder="예: 물 마시기" value="${esc(p.habitName || "")}" />`
          }
        </div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-habit-status">상태</label>
            <select id="qa-habit-status"><option value="달성">✅ 달성</option><option value="건너뜀">⏭️ 건너뜀</option></select>
          </div>
        </div>
        <div class="f-row"><label for="qa-habit-memo">메모</label><input id="qa-habit-memo" type="text" placeholder="선택 입력" /></div>`;

    case "workout":
      return `
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-wo-type">운동 구분</label>
            <select id="qa-wo-type"><option value="무산소">무산소</option><option value="유산소">유산소</option><option value="재활/스트레칭">재활/스트레칭</option></select>
          </div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-wo-name">종목명</label><input id="qa-wo-name" type="text" placeholder="예: 레그 프레스" value="${esc(p.exerciseName || "")}" /></div>
        </div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-wo-set">세트 번호</label><input id="qa-wo-set" type="number" min="1" value="1" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-wo-kg">중량 (kg)</label><input id="qa-wo-kg" type="number" step="0.5" min="0" placeholder="60" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-wo-reps">횟수</label><input id="qa-wo-reps" type="number" min="0" placeholder="12" /></div>
        </div>
        <div class="form-grid" style="margin-bottom:12px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-wo-dur">시간 (분)</label><input id="qa-wo-dur" type="number" min="0" placeholder="선택" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-wo-dist">거리 (km)</label><input id="qa-wo-dist" type="number" step="0.1" min="0" placeholder="선택" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-wo-rpe">RPE (1~10)</label><input id="qa-wo-rpe" type="number" min="1" max="10" value="7" /></div>
        </div>`;

    case "weight":
    case "condition":
      return `
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-body-kg">체중 (kg)${cat.id === "weight" ? " *" : " (선택)"}</label><input id="qa-body-kg" type="number" step="0.1" min="20" max="250" placeholder="60.5" value="${esc(p.weightKg || "")}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-body-knee">무릎 · 신체 컨디션</label>
            <select id="qa-body-knee">
              <option value="양호">양호</option>
              <option value="보통">보통</option>
              <option value="피로/뻐근">피로/뻐근</option>
              <option value="주의/통증">주의/통증</option>
            </select>
          </div>
        </div>
        <div class="f-row"><label for="qa-body-memo">컨디션 메모</label><input id="qa-body-memo" type="text" placeholder="예: 수면 7시간, 통증 없음" value="${esc(p.memo || "")}" /></div>`;

    case "expense":
      return `
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-exp-merchant">지출처 (사용처)</label><input id="qa-exp-merchant" type="text" placeholder="예: 카페 / 마트" value="${esc(p.merchant || "")}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-exp-amount">금액 (원)</label><input id="qa-exp-amount" type="number" min="1" inputmode="numeric" placeholder="12000" value="${esc(p.amount || "")}" /></div>
        </div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-exp-cat">예산 항목</label>
            <select id="qa-exp-cat">${budgetCats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>
          </div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-exp-pay">결제 수단</label>
            <select id="qa-exp-pay"><option value="체크카드">체크카드</option><option value="신용카드">신용카드</option><option value="계좌이체">계좌이체</option><option value="현금">현금</option></select>
          </div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-exp-memo">메모</label><input id="qa-exp-memo" type="text" placeholder="선택 입력" /></div>
        </div>`;

    case "income":
      return `
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-inc-month">급여월 (YYYY-MM)</label><input id="qa-inc-month" type="text" value="${esc(qaState.date.slice(0, 7))}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-inc-amount">실수령액 / 수입액</label><input id="qa-inc-amount" type="number" min="1" inputmode="numeric" placeholder="3000000" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-inc-payday">급여일</label><input id="qa-inc-payday" type="text" value="25일" /></div>
        </div>
        <div class="f-row"><label for="qa-inc-rule">배정 규칙 / 메모</label><input id="qa-inc-rule" type="text" placeholder="예: 선저축 후지출" /></div>`;

    case "savings":
      return `
        <div class="f-row"><label for="qa-sav-name">저축 목표명</label><input id="qa-sav-name" type="text" placeholder="예: 비상금 / 여행 자금" /></div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-sav-target">목표 금액</label><input id="qa-sav-target" type="number" min="1" inputmode="numeric" placeholder="5000000" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-sav-current">현재 적립액</label><input id="qa-sav-current" type="number" min="0" inputmode="numeric" placeholder="500000" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-sav-due">목표일</label><input id="qa-sav-due" type="date" value="${esc(`${qaState.date.slice(0, 4)}-12-31`)}" /></div>
        </div>`;

    case "outfit":
      return `
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-out-occ">자리 구분</label>
            <select id="qa-out-occ"><option value="출근">출근</option><option value="데이트">데이트</option><option value="일상">일상</option><option value="운동">운동</option></select>
          </div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-out-temp">날씨 · 기온</label><input id="qa-out-temp" type="text" placeholder="예: 맑음 3°C" /></div>
        </div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-out-outer">아우터</label><input id="qa-out-outer" type="text" placeholder="예: 울 코트" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-out-top">상의</label><input id="qa-out-top" type="text" placeholder="예: 아이보리 니트" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-out-bottom">하의</label><input id="qa-out-bottom" type="text" placeholder="예: 슬랙스" /></div>
        </div>
        <div class="form-grid" style="margin-bottom:12px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-out-shoes">신발</label><input id="qa-out-shoes" type="text" placeholder="로퍼" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-out-bag">가방 · 액세서리</label><input id="qa-out-bag" type="text" placeholder="토트백" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-out-point">코디 포인트</label><input id="qa-out-point" type="text" placeholder="보온 레이어드" /></div>
        </div>`;

    case "memo":
      return `
        <div class="f-row">
          <label for="qa-memo-text">빠른 메모 (#태그 포함 가능)</label>
          <textarea id="qa-memo-text" rows="3" placeholder="예: #아이디어 다음 주 수업 자료 초안 정리하기">${esc(p.rawText || p.text || "")}</textarea>
        </div>`;

    case "emotion":
      return `
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-time">시각</label><input id="qa-time" type="time" value="${esc(qaState.time)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-emo-mood">감정</label>
            <select id="qa-emo-mood">${MOODS.map((m) => `<option value="${esc(m)}" ${qaState.mood === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>
          </div>
        </div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-emo-sat">만족도</label><select id="qa-emo-sat">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${n === 4 ? "selected" : ""}>★${n}</option>`).join("")}</select></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-emo-fat">피로도 (1~5)</label><select id="qa-emo-fat">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${n === 2 ? "selected" : ""}>${n}</option>`).join("")}</select></div>
        </div>
        <div class="f-row"><label for="qa-emo-thought">생각 기록</label><textarea id="qa-emo-thought" rows="2" placeholder="지금 드는 생각을 짧게 남겨보세요"></textarea></div>`;

    case "photo":
      return `
        <div style="font-size:.75rem;color:var(--muted);margin-bottom:8px;">
          URL·메모 사진 항목은 <strong>VisionPhotos</strong> 원본에 저장됩니다. 기기 사진 파일(Drive 바이너리 업로드)은 <button type="button" class="btn btn-sm" style="min-height:26px;padding:2px 8px;" onclick="closeBottomSheet();switchTab('vision')">비전보드 탭 →</button>에서 이용하세요.
        </div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-photo-title">사진 제목 / 설명</label><input id="qa-photo-title" type="text" placeholder="예: 아침 산책 하늘" /></div>
        </div>
        <div class="f-row"><label for="qa-photo-url">이미지 URL (선택, https://)</label><input id="qa-photo-url" type="url" placeholder="https://..." /></div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-photo-tag">태그 / 기분</label><input id="qa-photo-tag" type="text" placeholder="#산책" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-photo-reason">남긴 이유</label><input id="qa-photo-reason" type="text" placeholder="선택 입력" /></div>
        </div>`;

    case "reflection":
      return `
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-date">회고 날짜</label><input id="qa-date" type="date" value="${esc(qaState.date)}" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-ref-emotion">오늘 감정</label><input id="qa-ref-emotion" type="text" placeholder="예: 뿌듯함, 평온" /></div>
        </div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-ref-kw1">키워드 1</label><input id="qa-ref-kw1" type="text" placeholder="집중" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-ref-kw2">키워드 2</label><input id="qa-ref-kw2" type="text" placeholder="운동" /></div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-ref-kw3">키워드 3</label><input id="qa-ref-kw3" type="text" placeholder="감사" /></div>
        </div>
        <div class="f-row"><label for="qa-ref-note">하루 회고 메모</label><textarea id="qa-ref-note" rows="2" placeholder="오늘 잘한 점과 내일 바꿀 점 1가지"></textarea></div>
        <div class="f-row"><label for="qa-ref-sentence">오늘의 한 문장</label><input id="qa-ref-sentence" type="text" placeholder="오늘을 한 문장으로 요약해보세요" /></div>`;

    case "goal":
      return `
        <div class="f-row"><label for="qa-goal-title">목표 이름</label><input id="qa-goal-title" type="text" placeholder="예: 주 3회 근력 운동 10회 달성" /></div>
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="f-row" style="margin-bottom:0;"><label for="qa-goal-theme">테마</label>
            <select id="qa-goal-theme">${themes.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("")}</select>
          </div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-goal-quarter">분기</label>
            <select id="qa-goal-quarter"><option value="Q1">Q1</option><option value="Q2">Q2</option><option value="Q3">Q3</option><option value="Q4">Q4</option></select>
          </div>
          <div class="f-row" style="margin-bottom:0;"><label for="qa-goal-target">목표 횟수</label><input id="qa-goal-target" type="number" min="1" value="10" /></div>
        </div>
        <div class="f-row"><label for="qa-goal-action">25% 실행 행동 (선택)</label><input id="qa-goal-action" type="text" placeholder="예: 헬스장 가방 전날 챙기기" /></div>`;

    default:
      return "";
  }
}

function readFormInput(catId) {
  const val = (id) => (document.getElementById(id)?.value ?? "").trim();
  const baseDate = val("qa-date") || qaState.date || localDateStr();
  const baseTime = val("qa-time") || qaState.time || nowTimeStr();

  switch (catId) {
    case "activity":
      return {
        text: val("qa-text"),
        theme: qaState.theme,
        mood: val("qa-mood") || qaState.mood,
        sat: Number(val("qa-sat") || 4),
        date: baseDate,
        time: baseTime,
        durationMin: Number(val("qa-dur") || 0),
      };
    case "task":
      return {
        title: val("qa-task-title"),
        date: baseDate,
        time: baseTime,
        durationMin: Number(val("qa-dur") || 0),
        role: val("qa-task-role"),
        project: val("qa-task-project"),
        priority: val("qa-task-priority") || "보통",
        pinToTop3: Boolean(document.getElementById("qa-task-pin")?.checked),
      };
    case "project":
      return {
        title: val("qa-prj-title"),
        area: val("qa-prj-area"),
        status: val("qa-prj-status"),
        dueDate: val("qa-prj-due") || baseDate,
        goalId: val("qa-prj-goal"),
      };
    case "schedule":
      return {
        title: val("qa-sch-title"),
        date: baseDate,
        time: baseTime,
        durationMin: Number(val("qa-dur") || 60),
        location: val("qa-sch-loc"),
      };
    case "habit":
      return {
        habitName: val("qa-habit-name"),
        date: baseDate,
        status: val("qa-habit-status") || "달성",
        memo: val("qa-habit-memo"),
      };
    case "workout":
      return {
        date: baseDate,
        workoutType: val("qa-wo-type"),
        exerciseName: val("qa-wo-name"),
        setNumber: val("qa-wo-set"),
        weightKg: val("qa-wo-kg"),
        reps: val("qa-wo-reps"),
        durationMin: val("qa-wo-dur"),
        distanceKm: val("qa-wo-dist"),
        rpe: val("qa-wo-rpe"),
      };
    case "weight":
    case "condition":
      return {
        date: baseDate,
        weightKg: val("qa-body-kg"),
        kneeCondition: val("qa-body-knee"),
        memo: val("qa-body-memo"),
      };
    case "expense":
      return {
        date: baseDate,
        merchant: val("qa-exp-merchant"),
        amount: val("qa-exp-amount"),
        budgetCategory: val("qa-exp-cat"),
        paymentMethod: val("qa-exp-pay"),
        memo: val("qa-exp-memo"),
      };
    case "income":
      return {
        salaryMonth: val("qa-inc-month"),
        netIncome: val("qa-inc-amount"),
        payDay: val("qa-inc-payday"),
        allocationRule: val("qa-inc-rule"),
      };
    case "savings":
      return {
        goalName: val("qa-sav-name"),
        targetAmount: val("qa-sav-target"),
        currentSaved: val("qa-sav-current"),
        targetDate: val("qa-sav-due"),
        date: baseDate,
      };
    case "outfit":
      return {
        date: baseDate,
        occasion: val("qa-out-occ"),
        weatherForecast: val("qa-out-temp"),
        temperature: val("qa-out-temp"),
        outer: val("qa-out-outer"),
        top: val("qa-out-top"),
        bottom: val("qa-out-bottom"),
        shoes: val("qa-out-shoes"),
        bagAccessories: val("qa-out-bag"),
        stylingPoint: val("qa-out-point"),
      };
    case "memo":
      return { rawText: val("qa-memo-text") };
    case "emotion":
      return {
        date: baseDate,
        time: baseTime,
        mood: val("qa-emo-mood"),
        sat: Number(val("qa-emo-sat") || 4),
        fatigue: Number(val("qa-emo-fat") || 2),
        thought: val("qa-emo-thought"),
      };
    case "photo":
      return {
        date: baseDate,
        title: val("qa-photo-title"),
        url: val("qa-photo-url"),
        tag: val("qa-photo-tag"),
        reason: val("qa-photo-reason"),
      };
    case "reflection":
      return {
        date: baseDate,
        emotion: val("qa-ref-emotion"),
        kw1: val("qa-ref-kw1"),
        kw2: val("qa-ref-kw2"),
        kw3: val("qa-ref-kw3"),
        note: val("qa-ref-note"),
        storySentence: val("qa-ref-sentence"),
      };
    case "goal":
      return {
        title: val("qa-goal-title"),
        theme: val("qa-goal-theme"),
        quarter: val("qa-goal-quarter"),
        targetCount: val("qa-goal-target"),
        action25: val("qa-goal-action"),
        date: baseDate,
      };
    default:
      return {};
  }
}

function renderQuickAddBody() {
  const state = store.getState();
  const cat = getQuickAddCategory(qaState.category);

  const catChips = QUICK_ADD_CATEGORIES.map((c) => {
    const isAct = c.id === cat.id;
    const isPlanned = c.status !== "ready";
    return `<button type="button" class="filter-chip qa-cat-chip ${isAct ? "active" : ""} ${isPlanned ? "is-planned" : ""}" data-qa-cat="${esc(c.id)}" aria-pressed="${isAct ? "true" : "false"}" onclick="setQuickAddCategory('${esc(c.id)}')">${esc(c.icon)} ${esc(c.label)}${isPlanned ? " · 준비중" : ""}</button>`;
  }).join("");

  return `
    <div class="f-row" style="margin-bottom:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
        <label style="margin:0;">기록 카테고리 (21종)</label>
        <span class="badge" style="font-size:.66rem;">원본: ${esc(cat.sourceLabel)}</span>
      </div>
      <div class="qa-cat-grid" id="qa-cat-chips" role="group" aria-label="기록 카테고리 선택">
        ${catChips}
      </div>
    </div>
    <div id="qa-fields-wrap">
      ${renderCategoryFields(cat, state)}
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:8px;">
      <button type="button" class="btn" onclick="closeBottomSheet()">취소</button>
      <button type="button" class="btn btn-pri" id="qa-submit-btn" ${cat.status !== "ready" || qaState.submitting ? "disabled" : ""} onclick="submitQuickAddSheet()">
        ${cat.status !== "ready" ? "🚧 준비 중 (저장 불가)" : qaState.submitting ? "⏳ 저장 중..." : `✨ ${esc(cat.label)} 저장`}
      </button>
    </div>`;
}

export function openQuickAddSheet(prefill = {}) {
  const state = store.getState();
  const targetDate = typeof store.getTodayDate === "function" ? store.getTodayDate() : localDateStr(new Date(), state.prefs.timezone);
  qaState = {
    category: prefill.category || "activity",
    theme: prefill.theme ?? state.selectedTheme ?? "",
    mood: prefill.mood || state.quickDefault.mood || MOODS[1],
    sat: Number(prefill.sat || state.selectedSat || 4),
    durationMin: Number(prefill.durationMin || 0),
    date: prefill.date || targetDate,
    time: prefill.time || nowTimeStr(new Date(), state.prefs.timezone),
    prefill,
    operationId: genUUID(),
    submitting: false,
  };

  openBottomSheet({
    title: "＋ Universal Quick Add",
    bodyHtml: renderQuickAddBody(),
    onOpen: (bodyEl) => {
      const firstInput = bodyEl.querySelector("#qa-fields-wrap textarea, #qa-fields-wrap input[type='text']");
      if (firstInput) firstInput.focus();
    },
  });
}

export function setQuickAddCategory(categoryId) {
  const cat = getQuickAddCategory(categoryId);
  qaState.category = cat.id;
  qaState.operationId = genUUID();
  qaState.submitting = false;
  if (typeof document === "undefined") return;
  const body = document.getElementById("sheet-body");
  if (!body) return;
  body.innerHTML = renderQuickAddBody();
  const firstInput = body.querySelector("#qa-fields-wrap textarea, #qa-fields-wrap input[type='text']");
  if (firstInput) firstInput.focus();
}

export function setQuickAddTheme(theme) {
  qaState.theme = theme;
  if (typeof document === "undefined") return;
  document.querySelectorAll("#qa-theme-chips .filter-chip").forEach((btn) => {
    const label = btn.textContent.trim();
    const isMatch = (theme === "" && label.includes("자동")) || label === theme;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
  });
}

export function applyQuickAddRecent(index) {
  const rec = (store.getState().recentInputs || [])[index];
  if (!rec || typeof document === "undefined") return;
  const ta = document.getElementById("qa-text");
  if (ta) {
    ta.value = rec.text;
    ta.focus();
  }
  if (rec.theme) setQuickAddTheme(rec.theme);
}

export async function submitQuickAddSheet() {
  if (typeof document === "undefined") return false;
  const cat = getQuickAddCategory(qaState.category);
  if (cat.status !== "ready") {
    toast(`🚧 ${cat.label} 카테고리는 준비 중입니다. 가짜 저장을 하지 않습니다.`, "info");
    return false;
  }
  if (qaState.submitting) {
    toast("⏳ 이미 저장을 처리 중입니다.", "info");
    return false;
  }

  const input = readFormInput(cat.id);
  qaState.submitting = true;
  const submitBtn = document.getElementById("qa-submit-btn");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "⏳ 저장 중...";
  }

  try {
    const res = await executeQuickAdd(cat.id, input, {
      operationId: qaState.operationId,
    });
    if (!res.ok) {
      toast(res.error || "입력을 확인해주세요.", res.planned ? "info" : "warn");
      return false;
    }

    closeBottomSheet();
    onQuickAddSaved(res);

    if (res.duplicated) {
      toast(`ℹ️ 이미 저장된 ${cat.label} 기록입니다 (중복 방지).`, "info");
    } else if (res.queued) {
      toast(`⏳ 오프라인 대기열에 보관했습니다 (${cat.label}).`, "warn");
    } else {
      toast(`✅ ${cat.icon} ${cat.label} 저장 완료 (${cat.sourceLabel})`, "ok");
    }

    if (res.canUndo && typeof res.undo === "function" && !res.duplicated) {
      showUndoBanner({
        message: `${cat.icon} ${cat.label} 기록이 저장되었습니다.`,
        actionLabel: "실행 취소",
        onUndo: async () => {
          try {
            await res.undo();
            onQuickAddSaved({ undone: true, sourceKey: res.sourceKey });
            toast(`↩️ ${cat.label} 기록 저장을 취소(보관)했습니다.`, "ok");
          } catch (e) {
            toast(`❌ 실행 취소 실패: ${e.message || e}`, "error");
          }
        },
      });
    }
    return true;
  } catch (err) {
    toast(`❌ ${cat.label} 저장 실패: ${err.message || err}`, "error");
    return false;
  } finally {
    qaState.submitting = false;
    const btn = document.getElementById("qa-submit-btn");
    if (btn && cat.status === "ready") {
      btn.disabled = false;
      btn.textContent = `✨ ${cat.label} 저장`;
    }
  }
}
