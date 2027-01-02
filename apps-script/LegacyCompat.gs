/**
 * Life Board OS — Legacy API v2.1–v3.5 Compatibility Layer (Google Apps Script, V8)
 *
 * Ensures existing Life Board 2027 web app (`index.html`, `widget.html`) keeps working
 * seamlessly alongside the v4.0 Unified API.
 * Security rule: Even legacy `mode: "read"` strictly maps `sheet` through the server-side
 * Data Source Registry allowlist — arbitrary sheet names are rejected with 403.
 */

function lbLegacyHandleMode_(payload) {
  var mode = String(payload.mode || "").trim();

  if (mode === "read") {
    var sheetName = String(payload.sheet || "").trim();
    var sourceKey = lbGetLegacySheetToSourceKey_(sheetName);
    if (!sourceKey) {
      throw lbMakeError_("FORBIDDEN_SOURCE", "허용되지 않은 시트 요청입니다: " + sheetName, 403);
    }
    var src = lbResolveAllowedSource_(sourceKey);
    var res = lbReadAnyAllowedSource_(src, { includeArchived: false });
    var headers = src.readableFields.map(function (f) { return src.columnMapping[f]; });
    var rows = [headers];
    for (var i = 0; i < res.records.length; i++) {
      var recData = res.records[i].data;
      rows.push(src.readableFields.map(function (f) {
        return recData[f] === undefined || recData[f] === null ? "" : recData[f];
      }));
    }
    return { ok: true, sheet: sheetName, sourceKey: sourceKey, rows: rows };
  }

  if (mode === "capture") {
    return lbWithScriptLock_(function () {
      var rawText = String(payload.rawText || "").trim();
      if (!rawText) throw lbMakeError_("INVALID_PAYLOAD", "rawText가 필요합니다.", 400);
      var reqId = String(payload.requestId || payload.operationId || lbGenUuid_()).trim();
      var existing = lbFindOpLog_(reqId);
      if (existing && existing.status === "OK") {
        return { ok: true, duplicated: true, operationId: reqId };
      }

      var meta = payload.meta || {};
      var now = lbNowIso_();
      var dateStr = String(meta.date || Utilities.formatDate(new Date(), LB_CANONICAL_TZ, "yyyy-MM-dd"));
      var timeStr = String(meta.time || Utilities.formatDate(new Date(), LB_CANONICAL_TZ, "HH:mm"));
      var theme = String(meta.theme || "루틴");
      var inboxId = "INB-" + lbGenUuid_().slice(0, 8);
      var actId = "ACT-" + lbGenUuid_().slice(0, 8);
      var emoId = "EMO-" + lbGenUuid_().slice(0, 8);

      lbCreateRecordUnlocked_({
        sourceKey: "inbox",
        operationId: reqId + ":inbox",
        data: {
          InboxID: inboxId,
          CreatedAt: now,
          RawText: rawText,
          Source: String(payload.source || "PWA"),
          Status: "DONE",
          Routes: "Activities,Emotions"
        }
      });

      lbCreateRecordUnlocked_({
        sourceKey: "activities",
        operationId: reqId + ":act",
        data: {
          ActID: actId,
          Date: dateStr,
          Time: timeStr,
          Action: rawText,
          DurationMin: Number(meta.durationMin || 0),
          Status: "completed",
          GoalID: String(meta.goalId || ""),
          Source: String(payload.source || "PWA"),
          InboxID: inboxId,
          Category: theme,
          EmoID: emoId,
          MoodAfter: String(meta.moodAfter || ""),
          Satisfaction: Number(meta.satisfaction || 4),
          Theme: theme
        }
      });

      lbCreateRecordUnlocked_({
        sourceKey: "emotions",
        operationId: reqId + ":emo",
        data: {
          EmoID: emoId,
          Date: dateStr,
          Time: timeStr,
          MoodAfter: String(meta.moodAfter || ""),
          Satisfaction: Number(meta.satisfaction || 4),
          Thought: String(meta.thought || rawText),
          ActID: actId,
          GoalID: String(meta.goalId || ""),
          ActivityAction: rawText,
          Category: theme,
          Theme: theme
        }
      });

      var capRes = { ok: true, inboxId: inboxId, actId: actId, emoId: emoId, routes: ["Activities", "Emotions"] };
      lbAppendOpLog_({
        operationId: reqId,
        timestamp: now,
        action: "legacy_capture",
        sourceKey: "inbox",
        recordId: inboxId,
        status: "OK",
        result: capRes
      });
      return capRes;
    });
  }

  if (mode === "habit_list") {
    var hSrc = lbResolveAllowedSource_("health.habits");
    var hRead = lbReadAnyAllowedSource_(hSrc, { includeArchived: false });
    return {
      ok: true,
      habits: hRead.records.map(function (r) {
        var d = r.data;
        return {
          recordId: r.recordId,
          id: d.habitId || r.recordId,
          name: d.habitName,
          type: d.habitType,
          cycle: d.cycle,
          target: d.targetCount,
          identity: d.identity,
          anchor: d.anchorRoutine,
          status: d.status,
          total: d.cumulativeCount,
          streak: d.streakCount,
          resilience: d.resilienceRate
        };
      })
    };
  }

  if (mode === "habit_history") {
    var cSrc = lbResolveAllowedSource_("health.checkins");
    var cRead = lbReadAnyAllowedSource_(cSrc, { includeArchived: false });
    var limit = Math.max(1, Math.min(500, Number(payload.limit || 200)));
    return {
      ok: true,
      history: cRead.records.slice(-limit).map(function (r) {
        return {
          recordId: r.recordId,
          id: r.data.checkinId,
          date: r.data.date,
          habit: r.data.habitName,
          status: r.data.status,
          memo: r.data.memo
        };
      })
    };
  }

  if (mode === "habit_checkin") {
    return lbWithScriptLock_(function () {
      var hSrc2 = lbResolveAllowedSource_("health.habits");
      var hRecs = lbReadSourceRecords_(hSrc2, { includeArchived: false });
      var habitName = String(payload.habitName || "").trim();
      var habitId = String(payload.habitId || "").trim();
      for (var i = 0; i < hRecs.length; i++) {
        if (String(hRecs[i].data.habitId) === habitId || hRecs[i].recordId === habitId) {
          habitName = String(hRecs[i].data.habitName || habitName);
          break;
        }
      }
      if (!habitName) throw lbMakeError_("NOT_FOUND", "습관을 찾을 수 없습니다: " + habitId, 404);

      var dt = String(payload.date || Utilities.formatDate(new Date(), LB_CANONICAL_TZ, "yyyy-MM-dd"));
      var st = String(payload.status || "달성");
      var created = lbCreateRecordUnlocked_({
        sourceKey: "health.checkins",
        operationId: payload.operationId || ("hc-" + habitId + "-" + dt + "-" + lbGenUuid_().slice(0, 6)),
        data: {
          date: dt,
          habitName: habitName,
          status: st,
          memo: String(payload.memo || "")
        }
      });
      return { ok: true, habit: habitName, status: st, record: created.record };
    });
  }

  if (mode === "planner_read") {
    var pSrc = lbResolveAllowedSource_("style.outfit_7day");
    var pRead = lbReadAnyAllowedSource_(pSrc, { includeArchived: false });
    var hdrs = pSrc.readableFields.map(function (f) { return pSrc.columnMapping[f]; });
    var values = [hdrs].concat(
      pRead.records.map(function (r) {
        return pSrc.readableFields.map(function (f) { return r.data[f] === undefined ? "" : r.data[f]; });
      })
    );
    return {
      ok: true,
      title: "유민의 출근·데이트 의상 플래너",
      tab: pSrc.sheetName,
      values: values,
      merges: [],
      columnWidths: hdrs.map(function () { return 110; }),
      backgrounds: values.map(function (_, idx) { return hdrs.map(function () { return idx === 0 ? "#f3f4f6" : "#ffffff"; }); }),
      fontColors: values.map(function () { return []; }),
      fontWeights: values.map(function (_, idx) { return idx === 0 ? hdrs.map(function () { return "bold"; }) : []; }),
      alignments: values.map(function () { return []; })
    };
  }

  if (mode === "mandalart_years") {
    return { ok: true, currentYear: "2027", years: ["2026", "2027"] };
  }

  if (mode === "save_daily_log") {
    var createdLog = lbActionCreateRecord_({
      sourceKey: "vision_photos",
      operationId: payload.operationId || lbGenUuid_(),
      data: {
        Year: String(payload.year || "2027"),
        ItemType: "DAILY_LOG",
        SlotOrDate: String(payload.date || Utilities.formatDate(new Date(), LB_CANONICAL_TZ, "yyyy-MM-dd")),
        TitleOrDesc: String(payload.oneLine || ""),
        URLOrHabitDone: payload.habitDone ? "TRUE" : "FALSE",
        Reason: String(payload.habitTitle || ""),
        UpdatedAt: lbNowIso_()
      }
    });
    return { ok: true, record: createdLog.record };
  }

  if (mode === "save_me_tracking") {
    var savedMe = lbActionCreateRecord_({
      sourceKey: "me_tracking",
      operationId: payload.operationId || lbGenUuid_(),
      data: {
        Week: Number(payload.week || 1),
        PlanJSON: JSON.stringify(payload.plan || []),
        ChecksJSON: JSON.stringify(payload.checks || {}),
        Reward: String(payload.reward || ""),
        UpdatedAt: lbNowIso_()
      }
    });
    return { ok: true, record: savedMe.record };
  }

  throw lbMakeError_("UNSUPPORTED_MODE", "지원하지 않는 legacy mode입니다: " + mode, 400);
}
