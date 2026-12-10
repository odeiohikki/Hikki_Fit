"use strict";

const FitBackup = (() => {
  const sizeLimit = 90 * 1024 * 1024;
  const type = "Hikki Fit backup";
  const saltLength = 16;
  const nonceLength = 12;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const nativeFs = () => window.Capacitor?.Plugins?.Filesystem;

  function encode(bytes) {
    const parts = [];
    for (let start = 0; start < bytes.length; start += 16384) {
      parts.push(String.fromCharCode(...bytes.subarray(start, start + 16384)));
    }
    return btoa(parts.join(""));
  }

  function decode(value) {
    if (typeof value !== "string") throw Error("Campo criptográfico inválido");
    return Uint8Array.from(atob(value), char => char.charCodeAt(0));
  }

  async function digest(value) {
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(JSON.stringify(value)))),
      byte => byte.toString(16).padStart(2, "0")).join("");
  }

  async function derive(password, salt) {
    const input = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 }, input,
      { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }

  async function encrypt(payload, password) {
    const salt = crypto.getRandomValues(new Uint8Array(saltLength));
    const nonce = crypto.getRandomValues(new Uint8Array(nonceLength));
    const key = await derive(password, salt);
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: encoder.encode(type + " 3") },
      key, encoder.encode(JSON.stringify(payload)));
    return { format: type, version: 3, protected: true, salt: encode(salt), nonce: encode(nonce), ciphertext: encode(new Uint8Array(cipher)) };
  }

  async function decrypt(envelope, password) {
    const salt = decode(envelope.salt);
    const nonce = decode(envelope.nonce);
    if (salt.length !== saltLength || nonce.length !== nonceLength) throw Error("Formato de proteção inválido");
    try {
      const key = await derive(password, salt);
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, additionalData: encoder.encode(type + " 3") },
        key, decode(envelope.ciphertext));
      return JSON.parse(decoder.decode(plain));
    } catch (_) {
      throw Error("Senha incorreta ou arquivo corrompido");
    }
  }

  function password(title) {
    return new Promise(resolve => {
      const input = Fit.inputField("Senha", "password", "", { autocomplete: "off" });
      const modal = Fit.dialog(title, input.wrapper);
      modal.addEventListener("close", () => resolve(null), { once: true });
      modal.append(button("Continuar", "primary-btn", () => {
        if (!input.input.value) return;
        resolve(input.input.value);
        modal.close();
      }));
    });
  }

  async function snapshot() {
    const payload = {
      ...makeBackup(), version: 3,
      media: await window.HikkiBackupCodec.read(),
      journey: window.hikkiJourney.export(),
      state: Fit.state
    };
    return { ...payload, checksum: await digest(payload) };
  }

  function log(mode) {
    const log = loadArray("hikki_fit_backup_history");
    return save("hikki_fit_backup_history", [...log, { mode, date: new Date().toISOString() }].slice(-20));
  }

  async function exportFull(share = false, protect = false) {
    const secret = protect ? await password("Proteger backup com senha") : null;
    if (protect && !secret) return;
    if (secret && secret.length < 8) {
      toast("Use ao menos oito caracteres.");
      return;
    }
    try {
      const snapshotValue = await snapshot();
      const output = secret ? await encrypt(snapshotValue, secret) : snapshotValue;
      const content = JSON.stringify(output);
      if (new Blob([content]).size > sizeLimit) throw Error("Backup excede 90 MiB");
      const name = `hikki-fit-backup-v3-${dateKey(new Date())}.json`;
      if (window.hikkiNativeExport) await window.hikkiNativeExport(output, share, name);
      else Fit.download(name, content);
      save("hikki_fit_last_export", Date.now());
      log(share ? "Compartilhamento" : "Exportação");
      window.FitNotifications?.backup();
      toast("Backup preparado.");
    } catch (error) {
      toast(error.message || "Falha ao exportar o backup.");
    }
  }

  function validState(state) {
    if (state?.version !== 3 || !state.settings || !state.exercise || !state.workouts || !state.profile || !Array.isArray(state.home) ||
      !Array.isArray(state.routines) || !state.routines.length || !state.routines.some(item => item.id === state.activeRoutine) ||
      !state.routines.every(item => typeof item.name === "string" && Array.isArray(item.restDays)) ||
      !Array.isArray(state.profile.favorites) ||
      !(Object.hasOwn(FitModel.themes, state.settings.theme) || state.settings.theme === "Sistema") ||
      !Number.isInteger(state.settings.rest) || state.settings.rest < 0 || state.settings.rest > 3600 ||
      !["required", "flexible", "manual"].includes(state.settings.mode)) return false;
    const active = state.session;
    return !active || (
      Array.isArray(active.items) && active.items[active.index]?.id && Number.isInteger(active.series)
      && Number.isFinite(active.startMs) && active.progress && active.performed && Array.isArray(active.skips)
    );
  }

  async function read(file) {
    if (file.size > sizeLimit) throw Error("Backup excede 90 MiB");
    let backup = JSON.parse(await file.text());
    if (backup?.format === type && backup.version === 3 && backup.protected === true) {
      const secret = await password("Abrir backup protegido");
      if (!secret) return null;
      backup = await decrypt(backup, secret);
    }
    if (backup?.version === 3) {
      const { checksum, ...payload } = backup;
      if (checksum !== await digest(payload) || !validState(backup.state)) throw Error("Backup v3 inválido");
      if (!window.HikkiBackupCodec.validate({ ...backup, version: 2 })) throw Error("Dados ou mídias inválidos");
    } else if (backup?.version === 2) {
      if (!window.HikkiBackupCodec.validate(backup)) throw Error("Backup v2 inválido");
    } else if (!validateBackup(backup)) {
      throw Error("Backup incompatível");
    }
    // Decode before any state is modified and keep v1 behavior for omitted media.
    const media = backup.version === 1 ? null : backup.media.map(item => {
      if (item.kind === "link") return [item.id, { kind: "link", type: item.type, url: item.url }];
      const blob = window.HikkiBackupCodec.decode(item.content);
      if (blob.size > MEDIA_MAX_SIZE) throw Error("Mídia excede 30 MiB");
      return [item.id, { kind: "file", name: item.name, mime: blob.type, blob }];
    });
    return { backup, media };
  }

  async function localCopy(name, mode) {
    const value = await snapshot();
    const content = JSON.stringify(value);
    if (new Blob([content]).size > sizeLimit) throw Error("Sem espaço de backup suficiente");
    const fs = nativeFs();
    if (fs) {
      await fs.writeFile({ path: name, data: content, directory: "DATA", encoding: "utf8" });
    } else if (mode === "automático") {
      return;
    }
    log(mode === "automático" ? "Cópia automática local" : "Cópia pré-restauração");
  }

  async function restore({ backup, media }) {
    const next = Object.fromEntries(["exercises", "workouts", "history", "reminders", "theme"]
      .map(key => [KEYS[key], JSON.stringify(backup.data[key])]));
    if (backup.journey) next[window.hikkiJourney.key] = JSON.stringify(window.hikkiJourney.normalize(backup.journey));
    next[FitModel.key] = backup.state ? JSON.stringify(backup.state) : null;
    next[KEYS.reminderSent] = null;
    next[KEYS.reminderDismissed] = null;
    next.hikki_native_reminder_config = null;
    await AndroidRestore.restore(next, media);
    log(`Restauração v${backup.version}`);
    location.reload();
  }

  async function preview(value, validateOnly = false) {
    if (!value) return;
    const { backup } = value;
    const lines = [
      el("p", `Formato v${backup.version} · ${backup.data.exercises.length} exercícios · ${backup.data.workouts.length} treinos`),
      el("p", `${backup.data.history.length} registros · ${backup.media?.length || 0} demonstrações`)
    ];
    const modal = Fit.dialog(validateOnly ? "Backup validado" : "Conferir backup", ...lines);
    if (validateOnly) return;
    const submit = button("Substituir pelos dados do backup", "danger-btn", async () => {
      if (!confirm("Restaurar este backup? O aplicativo será reaberto.")) return;
      submit.disabled = true;
      try {
        await localCopy("hikki-pre-restore.json", "antes");
        await restore(value);
      } catch (error) {
        if (error instanceof AggregateError) {
          location.reload();
          return;
        }
        toast(error.message || "O backup não foi restaurado.");
      } finally {
        submit.disabled = false;
      }
    });
    modal.append(submit);
  }

  const fileInput = $("backupFile");
  let validateOnly = false;
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    try {
      await preview(await read(file), validateOnly);
    } catch (error) {
      toast(error.message || "Arquivo inválido");
    }
  };
  $("exportBackup").onclick = () => void exportFull();
  $("importBackup").onclick = () => { validateOnly = false; fileInput.click(); };
  const legacyShare = $("exportBackup").nextElementSibling;
  if (legacyShare?.textContent === "Compartilhar backup") legacyShare.onclick = () => void exportFull(true);

  async function recoverLocal(name) {
    try {
      const fs = nativeFs();
      if (!fs) throw Error("Cópia local disponível no Android");
      const file = await fs.readFile({ path: name, directory: "DATA", encoding: "utf8" });
      await preview(await read(new Blob([file.data])));
    } catch (error) {
      toast(error.message || "Nenhuma cópia local encontrada.");
    }
  }

  function validateFile() {
    validateOnly = true;
    fileInput.click();
  }

  async function automatic() {
    if (!Fit.state.settings.autoBackup || !nativeFs()) return;
    const last = load("hikki_fit_last_auto_backup", 0);
    if (Date.now() - last < 86400000) return;
    try {
      await localCopy("hikki-automatic.json", "automático");
      save("hikki_fit_last_auto_backup", Date.now());
    } catch (_) {
      toast("Não foi possível salvar a cópia local automática.");
    }
  }

  return { exportFull, recoverLocal, validateFile, automatic };
})();
