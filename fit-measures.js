"use strict";

const FitMeasures = (() => {
  const kinds = ["Peso (kg)", "Cintura (cm)", "Quadril (cm)", "Braço (cm)", "Peito (cm)", "Coxa (cm)"];
  const weight = kinds[0];
  const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
  const dateLabel = date => date.split("-").reverse().join("/");
  const unit = kind => kind === weight ? "kg" : "cm";
  const page = el("section", "", "page fit-measures");
  page.id = "measures";
  const progressPage = el("section", "", "page");
  progressPage.id = "evolution";
  document.querySelector("main").append(progressPage, page);

  function values() {
    return window.hikkiJourney.export().measurements;
  }

  const ordered = kind => values().map((item, index) => ({ ...item, index }))
    .filter(item => item.kind === kind)
    .sort((a, b) => b.date.localeCompare(a.date) || b.index - a.index);

  function chart(items, kind) {
    const orderedByDate = [...items].reverse();
    const points = FitModel.measurePoints(orderedByDate);
    const ns = "http://www.w3.org/2000/svg";
    function node(tag, attributes, content) {
      const item = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
      if (content !== undefined) item.textContent = content;
      return item;
    }
    const svg = node("svg", { viewBox: "0 0 320 150", role: "img", "aria-label": "Gráfico de evolução de " + kind, class: "fit-measure-chart" });
    for (const y of [25, 70, 115]) svg.append(node("line", { x1: 49, y1: y, x2: 305, y2: y, stroke: "var(--border)" }));
    svg.append(node("text", { x: 0, y: 30 }, number.format(points.high)),
      node("text", { x: 0, y: 119 }, number.format(points.low)),
      node("polyline", { points: points.coordinates.map(point => point.join(",")).join(" "), fill: "none", stroke: "var(--accent)", "stroke-width": 3 }));
    for (const [index, [x, y]] of points.coordinates.entries()) {
      const circle = node("circle", { cx: x, cy: y, r: 4, fill: "var(--accent)" });
      const item = orderedByDate[index];
      circle.append(node("title", {}, dateLabel(item.date) + " · " + number.format(item.value) + " " + unit(kind)));
      svg.append(circle);
    }
    svg.append(node("text", { x: 48, y: 145 }, dateLabel(orderedByDate[0].date)), node("text", {
      x: 305, y: 145, "text-anchor": "end"
    }, dateLabel(orderedByDate.at(-1).date)));
    return svg;
  }

  let selected = weight;
  let period = "all";
  let end = "", start = "";
  function edit(item) {
    const kind = Fit.selectField("Medição", kinds, item?.kind || selected);
    const date = Fit.inputField("Data", "date", item?.date || dateKey(new Date()), { required: "", max: dateKey(new Date()) });
    const amount = Fit.inputField("Valor", "number", item?.value, { required: "", min: "0.01", max: "1000", step: "0.01" });
    const form = el("form");
    const submit = el("button", "Salvar medição", "primary-btn");
    submit.type = "submit";
    form.append(kind.wrapper, date.wrapper, amount.wrapper, submit);
    const modal = Fit.dialog(item ? "Editar medição" : "Registrar medição", form);
    form.onsubmit = event => {
      event.preventDefault();
      const next = values().slice();
      const record = { date: date.input.value, kind: kind.input.value, value: amount.input.valueAsNumber };
      if (!Number.isFinite(record.value) || record.value <= 0 || !record.date) return;
      if (item) next[item.index] = record;
      else {
        if (next.length >= 10000) return toast("Limite de armazenamento de medições atingido.");
        next.push(record);
      }
      if (window.hikkiJourney.apply({ measurements: next })) {
        selected = record.kind;
        modal.close();
        render();
      }
    };
  }

  function render() {
    const lastWeight = ordered(weight)[0];
    const header = el("div", "", "fit-section-heading");
    header.append(el("h2", "Peso e medidas"), button("Voltar", "secondary-btn", evolution));
    const latest = el("article", "", "card fit-weight");
    latest.append(el("p", "Último peso", "muted"), el("strong", lastWeight ? number.format(lastWeight.value) + " kg" : "Sem registro"));
    if (lastWeight) latest.append(el("p", dateLabel(lastWeight.date), "muted"));
    const types = Fit.selectField("Acompanhar", kinds, selected);
    types.input.onchange = () => { selected = types.input.value; render(); page.querySelector('[aria-label="Acompanhar"]').focus(); };
    const range = Fit.selectField("Período", [["all", "Todo o histórico"], ["30", "Últimos 30 dias"], ["90", "Últimos 90 dias"],
      ["365", "Últimos 365 dias"], ["custom", "Intervalo personalizado"]], period);
    const filters = el("div", "", "fit-measure-filters");
    filters.append(types.wrapper, range.wrapper);
    range.input.onchange = () => {
      period = range.input.value;
      render();
      page.querySelector('[aria-label="Período"]').focus();
    };
    let from = "", through = "";
    if (period === "custom") {
      from = start;
      through = end;
      for (const [key, field] of [["start", Fit.inputField("Data inicial", "date", start, end ? { max: end } : {})],
        ["end", Fit.inputField("Data final", "date", end, start ? { min: start } : {})]]) {
        filters.append(field.wrapper);
        field.input.onchange = () => {
          if (!field.input.checkValidity()) return field.input.reportValidity();
          if (key === "start") start = field.input.value;
          else end = field.input.value;
          render();
          page.querySelector('[aria-label="' + (key === "start" ? "Data inicial" : "Data final") + '"]').focus();
        };
      }
    } else if (period !== "all") {
      const today = new Date();
      through = dateKey(today);
      today.setDate(today.getDate() - (Number(period) - 1));
      from = dateKey(today);
    }
    const items = ordered(selected).filter(item => (!from || item.date >= from) && (!through || item.date <= through));
    const section = el("section", "", "card");
    section.append(el("h3", "Evolução"));
    if (items.length > 1) section.append(chart(items, selected));
    else section.append(el("p", items.length ? "Registre outra medição para ver a evolução." : "Nenhuma medição deste tipo no período selecionado.", "muted"));
    const historyList = el("section");
    historyList.append(el("h3", "Histórico"));
    for (const item of items) {
      const row = el("article", "", "card fit-card-row");
      const text = el("div");
      text.append(el("h3", number.format(item.value) + " " + unit(item.kind)), el("p", dateLabel(item.date), "muted"));
      row.append(text, Fit.actions(button("Editar", "secondary-btn", () => edit(item)), button("Excluir", "text-btn", () => {
        if (!confirm("Excluir esta medição?")) return;
        if (window.hikkiJourney.apply({ measurements: values().filter((_, index) => index !== item.index) })) render();
      })));
      historyList.append(row);
    }
    page.replaceChildren(header, latest, Fit.actions(button("Registrar medição", "primary-btn", () => edit())), filters, section, historyList);
  }

  function evolution() {
    const progress = calcularNivel();
    progressPage.replaceChildren(el("h2", "Minha evolução"), el("p", `Nível ${progress.nivel} · ${progress.xpTotal} XP`, "muted"),
      button("Peso e medidas", "secondary-btn fit-setting", open),
      button("Calendário e histórico", "secondary-btn fit-setting", () => showPage("history")),
      button("Voltar ao perfil", "text-btn", () => showPage("profile")));
    showPage("evolution");
  }

  function open() {
    render();
    showPage("measures");
  }

  return { open, evolution };
})();
