const test = require("node:test");
const assert = require("node:assert/strict");
const { migrate, initial, buildItems, estimate, nextSet, key } = require("../fit-model");

test("migração aditiva, idempotente e compatível com o tema e lembretes v2", () => {
  const data = new Map([
    ["hikki_fit_theme", '"light"'], ["hikki_backup_reminder", "1"],
    ["hikki_fit_workouts_v1", '[{"id":"treino-1"}]'], ["hikki_fit_history_v1", '[{"id":"historico-1"}]']
  ]);
  const before = new Map(data);
  const storage = { getItem: id => data.get(id) ?? null, setItem: (id, value) => data.set(id, value) };
  const state = migrate(storage);
  assert.equal(state.settings.theme, "Aurora Light");
  assert.equal(state.settings.backupReminder, true);
  assert.equal(state.activeRoutine, "legacy");
  assert.deepEqual(migrate(storage), state);
  data.delete(key);
  assert.deepEqual(data, before);
  assert.throws(() => migrate({ ...storage, setItem() { throw Error("quota"); } }), /quota/);
  assert.deepEqual(data, before);
});

test("workout usa ordem legada, override por posição e descanso zero explícito", () => {
  const workout = { id: "w", exerciseIds: ["b", "a"] };
  const library = [
    { id: "a", sets: 1, type: "reps", reps: 10 },
    { id: "b", sets: 2, type: "time", duration: 15 }
  ];
  const state = initial("dark");
  state.workouts.w = { rest: 20, overrides: [{ rest: 0 }] };
  assert.deepEqual(buildItems(workout, library, state).map(item => [item.id, item.rest]), [["b", 0], ["a", 30]]);
  assert.equal(estimate(workout, library, state), 80);
});

test("não acumula descanso duplo nem descansa após última série", () => {
  const state = initial("dark");
  const original = { items: [{ sets: 2, rest: 5 }, { sets: 1, rest: 30 }], restBetween: 12, index: 0, series: 1, progress: {} };
  const series = nextSet(original, 1000, state.settings);
  assert.equal(series.restDeadline, 6000);
  const transition = nextSet(series, 6000, state.settings);
  assert.equal(transition.restDeadline, 18000);
  const finish = nextSet(transition, 18000, state.settings);
  assert.equal(finish.done, true);
  assert.equal(finish.restDeadline, null);
  assert.deepEqual(finish.progress, { 0: 2, 1: 1 });
});
