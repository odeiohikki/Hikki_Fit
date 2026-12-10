"use strict";

const Fit = (() => {
  let state = FitModel.migrate(localStorage);

  function update(transform) {
    const next = structuredClone(state);
    transform(next);
    if (!save(FitModel.key, next)) return false;
    state = next;
    return true;
  }

  let writing = false;
  async function write(transform, values, media = null) {
    if (writing) return false;
    const next = structuredClone(state);
    transform(next);
    const metadata = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]));
    writing = true;
    document.querySelector(".app").inert = true;
    try {
      await AndroidRestore.restore({ ...metadata, [FitModel.key]: JSON.stringify(next) }, media);
      await AndroidRestore.recover();
      state = next;
      return true;
    } catch (error) {
      if (error instanceof AggregateError) {
        location.reload();
        return false;
      }
      console.error(error);
      toast("Não foi possível salvar as alterações.");
      return false;
    } finally {
      writing = false;
      document.querySelector(".app").inert = false;
    }
  }

  function selectField(label, options, selected = "") {
    const select = el("select");
    for (const item of options) {
      const [value, name] = Array.isArray(item) ? item : [item, item];
      const option = el("option", name);
      option.value = value;
      select.append(option);
    }
    select.value = selected;
    return field(label, select);
  }

  function field(label, input) {
    input.setAttribute("aria-label", label);
    const wrapper = el("label", "", "fit-field");
    wrapper.append(el("span", label), input);
    return { wrapper, input };
  }

  function inputField(label, type, value, attributes = {}) {
    const input = el("input");
    input.type = type;
    input.value = value ?? "";
    for (const [key, val] of Object.entries(attributes)) input.setAttribute(key, val);
    return field(label, input);
  }

  function dialog(title, ...content) {
    const modal = el("dialog", "", "fit-dialog");
    const top = el("div", "", "dialog-header");
    top.append(el("h2", title), button("Fechar", "secondary-btn", () => modal.close()));
    modal.append(top, ...content);
    modal.addEventListener("close", () => modal.remove(), { once: true });
    document.body.append(modal);
    modal.showModal();
    return modal;
  }

  function actions(...elements) {
    const row = el("div", "", "fit-actions");
    row.append(...elements);
    return row;
  }

  function download(name, content, mime = "application/json") {
    if (window.hikkiNativeSaveText) {
      return window.hikkiNativeSaveText(name, content).catch(() => toast("Salvamento não concluído."));
    }
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const link = el("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  return {
    get state() { return state; }, update, write, selectField, inputField, field, dialog, actions, download,
    config: id => Object.hasOwn(state.exercise, id) ? state.exercise[id] : {},
    workout: id => FitModel.workoutMeta(state, id),
    active: () => state.routines.find(routine => routine.id === state.activeRoutine),
    visibleWorkouts: () => workouts.filter(item => FitModel.workoutMeta(state, item.id).routine === state.activeRoutine
      && !FitModel.workoutMeta(state, item.id).archived)
  };
})();
