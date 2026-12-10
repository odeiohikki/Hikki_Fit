"use strict";

const FitExercises = (() => {
  const categories = ["Força", "Cardio", "Alongamento", "Mobilidade", "Postura", "Aquecimento"];
  const difficulties = ["Iniciante", "Intermediário", "Avançado"];
  const positions = ["Em pé", "Sentado", "Deitado"];
  const impacts = ["Baixo", "Moderado", "Alto"];
  const defaults = { category: "", difficulty: "", position: "", equipment: "", impact: "", jumps: false };
  const library = [
    ["Sentar e levantar", "Força", "Em pé", "Cadeira", "Coxas e glúteos", "Sente na borda de uma cadeira firme, apoie os pés e levante devagar. Controle a descida.", "reps", 8],
    ["Flexão na parede", "Força", "Em pé", "Parede", "Peito e braços", "Com as mãos na parede, dobre os braços aproximando o peito. Empurre a parede para voltar.", "reps", 8],
    ["Elevação de calcanhares", "Força", "Em pé", "Cadeira", "Panturrilhas", "Use o encosto para apoio. Suba os calcanhares e desça devagar.", "reps", 10],
    ["Ponte de quadril", "Força", "Deitado", "Colchonete", "Glúteos", "Deite de costas com joelhos dobrados. Eleve o quadril suavemente e retorne.", "reps", 8],
    ["Extensão de quadril em pé", "Força", "Em pé", "Cadeira", "Glúteos", "Com apoio firme, leve uma perna levemente para trás sem arquear a lombar. Volte devagar. A carga e a amplitude diferem da ponte.", "reps", 8],
    ["Extensão de joelho", "Força", "Sentado", "Cadeira", "Coxas", "Estenda um joelho até onde for confortável. Volte e alterne a perna.", "reps", 8],
    ["Marcha no lugar", "Cardio", "Em pé", "", "Pernas", "Marche em ritmo confortável. Mantenha os pés próximos ao chão.", "time", 30],
    ["Passos laterais", "Cardio", "Em pé", "", "Pernas", "Dê um passo para o lado, aproxime os pés e repita na direção oposta.", "time", 30],
    ["Toques à frente", "Cardio", "Em pé", "", "Pernas", "Toque o chão à frente alternando os pés, sem saltar.", "time", 30],
    ["Marcha sentada", "Cardio", "Sentado", "Cadeira", "Quadris", "Sentado com apoio, eleve um pé de cada vez sem inclinar o tronco.", "time", 30],
    ["Caminhada leve", "Cardio", "Em pé", "", "Pernas", "Caminhe em local desimpedido num ritmo que permita conversar.", "time", 60],
    ["Alongamento de panturrilha", "Alongamento", "Em pé", "Parede", "Panturrilhas", "Apoie as mãos na parede. Atrase um pé, mantendo o calcanhar apoiado. Alterne os lados.", "time", 20],
    ["Alongamento de antebraço", "Alongamento", "Sentado", "", "Antebraços", "Estenda um braço e mova a mão suavemente para baixo com a outra mão, sem forçar.", "time", 15],
    ["Alongamento de ombro", "Alongamento", "Em pé", "", "Ombros", "Leve um braço à frente do peito e apoie com a outra mão. Alterne.", "time", 15],
    ["Alongamento lateral", "Alongamento", "Sentado", "Cadeira", "Tronco", "Incline o tronco levemente para um lado com os pés apoiados. Retorne e alterne.", "time", 15],
    ["Joelho em direção ao peito", "Alongamento", "Deitado", "Colchonete", "Quadril", "De costas, aproxime um joelho com apoio das mãos atrás da coxa. Alterne.", "time", 15],
    ["Círculos de tornozelo", "Mobilidade", "Sentado", "Cadeira", "Tornozelos", "Eleve um pé e faça círculos pequenos nos dois sentidos. Alterne.", "reps", 8],
    ["Rotação suave de tronco", "Mobilidade", "Sentado", "Cadeira", "Tronco", "Gire o tronco lentamente para um lado com a bacia estável. Alterne.", "reps", 6],
    ["Balanço de quadril", "Mobilidade", "Deitado", "Colchonete", "Lombar e quadril", "De costas com pés apoiados, incline suavemente a bacia e volte à posição confortável.", "reps", 8],
    ["Abrir e fechar as mãos", "Mobilidade", "Sentado", "", "Mãos", "Abra os dedos e feche as mãos suavemente. Repita sem prender a respiração.", "reps", 10],
    ["Elevação alternada dos braços", "Mobilidade", "Em pé", "", "Ombros", "Eleve um braço até uma altura confortável. Desça e alterne.", "reps", 8],
    ["Ombros para trás", "Postura", "Sentado", "Cadeira", "Parte alta das costas", "Aproxime levemente as escápulas e relaxe. Evite elevar os ombros.", "reps", 8],
    ["Crescer sentado", "Postura", "Sentado", "Cadeira", "Tronco", "Com os pés apoiados, alongue a coluna confortavelmente enquanto respira normalmente.", "time", 20],
    ["Ajuste de queixo", "Postura", "Sentado", "", "Pescoço", "Leve o queixo delicadamente para trás, com o olhar horizontal. Relaxe.", "reps", 6],
    ["Extensão torácica leve", "Postura", "Sentado", "Cadeira", "Costas", "Com as mãos apoiadas nas coxas, eleve o peito levemente e retorne.", "reps", 6],
    ["Apoio na parede", "Postura", "Em pé", "Parede", "Tronco", "Apoie as costas confortavelmente na parede e respire sem forçar o alinhamento.", "time", 20],
    ["Círculos de ombros", "Aquecimento", "Em pé", "", "Ombros", "Faça círculos pequenos com os ombros. Alterne o sentido.", "reps", 8],
    ["Transferência de peso", "Aquecimento", "Em pé", "", "Pernas", "Com os pés confortavelmente afastados, transfira o peso de um lado ao outro.", "time", 20],
    ["Flexão leve dos joelhos", "Aquecimento", "Em pé", "Cadeira", "Pernas", "Com apoio se necessário, dobre levemente os joelhos e retorne.", "reps", 8],
    ["Passos para trás", "Aquecimento", "Em pé", "", "Pernas", "Toque um pé para trás, volte ao centro e alterne. Faça devagar.", "time", 20],
    ["Movimento alternado de braços", "Aquecimento", "Sentado", "Cadeira", "Ombros e braços", "Balance os braços alternadamente em amplitude confortável, com pés apoiados.", "time", 20]
  ].map(([name, category, position, equipment, muscles, description, type, amount]) => ({
    exercise: { id: "fit-catalog-" + name.toLowerCase().normalize("NFD").replace(/[^a-z ]/g, "").replaceAll(" ", "-"), name, description, type, sets: 2, reps: type === "reps" ? amount : null, duration: type === "time" ? amount : null },
    meta: { category, position, equipment, muscles, difficulty: "Iniciante", impact: "Baixo", jumps: false }
  }));

  $("exercises").querySelector('input[aria-label="Buscar exercício"]')?.remove();
  const q = Fit.inputField("Buscar exercício", "search", "");
  const cat = Fit.selectField("Categoria", [["", "Todas"], ...categories]);
  const difficult = Fit.selectField("Dificuldade", [["", "Todas"], ...difficulties]);
  const pos = Fit.selectField("Posição", [["", "Todas"], ...positions]);
  const impact = Fit.selectField("Impacto", [["", "Todos"], ...impacts]);
  const equipment = Fit.inputField("Equipamento", "search", "");
  const jumps = Fit.selectField("Saltos", [["", "Todos"], ["yes", "Com saltos"], ["no", "Sem saltos"]]);
  const mode = Fit.selectField("Biblioteca", [["mine", "Meus exercícios"], ["explore", "Explorar"], ["archive", "Arquivados"]], "mine");
  const filters = el("details");
  const prefs = Fit.field("Usar minhas preferências de exercício", el("input"));
  prefs.input.type = "checkbox";
  filters.append(el("summary", "Filtros"), cat.wrapper, difficult.wrapper, pos.wrapper, impact.wrapper, equipment.wrapper, jumps.wrapper, prefs.wrapper);

  $("addExerciseBtn").after(mode.wrapper, q.wrapper, filters);

  const fields = {
    motion: Fit.selectField("Padrão de movimento", ["", ...FitAlternatives.patterns]),
    goal: Fit.selectField("Objetivo", ["", ...FitAlternatives.goals]),
    category: Fit.selectField("Categoria", ["", ...categories]),
    difficulty: Fit.selectField("Dificuldade", ["", ...difficulties]),
    position: Fit.selectField("Posição", ["", ...positions]),
    impact: Fit.selectField("Impacto", ["", ...impacts]),
    equipment: Fit.inputField("Equipamentos", "text", "", { maxlength: 100 }),
    rest: Fit.inputField("Descanso entre séries (s)", "number", "", { min: 0, max: 3600 }),
    jumps: Fit.field("Inclui saltos", el("input"))
  };
  fields.jumps.input.type = "checkbox";
  const alternativeFields = [1, 2].map(index => Fit.selectField("Alternativa " + index, [""]));
  const groups = FitAlternatives.groups.map(name => {
    const field = Fit.field(name, el("input"));
    field.input.type = "checkbox";
    return [name, field];
  });
  const groupSelector = el("details");
  groupSelector.append(el("summary", "Grupos musculares"), ...groups.map(([, field]) => field.wrapper));
  const exerciseSubmit = exerciseForm.querySelector('button[type="submit"]');
  exerciseSubmit.before(...Object.values(fields).map(item => item.wrapper), groupSelector, ...alternativeFields.map(item => item.wrapper));

  const previousOpen = openExercise;
  openExercise = function (exercise) {
    const pending = previousOpen(exercise);
    exerciseSubmit.disabled = Boolean(exercise);
    if (exercise) {
      const request = mediaEditRequest;
      pending.then(loaded => {
        if (loaded && request === mediaEditRequest) exerciseSubmit.disabled = false;
      });
    }
    const config = exercise ? FitAlternatives.traits(exercise, Fit.config(exercise.id)) : defaults;
    for (const [name, field] of groups) field.input.checked = config.groups?.includes(name) || false;
    for (const [key, item] of Object.entries(fields)) {
      if (key === "jumps") item.input.checked = Boolean(config.jumps);
      else item.input.value = config[key] ?? "";
    }
    for (const [index, item] of alternativeFields.entries()) {
      item.input.replaceChildren(new Option("Sem alternativa", ""));
      for (const alternative of exercises.filter(item => item.id !== exercise?.id && !Fit.config(item.id).archived)) {
        item.input.append(new Option(alternative.name, alternative.id));
      }
      item.input.value = config.alternatives?.[index] ?? "";
    }
  };

  exerciseForm.onsubmit = async function (event) {
    event.preventDefault();
    if (exerciseSubmit.disabled) return;
    const id = editingExercise || crypto.randomUUID();
    const name = $("exerciseName").value.trim();
    const type = $("exerciseType").value;
    const sets = $("exerciseSets").valueAsNumber;
    const amount = $(type === "time" ? "exerciseDuration" : "exerciseReps").valueAsNumber;
    if (!name || !Number.isInteger(sets) || !Number.isInteger(amount) || amount < 1 || sets < 1) return;
    const exercise = { id, name, type, sets, description: $("exerciseDescription").value.trim(),
      duration: type === "time" ? amount : null, reps: type === "reps" ? amount : null };
    const config = Object.fromEntries(Object.entries(fields).map(([key, item]) => [key, item.input.value]));
    config.jumps = fields.jumps.input.checked;
    config.groups = groups.flatMap(([name, field]) => field.input.checked ? [name] : []);
    config.rest = config.rest === "" ? null : Number(config.rest);
    config.alternatives = [...new Set(alternativeFields.map(item => item.input.value).filter(Boolean))];
    const link = mediaLinkInput.value.trim();
    if (link && !validMediaUrl(link)) return toast("Confira o link da demonstração.");
    const selected = link ? { kind: "link", type: mediaLinkType.value, url: link } : mediaPending;
    const next = editingExercise ? exercises.map(item => item.id === id ? exercise : item) : [...exercises, exercise];
    exerciseSubmit.disabled = true;
    try {
      const media = selected ? { upsert: [[id, selected]] } : { delete: [id] };
      if (!await Fit.write(state => {
        state.exercise[id] = { ...Fit.config(id), ...config };
      }, { [KEYS.exercises]: next }, media)) return;
      exercises = next;
      exerciseDialog.close();
      renderExercises();
      renderWorkouts();
      renderHome();
      toast("Exercício salvo.");
    } finally {
      exerciseSubmit.disabled = false;
    }
  };

  function describe(item) {
    return item.type === "time" ? `${item.sets} × ${item.duration} s` : `${item.sets} × ${item.reps} rep.`;
  }

  function remove(item) {
    const affected = workouts.filter(workout => workout.exerciseIds.includes(item.id));
    const options = [["", "Remover dos treinos"], ...exercises.filter(e => e.id !== item.id && !Fit.config(e.id).archived).map(e => [e.id, e.name])];
    const substitute = Fit.selectField("Substituição", options);
    const explanation = affected.length ? affected.map(workout => workout.name).join(", ") : "Nenhum treino usa este exercício.";
    const review = el("div");
    let revisions = new Map();
    substitute.input.onchange = () => {
      const replacement = exercises.find(exercise => exercise.id === substitute.input.value);
      revisions = new Map();
      review.replaceChildren();
      if (!replacement) return;
      for (const workout of affected) {
        const relevant = el("fieldset");
        relevant.append(el("legend", workout.name));
        const positions = new Map();
        revisions.set(workout.id, positions);
        const saved = Fit.workout(workout.id).overrides || {};
        workout.exerciseIds.forEach((id, index) => {
          if (id !== item.id) return;
          const key = replacement.type === "time" ? "duration" : "reps";
          const previous = saved[index] || {};
          const typeMatches = item.type === replacement.type;
          const amount = Fit.inputField((key === "duration" ? "Duração (s)" : "Repetições") + " · posição " + (index + 1),
            "number", typeMatches ? previous[key] ?? replacement[key] : replacement[key], { required: "", min: 1, max: key === "duration" ? 86400 : 10000 });
          const sets = Fit.inputField("Séries · posição " + (index + 1), "number", previous.sets ?? replacement.sets, { required: "", min: 1, max: 100 });
          const rest = Fit.inputField("Descanso entre séries (s) · posição " + (index + 1), "number", previous.rest ?? Fit.config(replacement.id).rest,
            { min: 0, max: 3600, placeholder: "Padrão" });
          positions.set(index, { [key]: amount.input, sets: sets.input, rest: rest.input });
          relevant.append(sets.wrapper, amount.wrapper, rest.wrapper);
        });
        review.append(relevant);
      }
    };
    const form = el("form");
    const submit = el("button", "Confirmar exclusão", "danger-btn");
    submit.type = "submit";
    form.append(substitute.wrapper, review, submit);
    const modal = Fit.dialog("Excluir exercício", el("p", explanation), form);
    form.onsubmit = async event => {
      event.preventDefault();
      if (!confirm("Confirma excluir este exercício da biblioteca? O histórico será preservado.")) return;
      const replacement = exercises.find(exercise => exercise.id === substitute.input.value);
      const next = exercises.filter(e => e.id !== item.id);
      const nextWorkouts = workouts.map(workout => ({
        ...workout, exerciseIds: workout.exerciseIds.flatMap(id => id === item.id ? replacement ? [replacement.id] : [] : [id])
      }));
      submit.disabled = true;
      try {
        if (!await Fit.write(state => {
          for (const workout of affected) {
            const meta = Fit.workout(workout.id);
            const overrides = workout.exerciseIds.flatMap((id, index) => {
              if (id !== item.id) return [meta.overrides?.[index] || {}];
              if (!replacement) return [];
              const controls = revisions.get(workout.id).get(index);
              return [Object.fromEntries(Object.entries(controls).filter(([, input]) => input.value !== "")
                .map(([key, input]) => [key, input.valueAsNumber]))];
            });
            state.workouts[workout.id] = { ...meta, overrides };
          }
          delete state.exercise[item.id];
          for (const config of Object.values(state.exercise)) {
            if (config.alternatives) config.alternatives = config.alternatives.filter(id => id !== item.id);
          }
        }, { [KEYS.exercises]: next, [KEYS.workouts]: nextWorkouts })) return;
        exercises = next;
        workouts = nextWorkouts;
        modal.close();
        renderExercises();
        renderWorkouts();
        renderHome();
        window.FitNotifications?.sync();
      } finally {
        submit.disabled = false;
      }
    };
  }

  function menu(item, metadata, explored) {
    const modal = Fit.dialog(item.name, el("p", describe(item)), el("p", item.description || "Sem instruções cadastradas"));
    if (metadata.muscles) modal.append(el("p", "Músculos: " + metadata.muscles));
    if (explored) {
      modal.append(button("Adicionar à biblioteca", "primary-btn", async () => {
        const exercise = { ...item, id: crypto.randomUUID() };
        const next = [...exercises, exercise];
        if (!await Fit.write(state => { state.exercise[exercise.id] = FitAlternatives.traits(item, metadata); }, { [KEYS.exercises]: next })) return;
        exercises = next;
        mode.input.value = "mine";
        q.input.value = "";
        modal.close();
        renderExercises();
        openExercise(exercise);
      }));
      return;
    }
    getExerciseMedia(item.id).then(media => {
      if (!media || !modal.open) return;
      const url = getMediaSource(media);
      const preview = createMediaElement(media, url);
      preview.classList.add("fit-media");
      modal.append(preview);
      if (media.kind === "file") modal.addEventListener("close", () => URL.revokeObjectURL(url), { once: true });
    }).catch(() => toast("Não foi possível abrir a demonstração."));
    modal.append(Fit.actions(
      button("Editar", "primary-btn", () => { modal.close(); openExercise(item); }),
      button(metadata.archived ? "Reativar" : "Arquivar", "secondary-btn", () => {
        if (!metadata.archived && !confirm("Arquivar? Os treinos existentes continuarão usando o exercício.")) return;
        if (!Fit.update(state => { state.exercise[item.id] = { ...metadata, archived: !metadata.archived }; })) return;
        modal.close();
        renderExercises();
      }),
      button("Excluir", "danger-btn", () => { modal.close(); void remove(item); })
    ));
  }

  const keyMetadata = meta => [meta.category, meta.position, meta.equipment, meta.difficulty, meta.impact].filter(Boolean);

  function matches(item, meta) {
    const normalized = value => value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const activePreference = prefs.input.checked ? Fit.state.profile.preferences?.trim() || "" : "";
    const lookup = normalized([item.name, ...keyMetadata(meta)].join(" "));
    return normalized(item.name).includes(normalized(q.input.value.trim())) &&
      (!activePreference || normalized(activePreference).split(/[, ]+/).every(term => lookup.includes(term))) &&
      (!cat.input.value || cat.input.value === meta.category) &&
      (!difficult.input.value || difficult.input.value === meta.difficulty) &&
      (!pos.input.value || pos.input.value === meta.position) &&
      (!impact.input.value || impact.input.value === meta.impact) &&
      normalized(meta.equipment || "").includes(normalized(equipment.input.value.trim())) &&
      (!jumps.input.value || (jumps.input.value === "yes") === Boolean(meta.jumps));
  }

  renderExercises = function () {
    const explored = mode.input.value === "explore";
    const records = explored ? library : exercises
      .map(exercise => ({ exercise, meta: Fit.config(exercise.id) }))
      .filter(item => Boolean(item.meta.archived) === (mode.input.value === "archive"));
    const visible = records.filter(({ exercise, meta }) => matches(exercise, meta));
    $("exerciseCount").textContent = `${visible.length} exercício(s)`;
    const list = $("exerciseList");
    list.replaceChildren(...visible.map(({ exercise, meta }) => {
      const card = el("article", "", "exercise-card fit-card-row");
      const description = el("div");
      description.append(el("h3", exercise.name), el("p", [meta.category, describe(exercise)].filter(Boolean).join(" · "), "muted"));
      card.append(description, button("Opções", "secondary-btn", () => menu(exercise, meta, explored)));
      return card;
    }));
    if (!visible.length) list.append(el("p", "Nenhum exercício corresponde à seleção.", "empty-state"));
  };

  for (const item of [mode, q, cat, difficult, pos, impact, equipment, jumps, prefs]) item.input.addEventListener("input", renderExercises);
  return { describe, catalog: () => library.map(({ exercise, meta }) => ({ exercise, config: meta, catalog: true })) };
})();
