"use strict";

const FitTraining = (() => {
  const section = $("training");
  const panel = el("div", "", "fit-session");
  const status = el("p", "", "fit-hud-label");
  const clock = el("output", "", "timer-display");
  const ring = el("div", "", "fit-rest-ring");
  const indicators = el("div", "", "fit-hud-indicators");
  const seriesBar = el("div", "", "fit-series-bar");
  const nextLabel = el("p", "", "fit-rest-next");
  const controls = el("div", "", "fit-training-controls");
  const oldCard = $("completeExercise").parentElement;
  const instructions = el("details");
  instructions.append(el("summary", "Instruções"), $("exerciseInstructions"));
  const demo = button("Ampliar demonstração", "text-btn", amplifyDemo);
  trainingMediaSection.append(demo);
  trainingMediaSection.after(instructions);
  for (const id of ["timerArea", "completeExercise", "nextExercise", "restButton"]) $(id).hidden = true;
  const head = el("header", "", "fit-hud-header");
  const pauseButton = $("backTraining");
  pauseButton.textContent = "Pausar";
  pauseButton.setAttribute("aria-label", "Pausar e sair");
  const options = button("⋯", "secondary-btn", () => openOptions());
  options.setAttribute("aria-label", "Opções da sessão");
  head.append($("trainingName"), pauseButton, options);
  section.prepend(head);
  $("currentExerciseName").after(indicators, seriesBar);
  $("currentExerciseDetails").hidden = true;
  ring.append(clock);
  panel.append(status, ring, nextLabel);
  oldCard.append(panel);
  section.append(controls);
  section.classList.add("fit-hud");

  function openOptions() {
    const menu = Fit.dialog("Opções da sessão");
    menu.append(button("Encerrar sessão", "danger-btn", () => {
      menu.close();
      if (confirm("Encerrar a sessão e revisar o que foi realizado?")) summary(true);
    }));
  }

  async function amplifyDemo() {
    const current = live();
    const item = current?.items[current.index];
    if (!item) return;
    try {
      const media = await getExerciseMedia(item.id);
      if (!media || live()?.id !== current.id || live()?.index !== current.index) return;
      const url = getMediaSource(media);
      const player = createMediaElement(media, url);
      player.classList.add("fit-media-large");
      const modal = Fit.dialog("Demonstração · " + item.name, player);
      modal.classList.add("fit-demo-dialog");
      modal.addEventListener("close", () => {
        player.querySelectorAll?.("video").forEach(video => video.pause());
        if (player instanceof HTMLVideoElement) player.pause();
        if (media.kind === "file") URL.revokeObjectURL(url);
      }, { once: true });
    } catch (_) {
      toast("Não foi possível abrir a demonstração.");
    }
  }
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

  function signal(text) {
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
    window.FitNotifications?.cancelTimer();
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
      window.FitNotifications?.cancelTimer();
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
      else if (next.timerDeadline > now) window.FitNotifications?.scheduleTimer(next.timerDeadline, "Série cronometrada concluída");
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
      $("exerciseInstructions").textContent = item.description || "";
      instructions.open = false;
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
    const resting = Boolean(current.restDeadline);
    section.classList.toggle("fit-hud-rest", resting);
    ring.hidden = !(deadline || item.type === "time") || current.done;
    if (resting) {
      const total = Math.max(1, current.restDeadline - current.restStarted);
      ring.style.setProperty("--remaining", Math.min(100, Math.max(0, (current.restDeadline - Date.now()) / total * 100)) + "%");
    }
    clock.textContent = formatTime(seconds);
    status.textContent = current.done ? "Sessão pronta para salvar" :
      resting ? "Descanso" : item.type === "time" ? "Cronômetro da série" : "";
    status.hidden = !status.textContent;
    nextLabel.hidden = !resting;
    nextLabel.textContent = resting ? `A seguir: ${item.name} · série ${current.series} de ${item.sets}` : "";
    const key = [identity, current.series, Boolean(current.restDeadline), Boolean(current.timerDeadline), current.done, Boolean(current.undo), Fit.state.settings.mode].join("/");
    if (key === renderIdentity) return;
    renderIdentity = key;
    $("currentExerciseName").hidden = resting;
    indicators.hidden = resting;
    seriesBar.hidden = resting;
    instructions.hidden = resting || !item.description?.trim();
    indicators.replaceChildren(
      el("span", item.type === "time" ? formatTime(item.duration) + " por série" : item.reps + " repetições"),
      el("span", `Série ${Math.min(current.series, item.sets)} de ${item.sets}`)
    );
    const performed = current.progress[current.index] || 0;
    seriesBar.replaceChildren(el("progress"));
    const progress = seriesBar.firstElementChild;
    progress.max = item.sets;
    progress.value = performed;
    progress.setAttribute("aria-label", `${performed} de ${item.sets} séries registradas`);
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

  };

  let advancing = false;
  async function tick() {
    const current = session && live();
    if (!current || document.hidden || advancing) return;
    const now = Date.now();
    const deadline = current.restDeadline || current.timerDeadline;
    if (deadline && now >= deadline) {
      advancing = true;
      try {
        const delivered = await window.FitNotifications?.consumeTimer(deadline);
        if (!session || live()?.id !== current.id || (live().restDeadline || live().timerDeadline) !== deadline) return;
        const signalHere = !document.hidden && !delivered && Date.now() - deadline < 2400;
        if (current.restDeadline) {
          stopRest();
          if (signalHere) signal("Descanso concluído");
          if (!live().restDeadline && Fit.state.settings.autoTimer && live().items[live().index].type === "time") toggleTimer();
        } else if (persist({ ...current, timerDeadline: null, remaining: 0 })) {
          window.FitNotifications?.cancelTimer();
          if (signalHere) signal("Série cronometrada concluída");
          complete();
        }
      } finally {
        advancing = false;
      }
    }
    renderTraining();
  }

  $("backTraining").onclick = pause;
  setInterval(tick, 400);
  document.addEventListener("visibilitychange", tick);
  return { resume, live };
})();
