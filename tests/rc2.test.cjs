const test = require("node:test");
const assert = require("node:assert/strict");
const { initial, measurePoints, reminderPlan } = require("../fit-model");
const { suggest, traits } = require("../fit-alternatives");

test("gráfico usa o intervalo real entre datas e aceita uma série de valores iguais", () => {
  const items = [{ date: "2026-01-01", value: 71 }, { date: "2026-01-02", value: 70 }, { date: "2026-01-11", value: 69 }];
  const result = measurePoints(items);
  assert.deepEqual([result.low, result.high], [69, 71]);
  assert.equal(result.coordinates[1][0], 74.6);
  assert.equal(measurePoints(items.map(item => ({ ...item, value: 70 }))).coordinates[1][1], 70);
});

test("mudança de data move o lembrete e respeita rotina ativa e silêncio", () => {
  const state = initial("dark");
  state.routines.push({ id: "other", name: "Outra" });
  state.workouts.hip = { routine: "legacy", moves: { "2026-12-07": false, "2026-12-09": true }, moveSources: { "2026-12-09": "2026-12-07" } };
  state.workouts.optional = { routine: "legacy", optional: true };
  state.workouts.other = { routine: "other" };
  const workouts = [{ id: "hip", days: [1] }, { id: "optional", days: [1] }, { id: "other", days: [3] }];
  const reminders = { enabled: true, days: [1], time: "19:30" };
  const plan = reminderPlan(workouts, state, reminders, "2026-12-06");
  assert.equal(plan.weekly[1], "19:30");
  assert.deepEqual(plan.dates, { "2026-12-07": "", "2026-12-09": "19:30" });
  state.settings.reminderTimes[3] = "23:00";
  state.settings.silentStart = "22:00";
  state.settings.silentEnd = "07:00";
  assert.deepEqual(reminderPlan(workouts, state, reminders, "2026-12-06").dates, { "2026-12-07": "" });
});

test("outro treino no dia de origem mantém o lembrete, mesmo após reagendar um treino", () => {
  const state = initial("dark");
  state.workouts.a = { routine: "legacy", moves: { "2026-12-07": false, "2026-12-09": true } };
  const result = reminderPlan([{ id: "a", days: [1] }, { id: "b", days: [1] }], state,
    { enabled: true, days: [1], time: "19:30" }, "2026-12-06");
  assert.deepEqual(result.dates, { "2026-12-09": "19:30" });
});

test("sugestões de extensão de quadril respeitam posição, carga e equipamento", () => {
  const source = { id: "a", name: "Elevação de Quadril" };
  const standing = { exercise: { id: "b", name: "Extensão de quadril em pé" },
    config: { category: "Força", position: "Em pé", equipment: "Cadeira", difficulty: "Iniciante", impact: "Baixo", jumps: false } };
  const other = { exercise: { id: "c", name: "Flexão na parede" },
    config: { ...standing.config, equipment: "Parede" } };
  const hard = { exercise: { id: "d", name: "Extensão avançada" },
    config: { ...standing.config, motion: "Extensão de quadril", groups: ["Glúteos"], difficulty: "Avançado" } };
  assert.equal(traits(source).position, "Deitado");
  const result = suggest(source, { alternatives: ["c"] }, [other, standing, hard],
    { positions: ["Deitado"], equipment: ["Cadeira"], difficulty: "Iniciante", noJumps: true });
  assert.deepEqual(result.map(item => item.exercise.id), ["b"]);
  assert.equal(result[0].shared, true);
  assert.deepEqual(suggest(source, {}, [standing], { equipment: [] }), []);
});
