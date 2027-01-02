/**
 * Life Board OS — Screen Module Registry
 * Maps each screen ID to its render function and global action binder.
 */

import { bindTodayGlobals, renderToday } from "./today/index.js";
import { bindMeGlobals, renderMe } from "./me/index.js";
import { bindMandalartGlobals, renderMandalart } from "./mandalart/index.js";
import { bindInsightsGlobals, renderInsights } from "./insights/index.js";
import { bindYearbookGlobals, renderYearbook } from "./yearbook/index.js";
import { bindReflectionGlobals, renderReflection } from "./reflection/index.js";
import { bindVisionGlobals, renderVision } from "./vision/index.js";
import { bindOfficeGlobals, renderOffice } from "./office/index.js";
import { bindProductivityGlobals, renderProductivity } from "./productivity/index.js";
import { bindPlannerGlobals, renderPlanner } from "./planner/index.js";
import { bindManageGlobals, renderManage } from "./manage/index.js";
import { bindSettingsGlobals, renderSettings } from "./settings/index.js";

export const SCREEN_MODULES = {
  today: { render: renderToday, bindGlobals: bindTodayGlobals },
  me: { render: renderMe, bindGlobals: bindMeGlobals },
  mandalart: { render: renderMandalart, bindGlobals: bindMandalartGlobals },
  insights: { render: renderInsights, bindGlobals: bindInsightsGlobals },
  yearbook: { render: renderYearbook, bindGlobals: bindYearbookGlobals },
  reflection: { render: renderReflection, bindGlobals: bindReflectionGlobals },
  vision: { render: renderVision, bindGlobals: bindVisionGlobals },
  office: { render: renderOffice, bindGlobals: bindOfficeGlobals },
  productivity: { render: renderProductivity, bindGlobals: bindProductivityGlobals },
  planner: { render: renderPlanner, bindGlobals: bindPlannerGlobals },
  manage: { render: renderManage, bindGlobals: bindManageGlobals },
  settings: { render: renderSettings, bindGlobals: bindSettingsGlobals },
};

export function bindAllModuleGlobals(target = globalThis) {
  Object.values(SCREEN_MODULES).forEach((mod) => {
    if (typeof mod.bindGlobals === "function") mod.bindGlobals(target);
  });
}

export function renderScreen(tabId) {
  const mod = SCREEN_MODULES[tabId];
  if (mod && typeof mod.render === "function") {
    mod.render();
    return true;
  }
  return false;
}
