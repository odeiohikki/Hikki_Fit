"use strict";

(async () => {
  const screen = document.getElementById("android-recovery");
  const app = document.querySelector(".app");
  try {
    await AndroidRestore.recover();
    FitModel.migrate(localStorage);
    for (const source of ["script.js", "media.js", "final.js", "journey.js", "native.js", "fit-ui.js", "fit-alternatives.js", "fit-exercises.js", "fit-routines.js", "fit-training.js", "fit-packages.js", "fit-backup.js", "fit-notifications.js", "fit-measures.js", "fit-pages.js"]) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = source;
        script.onload = resolve;
        script.onerror = () => reject(new Error("Falha ao carregar " + source));
        document.head.append(script);
      });
    }
    app.inert = false;
    screen.remove();
  } catch (error) {
    console.error(error);
    app.inert = true;
    screen.textContent = "Não foi possível abrir os dados. Reinicie o aplicativo para tentar recuperar a restauração.";
  }
})();
