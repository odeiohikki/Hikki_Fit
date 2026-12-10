"use strict";

const FitRoutine = (() => {
  let day = new Date().getDay();
  const section = $("routine");
  const toolbar = el("div", "", "fit-routine-toolbar");
  const routineSelect = Fit.selectField("Rotina ativa", []);
  const create = $("addWorkoutBtn");
  create.textContent = "+";
  create.setAttribute("aria-label", "Criar treino");
  create.title = "Criar treino";
  const menuButton = button("⋯", "secondary-btn", () => {
    const modal = Fit.dialog("Opções da rotina");
    modal.append(button("Gerenciar rotinas", "secondary-btn fit-setting", () => { modal.close(); manage(); }),
      button("Importar .hikkifit", "secondary-btn fit-setting", () => { modal.close(); window.FitPackageActions.openImport(); }),
      button("Exportar rotina", "secondary-btn fit-setting", () => { modal.close(); void window.FitPackageActions.exportCurrent(); }));
  });
  menuButton.setAttribute("aria-label", "Opções da rotina");
  for (const child of [...section.children]) {
    if (child.matches(".eyebrow, p, h3")) child.remove();
  }
  section.querySelector("h2").textContent = "Rotina";
  toolbar.append(routineSelect.wrapper, create, menuButton);
  $("weekOverview").before(toolbar);
  routineSelect.input.onchange = () => {
    if (Fit.update(state => { state.activeRoutine = routineSelect.input.value; })) {
      renderWorkouts();
      renderHome();
      window.FitNotifications?.sync();
    }
  };

  function scheduled(workout, date) {
    const moves = Fit.workout(workout.id).moves || {};
    return moves[dateKey(date)] === true || (moves[dateKey(date)] !== false && workout.days.includes(date.getDay()));
  }

  function week(selected, onSelect) {
    const row = el("div", "", "fit-week");
    DAYS.forEach((label, index) => {
      const control = button(label, "secondary-btn", () => onSelect(index));
      control.setAttribute("aria-pressed", String(index === selected));
      const date = dayDate(index);
      const planned = Fit.visibleWorkouts().filter(workout => scheduled(workout, date));
      const completed = planned.length && planned.every(workout => history.some(item =>
        item.workoutId === workout.id && !item.partial && dateKey(new Date(item.completedAt)) === dateKey(date)));
      const rest = Fit.active()?.restDays.includes(index);
      const status = completed ? "Concluído" : planned.length ? "Com treino" : rest ? "Descanso" : "Sem treino";
      control.dataset.status = completed ? "complete" : planned.length ? "planned" : rest ? "rest" : "empty";
      control.setAttribute("aria-label", label + " · " + status);
      control.append(el("span", "", "fit-week-dot"));
      row.append(control);
    });
    return row;
  }

  function dayDate(index) {
    const date = new Date();
    date.setDate(date.getDate() - date.getDay() + index);
    return date;
  }

  async function saveWorkout(workout, meta) {
    const next = workouts.some(w => w.id === workout.id)
      ? workouts.map(w => w.id === workout.id ? workout : w)
      : [...workouts, workout];
    if (!await Fit.write(state => { state.workouts[workout.id] = meta; }, { [KEYS.workouts]: next })) return false;
    workouts = next;
    renderWorkouts();
    renderHome();
    window.FitNotifications?.sync();
    return true;
  }

  openWorkout = function (workout) {
    const meta = workout ? Fit.workout(workout.id) : {};
    const items = workout?.exerciseIds.map((id, index) => ({ id, ...meta.overrides?.[index] })) || [];
    const name = Fit.inputField("Nome do treino", "text", workout?.name, { required: "", maxlength: 80 });
    const description = Fit.field("Descrição", el("textarea"));
    description.input.value = meta.description || "";
    const routine = Fit.selectField("Rotina", Fit.state.routines.map(item => [item.id, item.name]), meta.routine || Fit.state.activeRoutine);
    const rest = Fit.inputField("Descanso entre exercícios (s)", "number", meta.rest, { min: 0, max: 3600 });
    const optional = Fit.field("Treino opcional", el("input"));
    optional.input.type = "checkbox";
    optional.input.checked = Boolean(meta.optional);
    const days = DAYS.map((name, index) => {
      const choice = Fit.field(name, el("input"));
      choice.input.type = "checkbox";
      choice.input.checked = workout?.days.includes(index) ?? index === day;
      return choice;
    });

    const search = Fit.inputField("Buscar na biblioteca", "search", "");
    const available = Fit.selectField("Adicionar exercício", [["", "Selecione"]]);
    const list = el("div", "", "exercise-list");
    const renderOptions = () => {
      const query = search.input.value.trim().toLocaleLowerCase("pt-BR");
      available.input.replaceChildren(new Option("Selecione", ""));
      for (const exercise of exercises) {
        if (Fit.config(exercise.id).archived) continue;
        const text = [exercise.name, Fit.config(exercise.id).category, Fit.config(exercise.id).equipment, Fit.config(exercise.id).difficulty].join(" ");
        if (text.toLocaleLowerCase("pt-BR").includes(query)) available.input.append(new Option(exercise.name, exercise.id));
      }
    };
    const move = (from, to) => {
      if (to < 0 || to >= items.length || from === to) return;
      items.splice(to, 0, items.splice(from, 1)[0]);
      renderItems();
    };
    const renderItems = () => {
      list.replaceChildren(...items.map((item, index) => {
        const exercise = exercises.find(e => e.id === item.id);
        const card = el("details", "", "card");
        card.draggable = true;
        card.ondragstart = event => event.dataTransfer.setData("text/plain", String(index));
        card.ondragover = event => event.preventDefault();
        card.ondrop = event => {
          event.preventDefault();
          const from = Number.parseInt(event.dataTransfer.getData("text/plain"), 10);
          if (from >= 0 && from < items.length) move(from, index);
        };
        card.append(el("summary", exercise?.name || "Exercício indisponível"));
        for (const [key, label, max] of [
          ["sets", "Séries", 100], [exercise?.type === "time" ? "duration" : "reps", exercise?.type === "time" ? "Duração (s)" : "Repetições", exercise?.type === "time" ? 86400 : 10000],
          ["rest", "Descanso entre séries (s)", 3600]
        ]) {
          const input = Fit.inputField(label, "number", item[key], { min: key === "rest" ? 0 : 1, max, placeholder: exercise?.[key] ?? "Padrão" });
          input.input.oninput = () => {
            if (input.input.value === "") delete item[key];
            else if (input.input.validity.valid) item[key] = Number(input.input.value);
          };
          card.append(input.wrapper);
        }
        card.append(Fit.actions(
          button("Subir", "secondary-btn", () => move(index, index - 1)),
          button("Descer", "secondary-btn", () => move(index, index + 1)),
          button("Remover", "danger-btn", () => { items.splice(index, 1); renderItems(); })
        ));
        return card;
      }));
    };

    search.input.oninput = renderOptions;
    renderOptions();
    renderItems();
    const form = el("form");
    const submit = el("button", "Salvar treino", "primary-btn");
    submit.type = "submit";
    const add = button("Adicionar", "secondary-btn", () => {
      if (available.input.value) items.push({ id: available.input.value });
      renderItems();
    });
    add.type = "button";
    form.append(name.wrapper, description.wrapper, routine.wrapper, rest.wrapper, optional.wrapper,
      el("h3", "Dias"), Fit.actions(...days.map(day => day.wrapper)), search.wrapper, available.wrapper, add, list, submit);
    const modal = Fit.dialog(workout ? "Editar treino" : "Criar treino", form);
    form.onsubmit = async event => {
      event.preventDefault();
      if (!name.input.value.trim() || !items.length) {
        toast("Informe nome e selecione ao menos um exercício.");
        return;
      }
      submit.disabled = true;
      try {
        const saved = {
          id: workout?.id ?? crypto.randomUUID(),
          name: name.input.value.trim(),
          exerciseIds: items.map(item => item.id),
          days: days.flatMap(({ input }, index) => input.checked ? [index] : [])
        };
        if (await saveWorkout(saved, {
          ...meta, routine: routine.input.value, optional: optional.input.checked,
          description: description.input.value.trim(), rest: rest.input.value === "" ? null : Number(rest.input.value),
          overrides: items.map(({ id, ...override }) => override)
        })) modal.close();
      } finally {
        submit.disabled = false;
      }
    };
  };

  function manage() {
    const name = Fit.inputField("Nome da nova rotina", "text", "", { maxlength: 80 });
    const list = el("div");
    const refresh = () => {
      list.replaceChildren(...Fit.state.routines.map(routine => {
        const card = el("article", "", "card");
        card.append(el("h3", routine.name));
        if (routine.id !== Fit.state.activeRoutine) card.append(button("Ativar", "primary-btn", () => {
          if (Fit.update(state => { state.activeRoutine = routine.id; })) {
            renderWorkouts();
            renderHome();
            window.FitNotifications?.sync();
            refresh();
          }
        }));
        else card.append(el("p", "Rotina ativa", "muted"));
        const days = el("details");
        days.append(el("summary", "Dias de descanso"));
        for (const [index, name] of DAYS.entries()) {
          const choice = Fit.field(name, el("input"));
          choice.input.type = "checkbox";
          choice.input.checked = routine.restDays.includes(index);
          choice.input.onchange = () => {
            if (!Fit.update(state => {
              const stored = state.routines.find(item => item.id === routine.id);
              stored.restDays = choice.input.checked
                ? [...stored.restDays, index] : stored.restDays.filter(day => day !== index);
            })) choice.input.checked = !choice.input.checked;
            renderWorkouts();
            renderHome();
          };
          days.append(choice.wrapper);
        }
        card.append(days);
        return card;
      }));
    };
    const modal = Fit.dialog("Gerenciar rotinas", list, name.wrapper, button("Criar rotina", "primary-btn", () => {
      const title = name.input.value.trim();
      if (title && Fit.update(state => { state.routines.push({ id: crypto.randomUUID(), name: title, restDays: [] }); })) {
        name.input.value = "";
        refresh();
      }
    }));
    refresh();
    return modal;
  }

  function options(workout) {
    const meta = Fit.workout(workout.id);
    const date = Fit.inputField("Reagendar para", "date", dateKey(new Date()));
    const destination = Fit.selectField("Destino", Fit.state.routines.map(item => [item.id, item.name]), meta.routine);
    const modal = Fit.dialog(workout.name, date.wrapper, button("Reagendar", "secondary-btn", async () => {
      if (!date.input.value) return;
      const current = dateKey(dayDate(day));
      if (await saveWorkout(workout, { ...meta, moves: { ...meta.moves, [current]: false, [date.input.value]: true }, moveSources: { ...meta.moveSources, [date.input.value]: meta.moveSources?.[current] || current } })) modal.close();
    }), destination.wrapper);
    modal.append(Fit.actions(
      button("Duplicar / copiar", "secondary-btn", async () => {
        if (await saveWorkout({ ...workout, id: crypto.randomUUID(), name: workout.name + " (cópia)" },
          { ...meta, archived: false, routine: destination.input.value, moves: {} })) modal.close();
      }),
      button("Mover", "secondary-btn", async () => {
        if (await saveWorkout(workout, { ...meta, routine: destination.input.value })) modal.close();
      }),
      button(meta.archived ? "Reativar" : "Arquivar", "secondary-btn", async () => {
        if (await saveWorkout(workout, { ...meta, archived: !meta.archived })) modal.close();
      }),
      button("Excluir", "danger-btn", async () => {
        if (!confirm("Excluir o treino? O histórico será mantido.")) return;
        const next = workouts.filter(item => item.id !== workout.id);
        if (await Fit.write(state => { delete state.workouts[workout.id]; }, { [KEYS.workouts]: next })) {
          workouts = next;
          modal.close();
          renderWorkouts();
          renderHome();
          window.FitNotifications?.sync();
        }
      })
    ));
  }

  function renderCard(workout, date) {
    const meta = Fit.workout(workout.id);
    const complete = history.some(record => record.workoutId === workout.id && !record.partial && dateKey(new Date(record.completedAt)) === dateKey(date));
    const card = el("article", "", "exercise-card");
    card.append(el("h3", workout.name), el("p", [
      complete ? "Concluído" : meta.optional ? "Opcional" : "Pendente",
      `≈ ${Math.ceil(FitModel.estimate(workout, exercises, Fit.state) / 60)} min`
    ].join(" · "), "muted"));
    if (meta.description) card.append(el("p", meta.description));
    const detail = el("details");
    detail.append(el("summary", "Exercícios"));
    const list = el("ol");
    for (const item of FitModel.buildItems(workout, exercises, Fit.state)) list.append(el("li", item.name + " · " + FitExercises.describe(item)));
    detail.append(list);
    card.append(detail, Fit.actions(
      button("Iniciar", "primary-btn", () => startWorkout(workout.id)),
      button("Editar", "secondary-btn", () => openWorkout(workout)),
      button("Opções", "secondary-btn", () => options(workout))
    ));
    return card;
  }

  renderWorkouts = function () {
    const date = dayDate(day);
    routineSelect.input.replaceChildren(...Fit.state.routines.map(item => new Option(item.name, item.id)));
    routineSelect.input.value = Fit.state.activeRoutine;
    $("weekOverview").replaceChildren(week(day, index => { day = index; renderWorkouts(); }));
    const active = Fit.visibleWorkouts();
    const selected = active.filter(item => scheduled(item, date));
    const rest = Fit.active()?.restDays.includes(day);
    const list = $("workoutList");
    list.replaceChildren();
    if (!selected.length) list.append(el("p", rest ? "Descanso planejado" : "Sem treino planejado para este dia.", "muted"));
    list.append(...selected.map(item => renderCard(item, date)));
    const others = active.filter(item => !selected.includes(item));
    if (others.length) {
      const details = el("details");
      details.append(el("summary", "Outros treinos"), ...others.map(item => renderCard(item, date)));
      list.append(details);
    }
    const archived = workouts.filter(item => Fit.workout(item.id).routine === Fit.state.activeRoutine && Fit.workout(item.id).archived);
    if (archived.length) {
      const details = el("details");
      details.append(el("summary", "Treinos arquivados"), ...archived.map(item => button(item.name, "secondary-btn", () => options(item))));
      list.append(details);
    }
  };
  return { scheduled, week, renderCard, selectDay(index) { day = index; showPage("routine"); } };
})();
