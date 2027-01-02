import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../../js/state.js";
import { buildHashRoute, createRouter, parseHashRoute } from "../../js/router.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("parseHashRoute & buildHashRoute handle main tabs, subtabs, and invalid hashes", () => {
  assert.deepEqual(parseHashRoute("#vision"), { tab: "vision", sub: "" });
  assert.deepEqual(parseHashRoute("#me/Activities"), { tab: "me", sub: "Activities" });
  assert.deepEqual(parseHashRoute("#unknown-tab"), { tab: "", sub: "" });
  assert.equal(buildHashRoute("vision"), "#vision");
  assert.equal(buildHashRoute("me", "Emotions"), "#me/Emotions");
});

test("store module toggles protect locked tabs and router falls back cleanly", () => {
  const mem = createMemoryStorage();
  const s = createStore(mem);

  // Locked tabs cannot be disabled
  s.setModuleEnabled("today", false);
  s.setModuleEnabled("settings", false);
  assert.equal(s.isModuleEnabled("today"), true);
  assert.equal(s.isModuleEnabled("settings"), true);

  // Optional tab can be disabled and re-enabled
  s.setModuleEnabled("office", false);
  assert.equal(s.isModuleEnabled("office"), false);

  const visited = [];
  const listeners = {};
  const fakeWin = {
    location: { hash: "#office" },
    scrollY: 120,
    scrollTo: () => {},
    history: {
      pushState: (_, __, hash) => { fakeWin.location.hash = hash; },
      replaceState: (_, __, hash) => { fakeWin.location.hash = hash; },
    },
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    removeEventListener: (ev) => { delete listeners[ev]; },
  };

  const router = createRouter({
    storeInstance: s,
    win: fakeWin,
    onRouteChange: (tab) => visited.push(tab),
  });

  // Disabled #office falls back to today
  assert.equal(router.start(), "today");
  assert.equal(fakeWin.location.hash, "#today");

  // Navigate to vision, then simulate browser Back to today
  router.navigate("vision");
  assert.equal(s.getState().currentTab, "vision");
  assert.equal(fakeWin.location.hash, "#vision");

  fakeWin.location.hash = "#today";
  listeners.popstate();
  assert.equal(s.getState().currentTab, "today");
  assert.deepEqual(visited, ["today", "vision", "today"]);

  router.destroy();
});
