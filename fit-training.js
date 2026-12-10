"use strict";

const FitTraining = (() => {
  const panel = el("div", "", "fit-session");
  const status = el("p", "", "muted");
  const clock = el("output", "", "timer-display");
  clock.setAttribute("aria-live", "off");
  const controls = el("div", "", "fit-training-controls");
  const oldCard = $("completeExercise").parentElement;
  for (const id of ["timerArea", "completeExercise", "nextExercise", "restButton"]) $(id).hidden = true;
  const instructions = el("details");
  instructions.append(el("summary", "Instruções"), $("exerciseInstructions"));
  trainingMediaSection.after(instructions);
  panel.append(status, clock, controls);
  oldCard.append(panel);
  $("backTraining").textContent = "Pausar e sair";
  let mediaIdentity = "";
  let renderIdentity = "";
  let finalizing = false;

  function live() {
    return Fit.state.session;
  }

  function persist(next) {
    if (!Fit.update(state => { state.session = next; })) return false;
    if (session) session = Fit.state.session;
    return true;
  }

  function snapshotTransition(current) {
    const { undo, ...snapshot } = current;
    return snapshot;
  }

  function elapsed(current, now = Date.now()) {
    return Math.max(0, now - current.startMs - (current.pausedMs || 0) - (current.openPause ? now - current.openPause : 0));
  }

  function restElapsed(current, now = Date.now()) {
    return (current.restMs || 0) + (current.restStarted ? Math.max(0, Math.min(now, current.restDeadline) - current.restStarted) : 0);
  }

  function show() {
    session = live();
    mediaIdentity = "";
    renderIdentity = "";
    showPage("training");
    renderTraining();
  }

  startWorkout = function (id, adaptation = false) {
    if (live()) {
      if (live().workoutId === id) resume();
      else toast("Retome ou encerre a sessão salva antes de iniciar outro treino.");
      return;
    }
    const workout = workouts.find(item => item.id === id);
    if (!workout) return;
    let items = FitModel.buildItems(workout, exercises, Fit.state);
    if (adaptation) items = items.map(item => ({
      ...item, sets: Math.max(1, item.sets - 1),
      reps: item.reps ? Math.max(1, Math.ceil(item.reps * 0.7)) : item.reps,
      duration: item.duration ? Math.max(1, Math.ceil(item.duration * 0.7)) : item.duration
    }));
    if (!items.length) {
      toast("Adicione exercícios disponíveis a este treino.");
      return;
    }
    const now = Date.now();
    const first = {
      id: crypto.randomUUID(), name: workout.name, workoutId: id, items,
      startedAt: new Date(now).toISOString(), startMs: now, index: 0, series: 1,
      restBetween: Fit.workout(id).rest ?? Fit.state.settings.rest,
      progress: {}, skips: [], substitutions: [], performed: {}, pausedMs: 0, restMs: 0
    };
    if (persist(first)) show();
  };

  function signal(kind, text) {
    toast(text);
    const preferences = Fit.state.settings;
    if (preferences.vibration) navigator.vibrate?.(180);
    if (preferences.sound) {
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        const context = new Audio();
        const tone = context.createOscillator();
        const gain = context.createGain();
        tone.frequency.value = 620;
        gain.gain.value = 0.06;
        tone.connect(gain).connect(context.destination);
        tone.start();
        tone.stop(context.currentTime + 0.19);
        tone.onended = () => context.close();
      } catch (_) {
        // Audio and notification permissions are independent.
      }
    }
  }

  function stopRest() {
    const current = live();
    if (persist({ ...current, restMs: restElapsed(current), restStarted: null, restDeadline: null })) renderTraining();
  }

  function complete() {
    const current = live();
    if (!current || current.done || current.restDeadline) return;
    const item = current.items[current.index];
    const record = { ...item, completedAt: new Date().toISOString(), completedSets: current.series };
    const next = FitModel.nextSet(current, Date.now(), Fit.state.settings);
    next.performed = { ...current.performed, [current.index]: record };
    next.undo = snapshotTransition(current);
    if (persist(next)) {
      renderTraining();
      if (next.restDeadline) window.FitNotifications?.scheduleTimer(next.restDeadline, "Descanso concluído");
    }
  }

  function pause() {
    const current = live();
    const now = Date.now();
    const next = {
      ...current, openPause: now,
      remaining: current.timerDeadline ? Math.max(0, current.timerDeadline - now) : current.remaining,
      pausedRest: current.restDeadline ? Math.max(0, current.restDeadline - now) : null,
      restMs: restElapsed(current, now), restDeadline: null, restStarted: null, timerDeadline: null
    };
    if (!persist(next)) return;
    window.FitNotifications?.cancelTimer();
    session = null;
    releaseTrainingMedia();
    showPage("home");
  }

  function resume() {
    const current = live();
    if (!current) return;
    const now = Date.now();
    const pausedMs = current.pausedMs + (current.openPause ? now - current.openPause : 0);
    const next = {
      ...current, pausedMs, openPause: null,
      restDeadline: current.pausedRest ? now + current.pausedRest : current.restDeadline,
      restStarted: current.pausedRest ? now : current.restStarted,
      pausedRest: null
    };
    if (persist(next)) {
      if (next.restDeadline > now) window.FitNotifications?.scheduleTimer(next.restDeadline, "Descanso concluído");
      show();
    }
  }

  function toggleTimer() {
    const current = live();
    const now = Date.now();
    if (current.timerDeadline) {
      if (persist({ ...current, timerDeadline: null, remaining: Math.max(0, current.timerDeadline - now) })) {
        window.FitNotifications?.cancelTimer();
      }
    } else {
      const duration = current.remaining > 0 ? current.remaining : current.items[current.index].duration * 1000;
      if (persist({ ...current, timerDeadline: now + duration, remaining: null })) {
        window.FitNotifications?.scheduleTimer(now + duration, "Série cronometrada concluída");
      }
    }
    renderTraining();
  }

  function skip() {
    if (Fit.state.settings.confirmSkip && !confirm("Pular o exercício atual?")) return;
    const current = live();
    const next = {
      ...current, skips: [...current.skips, current.index], timerDeadline: null, remaining: null,
      index: Math.min(current.index + 1, current.items.length - 1), series: 1,
      done: current.index === current.items.length - 1, undo: snapshotTransition(current)
    };
    if (persist(next)) {
      window.FitNotifications?.cancelTimer();
      renderTraining();
    }
  }

  function substitute() {
    const current = live();
    if ((current.progress[current.index] || 0) > 0) {
      toast("Conclua ou pule as séries restantes antes de trocar um exercício iniciado.");
      return;
    }
    const item = current.items[current.index];
    const available = exercises.filter(e => e.id !== item.id && !Fit.config(e.id).archived);
    const suggested = new Set(item.alternatives);
    const list = el("div", "", "exercise-list");
    const search = Fit.inputField("Buscar exercício", "search", "");
    const modal = Fit.dialog("Trocar exercício", search.wrapper, list);
    function draw() {
      const query = search.input.value.toLocaleLowerCase("pt-BR");
      list.replaceChildren(...available
        .filter(e => e.name.toLocaleLowerCase("pt-BR").includes(query))
        .sort((a, b) => Number(suggested.has(b.id)) - Number(suggested.has(a.id)))
        .map(e => {
          const card = el("article", "", "card");
          card.append(el("h3", e.name), el("p", FitExercises.describe(e)), Fit.actions(
            button("Só nesta sessão", "secondary-btn", () => void choose(e, false)),
            button("Neste treino", "secondary-btn", () => void choose(e, true))
          ));
          return card;
        }));
    }
    async function choose(exercise, permanent) {
      const config = Fit.config(exercise.id);
      const replacement = { ...exercise, sourceId: item.sourceId, position: item.position, rest: config.rest ?? Fit.state.settings.rest, alternatives: config.alternatives || [] };
      const next = {
        ...current, items: current.items.map((e, index) => index === current.index ? replacement : e),
        timerDeadline: null, remaining: null,
        substitutions: [...current.substitutions, { index: current.index, from: item.id, to: replacement.id }]
      };
      if (permanent) {
        if (!confirm("Gravar esta substituição na rotina? Os parâmetros padrão do substituto serão usados.")) return;
        const workout = workouts.find(w => w.id === current.workoutId);
        if (!workout || workout.exerciseIds[item.position] !== item.sourceId) {
          toast("O treino original foi alterado. Troque somente nesta sessão.");
          return;
        }
        const updated = workouts.map(w => w.id === workout.id
          ? { ...w, exerciseIds: w.exerciseIds.map((id, index) => index === item.position ? replacement.id : id) } : w);
        if (!await Fit.write(state => {
          const metadata = Fit.workout(workout.id);
          const overrides = [...(metadata.overrides || [])];
          overrides[item.position] = {};
          state.workouts[workout.id] = { ...metadata, overrides };
          state.session = next;
        }, { [KEYS.workouts]: updated })) return;
        workouts = updated;
        session = live();
      } else if (!persist(next)) return;
      window.FitNotifications?.cancelTimer();
      modal.close();
      renderTraining();
    }
    search.input.oninput = draw;
    draw();
  }

  function summary(early) {
    const current = live();
    const results = Object.values(current.performed);
    const partial = early || current.skips.length > 0;
    const difficulty = Fit.selectField("Dificuldade (opcional)", ["", "Fácil", "Leve", "Moderado", "Difícil"]);
    const notes = Fit.field("Observações (opcional)", el("textarea"));
    notes.input.maxLength = 2000;
    const seconds = Math.round(elapsed(current) / 1000);
    const rest = Math.round(restElapsed(current) / 1000);
    const sets = results.reduce((total, item) => total + item.completedSets, 0);
    const modal = Fit.dialog(partial ? "Sessão parcial" : "Treino concluído",
      el("p", `${formatTime(seconds)} de duração · ${sets} série(s) · ${formatTime(rest)} de descanso`),
      el("p", `${results.filter(item => item.completedSets === item.sets).length} exercício(s) concluído(s) · ${current.skips.length} pulado(s)`),
      difficulty.wrapper, notes.wrapper);
    const saveResult = button("Salvar e voltar ao Início", "primary-btn", async () => {
      if (finalizing) return;
      finalizing = true;
      saveResult.disabled = true;
      try {
        const previous = calcularNivel();
        const next = results.length && !history.some(item => item.id === current.id)
          ? [...history, {
              id: current.id, workoutId: current.workoutId, name: current.name,
              startedAt: current.startedAt, completedAt: new Date().toISOString(),
              durationSeconds: seconds, restSeconds: rest, partial,
              difficulty: difficulty.input.value, notes: notes.input.value.trim(), exercises: results,
              skipped: current.skips.map(index => ({ id: current.items[index].id, name: current.items[index].name })),
              substitutions: current.substitutions
            }]
          : history;
        if (!await Fit.write(state => { state.session = null; }, { [KEYS.history]: next })) return;
        history = next;
        window.FitNotifications?.cancelTimer();
        session = null;
        modal.close();
        showPage("home");
        const after = calcularNivel();
        if (after.nivel > previous.nivel) window.FitNotifications?.alert("trophy", `Você alcançou o nível ${after.nivel}!`);
      } finally {
        finalizing = false;
        saveResult.disabled = false;
      }
    });
    modal.append(saveResult);
  }

  renderTraining = function () {
    const current = session && live();
    if (!current) return;
    const item = current.items[current.index];
    const identity = [current.id, current.index, item.id].join("/");
    if (mediaIdentity !== identity) {
      mediaIdentity = identity;
      $("exerciseInstructions").textContent = item.description || "Sem instruções cadastradas.";
      void updateTrainingMedia();
    }
    const percent = current.done ? 100 : Math.round(current.index / current.items.length * 100);
    $("trainingName").textContent = current.name;
    $("trainingProgressText").textContent = `Exercício ${current.index + 1} de ${current.items.length}`;
    $("trainingPercent").textContent = percent + "%";
    $("trainingProgressBar").style.width = percent + "%";
    $("currentExerciseName").textContent = item.name;
    $("currentExerciseDetails").textContent = FitExercises.describe(item);
    const deadline = current.restDeadline || current.timerDeadline;
    const seconds = deadline ? Math.ceil(Math.max(0, deadline - Date.now()) / 1000) :
      Math.ceil((current.remaining ?? (item.duration || 0) * 1000) / 1000);
    clock.hidden = !(deadline || item.type === "time") || current.done;
    clock.textContent = formatTime(seconds);
    status.textContent = current.done ? "Sessão pronta para salvar" :
      current.restDeadline ? `Descanso · a seguir: ${item.name}, série ${current.series}` : `Série ${current.series} de ${item.sets}`;
    const key = [identity, current.series, Boolean(current.restDeadline), Boolean(current.timerDeadline), current.done, Boolean(current.undo), Fit.state.settings.mode].join("/");
    if (key === renderIdentity) return;
    renderIdentity = key;
    controls.replaceChildren();
    if (current.done) controls.append(button("Ver resumo", "primary-btn", () => summary(false)));
    else if (current.restDeadline) {
      for (const extra of [15, 30]) controls.append(button(`+${extra} s`, "secondary-btn", () => {
        const active = live();
        if (persist({ ...active, restDeadline: active.restDeadline + extra * 1000 })) {
          window.FitNotifications?.scheduleTimer(live().restDeadline, "Descanso concluído");
          renderTraining();
        }
      }));
      if (Fit.state.settings.mode !== "required") controls.append(button("Pular descanso", "secondary-btn", () => {
        window.FitNotifications?.cancelTimer();
        stopRest();
      }));
    } else {
      if (item.type === "time") controls.append(button(current.timerDeadline ? "Pausar relógio" : "Iniciar relógio", "secondary-btn", toggleTimer),
        button("Reiniciar", "secondary-btn", () => {
          window.FitNotifications?.cancelTimer();
          if (persist({ ...live(), timerDeadline: null, remaining: null })) renderTraining();
        }));
      if (Fit.state.settings.mode === "manual" && item.rest > 0) controls.append(button("Descansar agora", "secondary-btn", () => {
        const now = Date.now();
        if (persist({ ...live(), restStarted: now, restDeadline: now + item.rest * 1000, timerDeadline: null })) {
          window.FitNotifications?.scheduleTimer(live().restDeadline, "Descanso concluído");
          renderTraining();
        }
      }));
      controls.append(button("Concluir série", "primary-btn", complete),
        button("Trocar exercício", "secondary-btn", substitute), button("Pular", "secondary-btn", skip));
    }
    if (current.undo) controls.append(button("Desfazer última marcação", "secondary-btn", () => {
      window.FitNotifications?.cancelTimer();
      if (persist({ ...live().undo, undo: null, timerDeadline: null })) renderTraining();
    }));
    controls.append(button("Encerrar sessão", "text-btn", () => summary(true)));
  };

  function tick() {
    const current = session && live();
    if (!current) return;
    const now = Date.now();
    if (current.restDeadline && now >= current.restDeadline) {
      stopRest();
      signal("timer", "Descanso concluído");
      if (Fit.state.settings.autoTimer && live().items[live().index].type === "time") toggleTimer();
    } else if (current.timerDeadline && now >= current.timerDeadline) {
      if (persist({ ...current, timerDeadline: null, remaining: 0 })) {
        signal("timer", "Série cronometrada concluída");
        complete();
      }
    }
    renderTraining();
  }

  $("backTraining").onclick = pause;
  setInterval(tick, 400);
  document.addEventListener("visibilitychange", tick);
  return { resume, live };
})();
