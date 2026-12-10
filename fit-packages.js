"use strict";

(() => {
  const maxBytes = 90 * 1024 * 1024;
  const safeId = id => typeof id === "string" && /^[a-z0-9_-]{1,128}$/i.test(id) && !["__proto__", "constructor", "prototype"].includes(id);
  const isRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const keyStrings = ["category", "difficulty", "position", "equipment", "impact", "muscles", "motion", "goal"];

  function optionsFor(id) {
    const config = Fit.config(id);
    return { ...config, archived: false };
  }

  function withAlternatives(ids, children) {
    const result = new Set(ids);
    // A Set iterator includes entries appended during iteration, and also terminates on cycles.
    for (const id of result) for (const next of children(id)) result.add(next);
    return result;
  }

  async function exportPackage(routine) {
    const routineWorkouts = routine ? workouts.filter(item => Fit.workout(item.id).routine === routine.id) : [];
    const selected = routine ? new Set(routineWorkouts.flatMap(item => item.exerciseIds)) : new Set();
    const list = el("div", "", "exercise-list");
    const inputs = exercises.map(exercise => {
      const option = Fit.field(exercise.name, el("input"));
      option.input.type = "checkbox";
      option.input.checked = routine ? selected.has(exercise.id) : !Fit.config(exercise.id).archived;
      list.append(option.wrapper);
      return [exercise.id, option.input];
    });
    const title = routine ? "Exportar rotina ativa" : "Exportar exercícios";
    const modal = Fit.dialog(title, list);
    const send = button("Exportar .hikkifit", "primary-btn", async () => {
      send.disabled = true;
      try {
        let ids = new Set(inputs.flatMap(([id, input]) => routine ? selected.has(id) ? [id] : [] : input.checked ? [id] : []));
        const existing = new Set(exercises.map(item => item.id));
        ids = withAlternatives(ids, id => (Fit.config(id).alternatives || []).filter(related => existing.has(related)));
        const entries = await Promise.all(exercises.filter(item => ids.has(item.id)).map(async exercise => {
          const media = await getExerciseMedia(exercise.id);
          let demonstration = null;
          if (media?.kind === "link") demonstration = { kind: "link", type: media.type, url: media.url };
          if (media?.kind === "file") demonstration = {
            kind: "file", name: media.name,
            content: await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(media.blob);
            })
          };
          return { exercise, config: optionsFor(exercise.id), demonstration };
        }));
        if (!entries.length) throw Error("Selecione ao menos um exercício.");
        const payload = {
          app: "Hikki Fit", format: "hikkifit", version: 1,
          entries,
          routine: routine ? { name: routine.name, restDays: routine.restDays, workouts: routineWorkouts.map(workout => ({ workout, config: Fit.workout(workout.id) })) } : null
        };
        const content = JSON.stringify(payload);
        if (new Blob([content]).size > maxBytes) throw Error("Pacote excede 90 MiB");
        if (window.hikkiNativeExport) await window.hikkiNativeExport(payload, false, "exercicios.hikkifit");
        else Fit.download("exercicios.hikkifit", content);
        modal.close();
      } catch (error) {
        toast(error.message);
      } finally {
        send.disabled = false;
      }
    });
    modal.append(send);
  }

  function cleanConfig(config = {}) {
    const cleaned = {};
    for (const key of keyStrings) if (typeof config[key] === "string") cleaned[key] = config[key].slice(0, 100);
    if (isRange(config.rest, 0, 3600)) cleaned.rest = config.rest;
    cleaned.jumps = config.jumps === true;
    cleaned.groups = Array.isArray(config.groups) ? config.groups.filter(group => FitAlternatives.groups.includes(group)).slice(0, 12) : [];
    cleaned.alternatives = Array.isArray(config.alternatives) ? [...new Set(config.alternatives)].slice(0, 2) : [];
    return cleaned;
  }

  function decode(media) {
    if (!media) return null;
    if (media.kind === "link" && ["image", "video"].includes(media.type) && validMediaUrl(media.url)) {
      return { kind: "link", type: media.type, url: media.url };
    }
    if (media.kind !== "file" || typeof media.name !== "string") throw Error("Demonstração inválida");
    const blob = window.HikkiBackupCodec.decode(media.content);
    if (blob.size > MEDIA_MAX_SIZE) throw Error("Demonstração excede 30 MiB");
    return { kind: "file", name: media.name.slice(0, 120), mime: blob.type, blob };
  }

  function normalizePackage(data) {
    if (data?.app !== "Hikki Fit" || data.format !== "hikkifit" || data.version !== 1 || !Array.isArray(data.entries)
      || !data.entries.length || data.entries.length > 1000) throw Error("Formato .hikkifit não reconhecido");
    const keys = new Set();
    const entries = data.entries.map(({ exercise, config, demonstration }) => {
      if (!safeId(exercise?.id) || keys.has(exercise.id) || typeof exercise.name !== "string" || !exercise.name.trim()
        || !["time", "reps"].includes(exercise.type) || !isRange(exercise.sets, 1, 100)
        || !isRange(exercise.type === "time" ? exercise.duration : exercise.reps, 1, exercise.type === "time" ? 86400 : 10000)) {
        throw Error("Exercício inválido ou repetido");
      }
      keys.add(exercise.id);
      const { id, type, sets, name, duration, reps, description } = exercise;
      return {
        exercise: { id, type, sets, name: name.slice(0, 80), duration: type === "time" ? duration : null,
          reps: type === "reps" ? reps : null, description: typeof description === "string" ? description.slice(0, 2000) : "" },
        config: cleanConfig(config), media: decode(demonstration)
      };
    });
    for (const { config } of entries) if (config.alternatives.some(id => !keys.has(id))) throw Error("Alternativa ausente");
    let routine = null;
    if (data.routine) {
      const source = data.routine;
      if (typeof source.name !== "string" || !Array.isArray(source.workouts) || source.workouts.length > 500) throw Error("Rotina inválida");
      routine = {
        name: source.name.slice(0, 80), restDays: Array.isArray(source.restDays) ? source.restDays.filter(day => isRange(day, 0, 6)) : [],
        workouts: source.workouts.map(({ workout, config = {} }) => {
          if (!Array.isArray(workout?.exerciseIds) || workout.exerciseIds.some(id => !keys.has(id))
            || !Array.isArray(workout?.days) || workout.days.some(day => !isRange(day, 0, 6)) || typeof workout.name !== "string") throw Error("Treino inválido");
          const overrides = workout.exerciseIds.map((id, index) => {
            const input = config.overrides?.[index] || {};
            return Object.fromEntries(Object.entries({ sets: [1, 100], reps: [1, 10000], duration: [1, 86400], rest: [0, 3600] })
              .flatMap(([key, bounds]) => isRange(input[key], ...bounds) ? [[key, input[key]]] : []));
          });
          return {
            workout: { name: workout.name.slice(0, 80), exerciseIds: workout.exerciseIds, days: workout.days },
            config: { overrides, rest: isRange(config.rest, 0, 3600) ? config.rest : null, optional: config.optional === true,
              description: typeof config.description === "string" ? config.description.slice(0, 2000) : "" }
          };
        })
      };
    }
    return { entries, routine };
  }

  async function preview(file) {
    if (file.size > maxBytes) throw Error("Pacote excede 90 MiB");
    const { entries, routine } = normalizePackage(JSON.parse(await file.text()));
    const list = el("div", "", "exercise-list");
    const selectedWorkouts = routine?.workouts.map(item => {
      const choice = Fit.field(item.workout.name, el("input"));
      choice.input.type = "checkbox";
      choice.input.checked = true;
      return { ...item, choice };
    });
    const choices = entries.map(item => {
      const enabled = Fit.field(item.exercise.name, el("input"));
      enabled.input.type = "checkbox";
      enabled.input.checked = true;
      if (routine) enabled.input.disabled = true;
      list.append(enabled.wrapper);
      return enabled.input;
    });
    const duplicates = Fit.selectField("Duplicados por ID ou nome", [["ignore", "Ignorar"], ["copy", "Criar cópia"], ["update", "Atualizar existentes"]], "ignore");
    const destination = Fit.selectField("Destino da rotina", [["save", "Salvar como outra rotina"], ["merge", "Adicionar à rotina ativa"], ["replace", "Substituir planejamento ativo"]], "save");
    const modal = Fit.dialog(routine ? routine.name : "Importar exercícios", el("p", `${entries.length} exercício(s)${routine ? ` · ${routine.workouts.length} treino(s)` : ""}`), list, duplicates.wrapper);
    if (routine) {
      const selectedList = el("fieldset");
      selectedList.append(el("legend", "Treinos a importar"), ...selectedWorkouts.map(item => item.choice.wrapper));
      list.before(selectedList);
      modal.append(destination.wrapper);
    }
    const commit = button("Confirmar importação", "primary-btn", async () => {
      const included = selectedWorkouts?.filter(item => item.choice.input.checked);
      if (included && !included.length) {
        toast("Selecione ao menos um treino para importar.");
        return;
      }
      const sourceIds = included ? withAlternatives(included.flatMap(item => item.workout.exerciseIds),
        id => entries.find(item => item.exercise.id === id)?.config.alternatives || []) : null;
      if (!included && !choices.some(input => input.checked)) return toast("Selecione ao menos um exercício.");
      if (duplicates.input.value === "update" && !confirm("Atualizar os exercícios duplicados selecionados?")) return;
      if (routine && destination.input.value === "replace" && !confirm("Arquivar os treinos ativos e importar o novo planejamento?")) return;
      commit.disabled = true;
      try {
        const idMap = new Map();
        const changes = [];
        const next = [...exercises];
        for (const [index, item] of entries.entries()) {
          if (sourceIds ? !sourceIds.has(item.exercise.id) : !choices[index].checked) continue;
          const duplicate = next.find(e => e.id === item.exercise.id || e.name.toLowerCase() === item.exercise.name.toLowerCase());
          if (duplicate && duplicates.input.value === "ignore") {
            idMap.set(item.exercise.id, duplicate.id);
            continue;
          }
          const id = duplicate && duplicates.input.value === "update" ? duplicate.id : crypto.randomUUID();
          idMap.set(item.exercise.id, id);
          const exercise = { ...item.exercise, id };
          const position = next.findIndex(e => e.id === id);
          if (position === -1) next.push(exercise);
          else next[position] = exercise;
          changes.push({ ...item, exercise });
        }
        const newRoutineId = routine && destination.input.value === "save" ? crypto.randomUUID() : Fit.state.activeRoutine;
        const imported = included?.map(item => ({
          workout: { ...item.workout, id: crypto.randomUUID(), exerciseIds: item.workout.exerciseIds.map(id => idMap.get(id)) },
          meta: { ...item.config, routine: newRoutineId }
        })) || [];
        const finalWorkouts = [...workouts, ...imported.map(item => item.workout)];
        if (!await Fit.write(state => {
          for (const { exercise, config } of changes) {
            state.exercise[exercise.id] = { ...config, alternatives: config.alternatives.map(id => idMap.get(id)).filter(id => id && id !== exercise.id) };
          }
          if (routine) {
            if (destination.input.value === "save") state.routines.push({ id: newRoutineId, name: routine.name, restDays: routine.restDays });
            if (destination.input.value === "replace") {
              for (const item of Fit.visibleWorkouts()) state.workouts[item.id] = { ...Fit.workout(item.id), archived: true };
              state.routines.find(item => item.id === newRoutineId).restDays = routine.restDays;
            }
            for (const { workout, meta } of imported) state.workouts[workout.id] = meta;
          }
        }, { [KEYS.exercises]: next, [KEYS.workouts]: finalWorkouts },
        { upsert: changes.filter(item => item.media).map(item => [item.exercise.id, item.media]) })) return;
        exercises = next;
        workouts = finalWorkouts;
        modal.close();
        renderExercises();
        renderWorkouts();
        renderHome();
        window.FitNotifications?.sync();
      } finally {
        commit.disabled = false;
      }
    });
    modal.append(commit);
  }

  const input = el("input");
  input.type = "file";
  input.accept = ".hikkifit,application/json";
  input.hidden = true;
  input.onchange = async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    try {
      await preview(file);
    } catch (error) {
      toast(error.message);
    }
  };
  const importButton = () => button("Importar .hikkifit", "secondary-btn", () => input.click());
  $("exerciseCount").before(Fit.actions(importButton(), button("Exportar exercícios", "secondary-btn", () => void exportPackage())), input);
  window.FitPackageActions = { openImport: () => input.click(), exportCurrent: () => exportPackage(Fit.active()) };
})();
