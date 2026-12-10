"use strict";

(() => {
  const profile = $("profile");
  const home = $("home");
  const title = home.querySelector("h2");
  const today = $("todayTitle").closest(".card");
  const stats = home.querySelector(".stats");
  const tips = [...home.children].find(item => item.textContent.includes("Dica do dia"));
  const mascot = [...home.children].find(item => item.textContent.includes("Universo Hikki"));
  const weekly = el("section", "", "card");
  const evolution = el("section", "", "fit-evolution");
  evolution.append(el("h3", "Minha evolução"), stats);
  evolution.append(button("Calendário e histórico", "text-btn", () => showPage("history")));
  const initial = [
    ...home.children
  ].filter(item => ![title, today, stats, tips, mascot].includes(item));
  for (const item of initial) if (item.id !== "reminderBanner") item.remove();
  $("reminderBanner").hidden = true;
  const blocks = { today, week: weekly, evolution, universe: mascot, tips };
  const blockLabels = {
    today: "Treino de hoje", week: "Semana", evolution: "Evolução", universe: "Universo Hikki", tips: "Dica do dia"
  };

  renderHome = function () {
    const date = new Date();
    const hour = date.getHours();
    title.textContent = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
    const scheduled = Fit.visibleWorkouts().filter(item => FitRoutine.scheduled(item, date));
    const rested = Fit.active().restDays.includes(date.getDay());
    $("todayTitle").textContent = scheduled.length ? "Seus treinos" : rested ? "Descanso planejado" : "Sem treino planejado";
    $("todayDescription").textContent = scheduled.length ? Fit.active().name :
      rested ? "A semana também tem espaço para recuperação." : "Comece pela rotina quando estiver pronto.";
    const saved = FitTraining.live();
    const buttons = $("todayButtons");
    buttons.replaceChildren();
    if (saved) buttons.append(button("Retomar " + saved.name, "primary-btn", FitTraining.resume));
    for (const workout of scheduled) {
      const meta = Fit.workout(workout.id);
      const completed = history.some(item => item.workoutId === workout.id && !item.partial && dateKey(new Date(item.completedAt)) === dateKey(date));
      buttons.append(button(workout.name + (completed ? " · Concluído" : meta.optional ? " · Opcional" : ""),
        "primary-btn", () => startWorkout(workout.id)));
    }
    if (scheduled.length) buttons.append(button("Adaptar ao ritmo de hoje", "text-btn", () => {
      const dialog = Fit.dialog("Como você está hoje?", el("p", "Se estiver com dor, considere descansar. Uma sessão mais curta usa menos séries e uma duração menor nesta sessão."));
      dialog.append(button("Descansar hoje", "secondary-btn", () => dialog.close()));
      for (const workout of scheduled) dialog.append(button("Versão breve · " + workout.name, "secondary-btn", () => {
        dialog.close();
        startWorkout(workout.id, true);
      }));
    }));
    weekly.replaceChildren(el("h3", "Esta semana"), FitRoutine.week(date.getDay(), FitRoutine.selectDay));
    for (const block of Object.values(blocks).filter(Boolean)) {
      block.hidden = true;
      if (!block.isConnected) home.append(block);
    }
    for (const key of Fit.state.home) {
      const block = blocks[key];
      if (!block || (key === "tips" && !Fit.state.settings.tips)) continue;
      block.hidden = false;
      home.append(block);
    }
    if (saved && !Fit.state.home.includes("today")) {
      today.hidden = false;
      home.insertBefore(today, title.nextSibling);
    }
    if (mascot && Fit.state.profile.mascot) {
      const name = mascot.querySelector(".fit-mascot-name") || el("p", "", "fit-mascot-name");
      name.textContent = Fit.state.profile.mascot;
      mascot.querySelector("h3").after(name);
    }
    if (mascot) {
      mascot.dataset.scenario = Fit.state.profile.scenario || "lunar";
      mascot.dataset.accessory = Fit.state.profile.accessory || "";
    }
    renderStats();
  };

  const settings = el("section", "", "page");
  settings.id = "settings";
  settings.append(el("h2", "Configurações"));
  document.querySelector("main").append(settings);
  $("themeBtn").textContent = "⚙";
  $("themeBtn").setAttribute("aria-label", "Configurações");
  $("themeBtn").onclick = () => showPage("settings");
  const nativeAboutButton = [...profile.querySelectorAll("button")].find(item => item.textContent === "Sobre o aplicativo");
  const nativeAbout = nativeAboutButton?.closest("section");
  const legacyDev = $("developerMenu");
  const remindersCard = $("saveReminder").closest(".card");
  const backupCard = $("exportBackup").closest(".card");
  const settingsCommands = el("div", "", "fit-settings-list");
  settings.append(settingsCommands);
  if (legacyDev) settings.append(legacyDev);
  function setting(name, open) {
    settingsCommands.append(button(name, "secondary-btn fit-setting", open));
  }

  function place(node, heading, ...extra) {
    const modal = Fit.dialog(heading);
    modal.append(node, ...extra);
    modal.addEventListener("close", () => {
      parking.append(node);
    }, { once: true });
    return modal;
  }

  const scheme = matchMedia("(prefers-color-scheme: light)");
  function themeNow() {
    const name = Fit.state.settings.theme === "Sistema" ? scheme.matches ? "Aurora Light" : "Lunar" : Fit.state.settings.theme;
    const [background, surface, accent] = FitModel.themes[name] || FitModel.themes.Lunar;
    document.body.classList.toggle("light", name === "Aurora Light");
    document.body.classList.toggle("fit-reduced-motion", Fit.state.settings.reducedMotion);
    for (const [key, value] of Object.entries({ bg: background, surface, accent })) document.body.style.setProperty("--" + key, value);
    document.documentElement.style.colorScheme = name === "Aurora Light" ? "light" : "dark";
  }
  scheme.addEventListener("change", themeNow);

  function prefs(title, descriptors, after) {
    const inputs = descriptors.map(([key, label, kind, options]) => {
      const current = Fit.state.settings[key];
      if (kind === "select") return [key, kind, Fit.selectField(label, options, String(current))];
      if (kind === "boolean") {
        const item = Fit.field(label, el("input"));
        item.input.type = "checkbox";
        item.input.checked = current ?? ["levelMotion", "rewardMotion"].includes(key);
        return [key, kind, item];
      }
      return [key, kind, Fit.inputField(label, kind, current, options)];
    });
    const form = el("form");
    const saveButton = el("button", "Salvar preferências", "primary-btn");
    saveButton.type = "submit";
    form.append(...inputs.map(([, , item]) => item.wrapper), saveButton);
    const modal = Fit.dialog(title, form);
    form.onsubmit = event => {
      event.preventDefault();
      const updated = Object.fromEntries(inputs.map(([key, kind, { input }]) => [key,
        kind === "boolean" ? input.checked : kind === "number" ? input.valueAsNumber : input.value]));
      if (Object.values(updated).some(value => typeof value === "number" && !Number.isFinite(value))) return;
      if (Fit.update(state => Object.assign(state.settings, updated))) {
        if (updated.theme) {
          theme = updated.theme === "Aurora Light" || (updated.theme === "Sistema" && scheme.matches) ? "light" : "dark";
          save(KEYS.theme, theme);
        }
        after?.();
        modal.close();
      }
    };
  }

  setting("Aparência", () => prefs("Aparência", [
    ["theme", "Tema", "select", [...Object.keys(FitModel.themes), "Sistema"]],
    ["reducedMotion", "Reduzir animações", "boolean"],
    ["levelMotion", "Animar subida de nível", "boolean"],
    ["rewardMotion", "Animar novas conquistas", "boolean"]
  ], themeNow));

  setting("Tela inicial", () => {
    const chosen = [...Fit.state.home];
    const list = el("div");
    const repaint = () => {
      list.replaceChildren(...[...chosen, ...Object.keys(blockLabels).filter(key => !chosen.includes(key))].map(key => {
        const active = chosen.includes(key);
        const card = el("article", "", "card");
        card.append(el("h3", blockLabels[key]), Fit.actions(
          button(active ? "Ocultar" : "Mostrar", "secondary-btn", () => {
            if (active) chosen.splice(chosen.indexOf(key), 1);
            else chosen.push(key);
            repaint();
          }),
          ...(!active || chosen.indexOf(key) === 0 ? [] : [button("Subir", "text-btn", () => {
            const index = chosen.indexOf(key);
            [chosen[index - 1], chosen[index]] = [chosen[index], chosen[index - 1]];
            repaint();
          })])
        ));
        return card;
      }));
    };
    const modal = Fit.dialog("Tela inicial", list, button("Salvar", "primary-btn", () => {
      if (Fit.update(state => { state.home = chosen; })) {
        renderHome();
        modal.close();
      }
    }));
    repaint();
  });

  setting("Preferências de treino", () => prefs("Preferências de treino", [
    ["rest", "Descanso padrão (s)", "number", { required: "", min: 0, max: 3600, list: "fit-rest-presets" }],
    ["mode", "Modo de descanso", "select", [["required", "Obrigatório"], ["flexible", "Flexível"], ["manual", "Manual"]]],
    ["awake", "Manter tela ligada", "boolean"], ["autoTimer", "Iniciar cronômetro após descanso", "boolean"],
    ["confirmSkip", "Confirmar ao pular", "boolean"]
  ]));
  const datalist = el("datalist");
  datalist.id = "fit-rest-presets";
  for (const value of [15, 30, 45, 60]) datalist.append(new Option(value, value));
  document.body.append(datalist);

  setting("Notificações e lembretes", () => {
    const fields = DAYS.map((name, index) => Fit.inputField(name, "time", Fit.state.settings.reminderTimes[index]));
    const silentStart = Fit.inputField("Início do horário silencioso", "time", Fit.state.settings.silentStart);
    const silentEnd = Fit.inputField("Fim do horário silencioso", "time", Fit.state.settings.silentEnd);
    const custom = el("details");
    custom.append(el("summary", "Horários por dia e silêncio"), ...fields.map(item => item.wrapper), silentStart.wrapper, silentEnd.wrapper,
      button("Salvar horários", "primary-btn", () => {
        if (Fit.update(state => {
          state.settings.reminderTimes = Object.fromEntries(fields.flatMap(({ input }, index) => input.value ? [[index, input.value]] : []));
          state.settings.silentStart = silentStart.input.value;
          state.settings.silentEnd = silentEnd.input.value;
        })) {
          void window.FitNotifications.sync();
          toast("Horários salvos.");
        }
      }));
    renderReminderSettings();
    place(remindersCard, "Notificações e lembretes", custom,
      el("p", "A entrega depende da permissão e das restrições do Android. Parada forçada interrompe os alertas.", "muted"),
      button("Histórico de alertas", "secondary-btn", () => {
        const events = window.FitNotifications.history();
        Fit.dialog("Histórico de alertas", ...(events.length ? events.reverse().map(item =>
          el("p", new Date(item.date).toLocaleString("pt-BR") + " · " + item.status)) : [el("p", "Sem eventos registrados.")]));
      }));
  });

  setting("Sons e vibração", () => prefs("Sons e vibração", [["sound", "Aviso sonoro", "boolean"], ["vibration", "Vibrar ao terminar", "boolean"]]));
  setting("Privacidade e segurança", () => Fit.dialog("Privacidade e segurança",
    el("p", "Exercícios, histórico e dados do perfil são armazenados neste aparelho. Mídias abertas por link podem acessar serviços externos."),
    button("Backup protegido por senha", "secondary-btn", () => void FitBackup.exportFull(false, true)),
    button("Preferências de exposição", "secondary-btn", () => prefs("Exposição de dados", [["hideMeasures", "Ocultar o atalho de medidas", "boolean"]], profileMenu))
  ));

  setting("Backup e restauração", () => place(backupCard, "Backup e restauração",
    Fit.actions(button("Exportar com senha", "secondary-btn", () => void FitBackup.exportFull(false, true)),
      button("Validar arquivo", "secondary-btn", FitBackup.validateFile)),
    button("Preferências de backup", "secondary-btn", () => prefs("Preferências de backup", [
      ["backupReminder", "Lembrar a cada 30 dias", "boolean"], ["autoBackup", "Cópia automática local ao abrir", "boolean"]
    ], () => { void FitBackup.automatic(); void window.FitNotifications.backup(); })),
    button("Cópia anterior à restauração", "secondary-btn", () => void FitBackup.recoverLocal("hikki-pre-restore.json")),
    button("Cópia automática local", "secondary-btn", () => void FitBackup.recoverLocal("hikki-automatic.json")),
    button("Histórico de backups", "secondary-btn", () => {
      Fit.dialog("Histórico de backups", ...loadArray("hikki_fit_backup_history").reverse().map(item =>
        el("p", new Date(item.date).toLocaleString("pt-BR") + " · " + item.mode)));
    })
  ));

  const isExport = name => /^hikki-fit-(?:backup-v[23]-\d{4}-\d{2}-\d{2}\.json|relatorio\.(?:txt|json)|diagnostico\.json)$/.test(name)
    || name === "exercicios.hikkifit";
  setting("Armazenamento", async () => {
    const modal = Fit.dialog("Armazenamento", el("p", "Calculando armazenamento local…"));
    try {
      const db = await openMediaDatabase();
      const media = await new Promise((resolve, reject) => {
        const tx = db.transaction(MEDIA_STORE, "readonly");
        const request = tx.objectStore(MEDIA_STORE).getAll();
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      }).finally(() => db.close());
      const bytes = Object.keys(localStorage).reduce((total, key) => total + new Blob([localStorage.getItem(key)]).size, 0);
      const localMedia = media.reduce((total, item) => total + (item?.blob?.size || 0), 0);
      modal.querySelector("p").textContent = `Dados e preferências: ${(bytes / 1024).toFixed(1)} KiB · Mídias: ${(localMedia / 1048576).toFixed(2)} MiB`;
      const storage = window.Capacitor?.Plugins?.Filesystem;
      if (storage) {
        const fileSize = async (directory, filter) => {
          const { files } = await storage.readdir({ path: "", directory });
          return files.filter(item => filter(item.name)).reduce((total, item) => total + (item.size || 0), 0);
        };
        try {
          const copies = await fileSize("DATA", name => ["hikki-pre-restore.json", "hikki-automatic.json"].includes(name));
          const cache = await fileSize("CACHE", isExport);
          modal.append(el("p", `Cópias privadas: ${(copies / 1048576).toFixed(2)} MiB · Cache de exportações: ${(cache / 1048576).toFixed(2)} MiB`));
        } catch (_) {
          modal.append(el("p", "O Android não informou o tamanho dos arquivos privados.", "muted"));
        }
      }
      modal.append(button("Gerenciar mídias na biblioteca", "secondary-btn", () => { modal.close(); showPage("exercises"); }),
        button("Limpar cache de exportações", "secondary-btn", async () => {
          const fs = window.Capacitor?.Plugins?.Filesystem;
          if (!fs) return toast("Cache nativo indisponível neste ambiente.");
          const { files } = await fs.readdir({ path: "", directory: "CACHE" });
          await Promise.all(files.filter(item => isExport(item.name))
            .map(item => fs.deleteFile({ path: item.name, directory: "CACHE" })));
          toast("Cache de exportações limpo.");
        }));
    } catch (error) {
      modal.querySelector("p").textContent = "Não foi possível calcular o armazenamento.";
    }
  });

  setting("Sobre", () => nativeAboutButton ? nativeAboutButton.click() :
    Fit.dialog("Sobre o Hikki Fit", el("p", "3.0.0-rc.2 · Hikki Studio"), el("p", "Seu treino, seu ritmo.")));
  nativeAbout?.remove();
  remindersCard.remove();
  backupCard.remove();

  const identity = [...profile.querySelectorAll(".journey-card")].find(item => item.textContent.includes("Minha identidade"));
  const achievements = $("hikkiAchievements")?.closest(".card");
  const profileLinks = el("div", "", "fit-settings-list");
  profile.append(profileLinks);
  const identityTools = [...(identity?.querySelectorAll("button") || [])].filter(item => /Central de coleções|Molduras e personalização/.test(item.textContent));
  function evolutionGallery() {
    const levels = [1, 5, 10, 20, 35];
    const level = calcularNivel().nivel;
    const grid = el("div", "", "stats");
    for (const [index, svg] of window.hikkiJourney.stages().entries()) {
      const card = el("article", "", "card");
      card.append(el("h3", "Nível " + levels[index]));
      if (level >= levels[index]) {
        const illustration = el("div");
        illustration.innerHTML = svg; // Catalog art bundled with the app.
        card.append(illustration);
      } else card.append(el("p", "Bloqueado", "muted"));
      grid.append(card);
    }
    Fit.dialog("Evoluções do mascote", grid);
  }
  function exerciseLimits() {
    const current = Fit.state.profile.limits || {};
    const fields = ["Em pé", "Sentado", "Deitado"].map(position => {
      const field = Fit.field("Evitar: " + position, el("input"));
      field.input.type = "checkbox";
      field.input.checked = current.positions?.includes(position) || false;
      return [position, field];
    });
    const jumps = Fit.field("Evitar saltos", el("input"));
    jumps.input.type = "checkbox";
    jumps.input.checked = Boolean(current.noJumps);
    const impact = Fit.selectField("Impacto máximo", [["", "Sem filtro"], ...FitAlternatives.impactLevels], current.impact || "");
    const level = Fit.selectField("Dificuldade máxima", [["", "Sem filtro"], ...FitAlternatives.levels], current.difficulty || "");
    const restriction = Fit.field("Filtrar por equipamentos disponíveis", el("input"));
    restriction.input.type = "checkbox";
    restriction.input.checked = Array.isArray(current.equipment);
    const available = Fit.inputField("Equipamentos disponíveis (separe por vírgulas)", "text", current.equipment?.join(", "), { maxlength: 250 });
    const modal = Fit.dialog("Limites para substituições", ...fields.map(([, field]) => field.wrapper),
      jumps.wrapper, impact.wrapper, level.wrapper, restriction.wrapper, available.wrapper);
    modal.append(button("Salvar limites", "primary-btn", () => {
      if (Fit.update(state => {
        state.profile.limits = {
          positions: fields.flatMap(([name, field]) => field.input.checked ? [name] : []),
          noJumps: jumps.input.checked, impact: impact.input.value, difficulty: level.input.value,
          equipment: restriction.input.checked ? available.input.value.split(",").map(term => term.trim()).filter(Boolean) : null
        };
      })) modal.close();
    }));
  }

  function profileMenu() {
    profileLinks.replaceChildren();
    if (identity) profileLinks.append(button("Minha identidade", "secondary-btn fit-setting", () => {
      const preferences = Fit.inputField("Preferências de exercício", "text", Fit.state.profile.preferences || "", { maxlength: 150 });
      place(identity, "Minha identidade", preferences.wrapper, button("Salvar preferências de exercício", "secondary-btn", () => {
        if (Fit.update(state => { state.profile.preferences = preferences.input.value.trim(); })) toast("Preferências salvas.");
      }));
    }));
    for (const item of identityTools) profileLinks.append(button(item.textContent, "secondary-btn fit-setting", () => item.click()));
    profileLinks.append(button("Minha evolução", "secondary-btn fit-setting", FitMeasures.evolution));
    if (!Fit.state.settings.hideMeasures) profileLinks.append(button("Peso e medidas", "secondary-btn fit-setting", FitMeasures.open));
    profileLinks.append(button("Limites para substituições", "secondary-btn fit-setting", exerciseLimits));
    if (achievements) profileLinks.append(button("Conquistas", "secondary-btn fit-setting", () => place(achievements, "Conquistas")));
    profileLinks.append(button("Universo Hikki", "secondary-btn fit-setting", () => {
      if (!mascot) return;
      const name = Fit.inputField("Nome do mascote", "text", Fit.state.profile.mascot, { maxlength: 40 });
      const scenario = Fit.selectField("Cenário", [["lunar", "Lunar"], ["forest", "Floresta"], ["ocean", "Oceano"]], Fit.state.profile.scenario || "lunar");
      const accessory = Fit.selectField("Acessório", [["", "Sem acessório"], ["★", "Estrela"], ["☾", "Lua"]], Fit.state.profile.accessory || "");
      const previousParent = mascot.parentElement;
      mascot.hidden = false;
      const modal = Fit.dialog("Universo Hikki", mascot, name.wrapper, scenario.wrapper, accessory.wrapper);
      modal.append(button("Ver evoluções", "secondary-btn", evolutionGallery));
      modal.append(button("Salvar personalização", "primary-btn", () => {
        if (Fit.update(state => {
          state.profile.mascot = name.input.value.trim();
          state.profile.scenario = scenario.input.value;
          state.profile.accessory = accessory.input.value;
        })) modal.close();
      }));
      modal.addEventListener("close", () => {
        previousParent?.append(mascot);
        mascot.dataset.accessory = Fit.state.profile.accessory || "";
        renderHome();
      }, { once: true });
    }));
    profileLinks.append(button("Conjuntos favoritos", "secondary-btn fit-setting", () => {
      const picks = el("div");
      const label = Fit.inputField("Nome do conjunto", "text", "", { maxlength: 40 });
      const draw = () => picks.replaceChildren(...Fit.state.profile.favorites.map((favorite, index) => Fit.actions(
        button(favorite.name, "secondary-btn", () => { window.hikkiJourney.apply(favorite.values); toast("Conjunto aplicado."); }),
        button("Remover", "text-btn", () => {
          if (Fit.update(state => { state.profile.favorites.splice(index, 1); })) draw();
        })
      )));
      const saveCurrent = button("Salvar aparência atual", "primary-btn", () => {
        const name = label.input.value.trim();
        if (!name) return;
        const { title, shell, frame, banner, color, insignia } = window.hikkiJourney.export();
        if (Fit.update(state => { state.profile.favorites.push({ name, values: { title, shell, frame, banner, color, insignia } }); })) draw();
      });
      Fit.dialog("Conjuntos favoritos", label.wrapper, saveCurrent, picks);
      draw();
    }));
    profileLinks.append(button("Relatório de evolução", "secondary-btn fit-setting", () => {
      const progress = calcularNivel();
      const report = { treinos: history.length, nivel: progress.nivel, xp: progress.xpTotal, historico: history };
      Fit.dialog("Relatório de evolução", button("Exportar JSON", "secondary-btn", () => Fit.download("hikki-fit-relatorio.json", JSON.stringify(report, null, 2))),
        button("Exportar TXT", "secondary-btn", () => Fit.download("hikki-fit-relatorio.txt",
          [`Treinos: ${report.treinos} · XP: ${report.xp} · Nível: ${report.nivel}`,
            ...history.map(item => `${item.completedAt.slice(0, 10)}  ${item.name} · ${formatTime(item.durationSeconds)}`)].join("\n"), "text/plain")));
    }));
  }
  identity?.remove();
  achievements?.remove();
  profileMenu();

  if (legacyDev) {
    legacyDev.append(button("Simular treino", "secondary-btn", () => {
      let sets = 0;
      const progress = el("p", "0 de 3 séries de teste");
      const advance = button("Concluir série simulada", "primary-btn", () => {
        sets++;
        progress.textContent = sets + " de 3 séries de teste";
        advance.disabled = sets >= 3;
      });
      Fit.dialog("Treino simulado", progress, advance);
    }), button("Simular Universo Hikki", "secondary-btn", () => {
      const stages = window.hikkiJourney.stages();
      const selector = Fit.selectField("Evolução simulada", stages.map((_, i) => [String(i), "Estágio " + (i + 1)]), "0");
      const preview = el("div");
      const show = () => { preview.innerHTML = stages[Number(selector.input.value)]; };
      selector.input.onchange = show;
      show();
      Fit.dialog("Universo Hikki simulado", selector.wrapper, preview);
    }), button("Validar arquivo de backup", "secondary-btn", FitBackup.validateFile),
      button("Testar ícone de cronômetro", "secondary-btn", () => void window.FitNotifications.testTimer()),
      button("Testar ícone de conquista", "secondary-btn", () => void window.FitNotifications.alert("trophy", "Teste de conquista")),
      button("Testar ícone de backup", "secondary-btn", () => void window.FitNotifications.alert("backup", "Teste de backup")),
      button("Exportar diagnóstico", "secondary-btn", () => Fit.download("hikki-fit-diagnostico.json", JSON.stringify({
        version: "3.0.0-rc.2", schema: Fit.state.version, support: { indexedDB: !!window.indexedDB, crypto: !!window.crypto?.subtle }
      }))));
  }

  // Keep dynamically rendered legacy controls attached, even when their new page is closed.
  const parking = el("div");
  parking.hidden = true;
  parking.append(...[remindersCard, backupCard, nativeAbout, identity, achievements].filter(Boolean));
  document.body.append(parking);
  themeNow();
  renderHome();
  renderExercises();
  renderWorkouts();
  void FitBackup.automatic();
  void window.FitNotifications.backup();
})();
