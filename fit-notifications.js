"use strict";

window.FitNotifications = (() => {
  const plugin = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins.LocalNotifications : null;
  const common = "hikki_reminders_high_v1";
  const weeklyIds = Array.from({ length: 7 }, (_, index) => ({ id: 92000 + index }));
  const recordsKey = "hikki_fit_notification_history";
  let queue = Promise.resolve();

  function run(task) {
    queue = queue.catch(() => {}).then(async () => {
      if (!plugin || (await plugin.checkPermissions()).display !== "granted") return;
      await task();
    }).catch(error => {
      console.error(error);
      toast("Não foi possível sincronizar as notificações.");
    });
    return queue;
  }

  function record(status, items) {
    save(recordsKey, [...loadArray(recordsKey), ...items.map(item => ({ status, id: item.id, date: new Date().toISOString() }))].slice(-35));
  }

  function quiet(time) {
    const { silentStart: start, silentEnd: end } = Fit.state.settings;
    if (!start || !end || start === end) return false;
    return start < end ? time >= start && time < end : time >= start || time < end;
  }

  async function channel(id, name, sound, vibration) {
    await plugin.createChannel({ id, name, vibration, ...(sound ? { sound: "default" } : {}),
      importance: sound ? 4 : 2, visibility: -1 });
  }

  function payload(kind, id, body, channelId) {
    return { id, title: "Hikki Fit", body, channelId, smallIcon: "ic_notification_" + kind };
  }

  async function sync() {
    return run(async () => {
      const workouts = Fit.visibleWorkouts();
      const dailyTimes = Fit.state.settings.reminderTimes || {};
      const wanted = weeklyIds.flatMap(({ id }, day) => {
        const time = dailyTimes[day] || reminders.time;
        if (!reminders.enabled || !reminders.days.includes(day) || quiet(time) ||
          !workouts.some(item => item.days.includes(day) && !Fit.workout(item.id).optional)) return [];
        const [hour, minute] = time.split(":").map(Number);
        return [{
          ...payload("workout", id, "É hora do treino planejado.", common),
          actionTypeId: "hikki_workout", schedule: { on: { weekday: day + 1, hour, minute }, allowWhileIdle: true }
        }];
      });
      const signature = JSON.stringify(wanted);
      const pending = (await plugin.getPending()).notifications.filter(item => weeklyIds.some(x => x.id === item.id));
      if (localStorage.getItem("hikki_fit_weekly_signature") === signature && pending.length === wanted.length
        && wanted.every(item => pending.some(entry => entry.id === item.id))) return;
      await channel(common, "Lembretes de treino", true, true);
      await plugin.registerActionTypes({ types: [{ id: "hikki_workout", actions: [
        { id: "start", title: "Iniciar treino", foreground: true },
        { id: "snooze", title: "Adiar 15 min", foreground: true }
      ] }] });
      await plugin.cancel({ notifications: weeklyIds });
      if (wanted.length) {
        await plugin.schedule({ notifications: wanted });
        record("Agendada", wanted);
      }
      localStorage.setItem("hikki_fit_weekly_signature", signature);
    });
  }

  function timerChannel() {
    const { sound, vibration } = Fit.state.settings;
    return "hikki_timer_" + Number(sound) + Number(vibration);
  }

  function scheduleTimer(time, body) {
    return run(async () => {
      const id = timerChannel();
      await channel(id, "Temporizadores", Fit.state.settings.sound, Fit.state.settings.vibration);
      await plugin.cancel({ notifications: [{ id: 94100 }] });
      if (time > Date.now()) {
        await plugin.schedule({ notifications: [{
          ...payload("timer", 94100, body, id), schedule: { at: new Date(time), allowWhileIdle: true }
        }] });
      }
    });
  }

  function cancelTimer() {
    return run(() => plugin.cancel({ notifications: [{ id: 94100 }] }));
  }

  function alert(kind, body) {
    return run(async () => {
      const id = "hikki_" + kind;
      await channel(id, kind === "trophy" ? "Conquistas" : "Backups", false, false);
      await plugin.schedule({ notifications: [payload(kind, kind === "trophy" ? 94200 : 94300, body, id)] });
    });
  }

  function backup() {
    return run(async () => {
      await plugin.cancel({ notifications: [{ id: 94301 }] });
      if (!Fit.state.settings.backupReminder) return;
      const last = load("hikki_fit_last_export", Number(localStorage.getItem("hikki_last_backup") || 0));
      const target = Math.max(Date.now() + 1000, last + 30 * 86400000);
      await channel("hikki_backup", "Segurança dos dados", false, false);
      await plugin.schedule({ notifications: [{
        ...payload("backup", 94301, "Guarde uma cópia dos seus dados de treino.", "hikki_backup"),
        schedule: { at: new Date(target), allowWhileIdle: true }
      }] });
    });
  }

  if (plugin) {
    plugin.addListener("localNotificationReceived", item => record("Recebida com app ativo", [item]));
    plugin.addListener("localNotificationActionPerformed", ({ actionId, notification }) => {
      record("Aberta", [notification]);
      if (actionId === "start") {
        if (FitTraining.live()) FitTraining.resume();
        else {
          const today = Fit.visibleWorkouts().filter(item => FitRoutine.scheduled(item, new Date()) && !Fit.workout(item.id).optional);
          if (today.length === 1) startWorkout(today[0].id);
          else showPage("home");
        }
      }
      if (actionId === "snooze") {
        void run(async () => {
          const at = new Date(Date.now() + 900000);
          const time = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
          if (quiet(time)) return toast("O horário silencioso inclui os próximos 15 minutos.");
          await plugin.schedule({ notifications: [{
            ...payload("workout", 92050, "Lembrete adiado de treino.", common), actionTypeId: "hikki_workout",
            schedule: { at, allowWhileIdle: true }
          }] });
        });
      }
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) void sync(); });
    void sync();
  }

  return { sync, scheduleTimer, cancelTimer, alert, backup, history: () => loadArray(recordsKey) };
})();
