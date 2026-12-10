"use strict";

const FitAlternatives = (() => {
  const groups = ["Glúteos", "Coxas", "Panturrilhas", "Peito", "Braços", "Costas", "Ombros", "Tronco", "Quadris", "Pernas", "Pescoço", "Mãos", "Tornozelos"];
  const patterns = ["Extensão de quadril", "Agachar / levantar", "Empurrar", "Elevar calcanhares", "Extensão de joelho",
    "Marchar", "Passo lateral", "Passo à frente", "Passo para trás", "Inclinação", "Rotação de tronco",
    "Mobilizar articulação", "Elevar braços", "Retração escapular", "Alinhamento postural", "Respiração"];
  const goals = ["Força", "Resistência", "Flexibilidade", "Mobilidade", "Postura", "Aquecimento"];
  const levels = ["Iniciante", "Intermediário", "Avançado"];
  const impactLevels = ["Baixo", "Moderado", "Alto"];
  const curated = {
    "Sentar e levantar": [1, ["Coxas", "Glúteos"]],
    "Flexão na parede": [2, ["Peito", "Braços"]],
    "Elevação de calcanhares": [3, ["Panturrilhas"]],
    "Ponte de quadril": [0, ["Glúteos"]],
    "Extensão de quadril em pé": [0, ["Glúteos"]],
    "Extensão de joelho": [4, ["Coxas"]],
    "Marcha no lugar": [5, ["Pernas", "Quadris"]],
    "Passos laterais": [6, ["Pernas"]],
    "Toques à frente": [7, ["Pernas"]],
    "Marcha sentada": [5, ["Pernas", "Quadris"]],
    "Caminhada leve": [5, ["Pernas"]],
    "Alongamento de panturrilha": [3, ["Panturrilhas"]],
    "Alongamento de antebraço": [11, ["Braços"]],
    "Alongamento de ombro": [12, ["Ombros"]],
    "Alongamento lateral": [9, ["Tronco"]],
    "Joelho em direção ao peito": [11, ["Quadris"]],
    "Círculos de tornozelo": [11, ["Tornozelos"]],
    "Rotação suave de tronco": [10, ["Tronco"]],
    "Balanço de quadril": [11, ["Quadris"]],
    "Abrir e fechar as mãos": [11, ["Mãos"]],
    "Elevação alternada dos braços": [12, ["Ombros"]],
    "Ombros para trás": [13, ["Costas", "Ombros"]],
    "Crescer sentado": [14, ["Tronco"]],
    "Ajuste de queixo": [14, ["Pescoço"]],
    "Extensão torácica leve": [14, ["Costas"]],
    "Apoio na parede": [14, ["Tronco"]],
    "Círculos de ombros": [11, ["Ombros"]],
    "Transferência de peso": [6, ["Pernas"]],
    "Flexão leve dos joelhos": [1, ["Pernas"]],
    "Passos para trás": [8, ["Pernas"]],
    "Movimento alternado de braços": [12, ["Ombros", "Braços"]]
  };
  const fold = value => String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();
  const aliases = new Map([
    ["elevação de quadril", "Ponte de quadril"],
    ["elevação de quadril deitado", "Ponte de quadril"],
    ["ponte de glúteos", "Ponte de quadril"],
    ["sentar e levantar da cadeira", "Sentar e levantar"],
    ["elevação de panturrilhas", "Elevação de calcanhares"],
    ["elevação de calcanhar", "Elevação de calcanhares"],
    ["marcha parada", "Marcha no lugar"]
  ].map(([source, target]) => [fold(source), target]));
  const categories = ["Força", "Cardio", "Alongamento", "Mobilidade", "Postura", "Aquecimento"];

  function traits(exercise, meta = {}) {
    const alias = aliases.get(fold(exercise.name));
    const name = alias || exercise.name;
    const known = Object.hasOwn(curated, name) ? curated[name] : null;
    const standard = name === "Ponte de quadril"
      ? { position: "Deitado", category: "Força", equipment: "Colchonete", difficulty: "Iniciante", impact: "Baixo", jumps: false }
      : name === "Marcha no lugar" && alias
        ? { position: "Em pé", category: "Cardio", equipment: "", difficulty: "Iniciante", impact: "Baixo", jumps: false }
        : {};
    const result = { ...standard, ...Object.fromEntries(Object.entries(meta).filter(([key, value]) => (value !== "" || key === "equipment") && value !== null)) };
    result.motion = result.motion || (known ? patterns[known[0]] : "");
    result.groups = result.groups?.length ? result.groups : known?.[1] || [];
    result.goal = result.goal || goals[categories.indexOf(result.category)] || "";
    return result;
  }

  function eligible(info, preferences) {
    const limits = preferences || {};
    if (limits.positions?.length && (!info.position || limits.positions.includes(info.position))) return false;
    if (limits.noJumps && info.jumps !== false) return false;
    if (limits.impact && (impactLevels.indexOf(info.impact) < 0 || impactLevels.indexOf(info.impact) > impactLevels.indexOf(limits.impact))) return false;
    if (limits.difficulty && (levels.indexOf(info.difficulty) < 0 || levels.indexOf(info.difficulty) > levels.indexOf(limits.difficulty))) return false;
    if (limits.equipment !== undefined && limits.equipment !== null) {
      if (typeof info.equipment !== "string") return false;
      const needed = fold(info.equipment).split(/[,;/]/).map(part => part.trim()).filter(Boolean);
      if (needed.some(part => !limits.equipment.map(fold).includes(part))) return false;
    }
    return true;
  }

  function suggest(source, metadata, entries, preferences = {}) {
    const origin = traits(source, metadata);
    const linked = new Set(metadata.alternatives || []);
    return entries.flatMap(({ exercise, config, catalog }) => {
      if (exercise.id === source.id || config.archived || fold(exercise.name) === fold(source.name)) return [];
      const candidate = traits(exercise, config);
      if (!eligible(candidate, preferences)) return [];
      const matching = candidate.groups.filter(group => origin.groups.includes(group));
      const shared = Boolean(origin.motion && origin.goal && origin.motion === candidate.motion && origin.goal === candidate.goal && matching.length);
      const incompatible = (origin.motion && candidate.motion && origin.motion !== candidate.motion)
        || (origin.goal && candidate.goal && origin.goal !== candidate.goal)
        || (origin.groups.length && candidate.groups.length && !matching.length);
      if (incompatible || (!shared && !linked.has(exercise.id))) return [];
      if (!linked.has(exercise.id) && levels.indexOf(origin.difficulty) >= 0
        && levels.indexOf(candidate.difficulty) > levels.indexOf(origin.difficulty)) return [];
      const rank = (linked.has(exercise.id) ? 100 : 0) + (shared ? 30 : 0) + matching.length * 3
        + (origin.position === candidate.position ? 2 : 0) + (origin.equipment === candidate.equipment ? 2 : 0);
      return [{ exercise, candidate, catalog, rank, linked: linked.has(exercise.id), shared, matching }];
    }).sort((a, b) => b.rank - a.rank || a.exercise.name.localeCompare(b.exercise.name, "pt-BR"));
  }

  return { groups, patterns, goals, levels, impactLevels, traits, eligible, suggest };
})();
if (typeof module !== "undefined") module.exports = FitAlternatives;
