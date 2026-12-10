"use strict";

const FitModel = (() => {
  const key = "hikki_fit_3";
  const themes = {
    Lunar: ["#15111f", "#2b203c", "#a77be2"],
    Midnight: ["#0c0e13", "#1c202b", "#839ac9"],
    Forest: ["#10221d", "#1c372c", "#83c9a0"],
    Ocean: ["#101c30", "#1c304a", "#79b8eb"],
    Sakura: ["#291c29", "#432c40", "#e0a4c5"],
    "Aurora Light": ["#f3f0f8", "#ffffff", "#7954ad"]
  };

  function initial(theme) {
    return {
      version: 3,
      exercise: {},
      workouts: {},
      routines: [{ id: "legacy", name: "Minha rotina", restDays: [] }],
      activeRoutine: "legacy",
      session: null,
      home: ["today", "week", "evolution", "universe", "tips"],
      profile: { mascot: "", preferences: "", favorites: [] },
      settings: {
        theme: theme === "light" ? "Aurora Light" : "Lunar",
        rest: 30, mode: "required", awake: true, sound: true, vibration: true,
        confirmSkip: true, autoTimer: false, reducedMotion: false, tips: true,
        silentStart: "", silentEnd: "", reminderTimes: {}, backupReminder: false
      }
    };
  }

  function migrate(storage) {
    const saved = storage.getItem(key);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (parsed?.version !== 3) throw new Error("Versão de armazenamento incompatível");
      return parsed;
    }
    const state = initial(JSON.parse(storage.getItem("hikki_fit_theme") || '"dark"'));
    state.settings.backupReminder = storage.getItem("hikki_backup_reminder") === "1";
    storage.setItem(key, JSON.stringify(state));
    return state;
  }

  const workoutMeta = (state, workoutId) => Object.hasOwn(state.workouts, workoutId)
    ? state.workouts[workoutId] : { routine: "legacy", overrides: {} };

  function buildItems(workout, library, state) {
    const meta = workoutMeta(state, workout.id);
    const indexed = new Map(library.map(exercise => [exercise.id, exercise]));
    return workout.exerciseIds.flatMap((id, index) => {
      const exercise = indexed.get(id);
      if (!exercise) return [];
      const config = Object.hasOwn(state.exercise, id) ? state.exercise[id] : {};
      const override = meta.overrides?.[index] || {};
      return [{
        ...exercise, ...override, sourceId: id, position: index,
        rest: override.rest ?? config.rest ?? state.settings.rest,
        alternatives: config.alternatives || []
      }];
    });
  }

  function estimate(workout, library, state) {
    const items = buildItems(workout, library, state);
    const between = workoutMeta(state, workout.id).rest ?? state.settings.rest;
    return items.reduce((seconds, item, index) =>
      seconds + item.sets * (item.type === "time" ? item.duration : item.reps * 3)
      + (item.sets - 1) * item.rest + (index ? between : 0), 0);
  }

  function nextSet(session, now, settings) {
    const item = session.items[session.index];
    const completed = { ...session.progress, [session.index]: session.series };
    const lastSet = session.series >= item.sets;
    const lastExercise = session.index === session.items.length - 1;
    const duration = lastSet ? session.restBetween : item.rest;
    const hasRest = !(lastSet && lastExercise) && settings.mode !== "manual" && duration > 0;
    return {
      ...session, progress: completed, remaining: null,
      timerDeadline: null, done: lastSet && lastExercise,
      index: lastSet && !lastExercise ? session.index + 1 : session.index,
      series: lastSet ? 1 : session.series + 1,
      restStarted: hasRest ? now : null,
      restDeadline: hasRest ? now + duration * 1000 : null
    };
  }

  function reminderPlan(workouts, state, reminders, today) {
    const { silentStart, silentEnd, reminderTimes } = state.settings;
    function timeFor(day) {
      const time = reminderTimes[day] || reminders.time;
      if (!silentStart || !silentEnd || silentStart === silentEnd) return time;
      const silent = silentStart < silentEnd
        ? time >= silentStart && time < silentEnd : time >= silentStart || time < silentEnd;
      return silent ? "" : time;
    }
    const active = workouts.map(workout => ({ workout, meta: workoutMeta(state, workout.id) }))
      .filter(item => item.meta.routine === state.activeRoutine && !item.meta.archived && !item.meta.optional);
    const enabledDays = reminders.enabled ? reminders.days : [];
    const weekly = Array.from({ length: 7 }, (_, day) =>
      enabledDays.includes(day) && active.some(({ workout }) => workout.days.includes(day)) ? timeFor(day) : "");
    const exceptions = new Set();
    for (const { meta } of active) {
      for (const date of Object.keys(meta.moves || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today) exceptions.add(date);
    }
    const dates = {};
    for (const date of [...exceptions].sort()) {
      const day = new Date(date + "T12:00:00").getDay();
      const expected = active.some(({ workout, meta }) => {
        const change = meta.moves?.[date];
        if (change === false) return false;
        if (change !== true) return enabledDays.includes(day) && workout.days.includes(day);
        const source = meta.moveSources?.[date];
        return enabledDays.includes(day) || (source && enabledDays.includes(new Date(source + "T12:00:00").getDay()))
          || (!source && workout.days.some(original => enabledDays.includes(original)));
      });
      const time = expected ? timeFor(day) : "";
      if (time !== weekly[day]) dates[date] = time;
    }
    return { enabled: Boolean(reminders.enabled), weekly, dates, silentStart, silentEnd };
  }

  function measurePoints(items) {
    const values = items.map(item => item.value);
    const low = Math.min(...values);
    const high = Math.max(...values);
    const times = items.map(item => Date.parse(item.date + "T00:00:00Z"));
    const span = times.at(-1) - times[0];
    const coordinates = items.map((item, index) => [
      49 + 256 * (span ? (times[index] - times[0]) / span : index / Math.max(1, items.length - 1)),
      high === low ? 70 : 115 - 90 * (item.value - low) / (high - low)
    ]);
    return { low, high, coordinates };
  }

  return { key, themes, initial, migrate, workoutMeta, buildItems, estimate, nextSet, measurePoints, reminderPlan };
})();
if (typeof module !== "undefined") module.exports = FitModel;
