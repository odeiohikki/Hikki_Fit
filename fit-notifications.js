"use strict";

window.FitNotifications = (() => {
  const plugins = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
  const plugin = plugins?.LocalNotifications;
  const trainingAlarm = (deadline, body = "") => plugins?.HikkiBackup?.setTrainingAlarm({
    deadline, rest: body.startsWith("Descanso"), sound: Fit.state.settings.sound, vibration: Fit.state.settings.vibration
  });
  let timerQueue = Promise.resolve();

  function setTimer(deadline, body) {
    timerQueue = timerQueue.catch(() => {}).then(async () => {
      await trainingAlarm(deadline, body);
    }).catch(error => console.error("Alarme da sessão:", error));
    return timerQueue;
  }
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

  async function channel(id, name, sound, vibration) {
    await plugin.createChannel({ id, name, vibration, ...(sound ? { sound: "default" } : {}),
      importance: sound ? 4 : 2, visibility: -1 });
  }

  function payload(kind, id, body, channelId) {
    return { id, title: "Hikki Fit", body, channelId, smallIcon: "ic_notification_" + kind };
  }

  let workoutQueue = Promise.resolve();
  function sync() {
    workoutQueue = workoutQueue.catch(() => {}).then(async () => {
      if (!plugins?.HikkiBackup) return;
      const rules = FitModel.reminderPlan(workouts, Fit.state, reminders, dateKey(new Date()));
      await plugins.HikkiBackup.setupWorkoutReminders({ rules });
    }).catch(error => console.error("Lembretes de rotina:", error));
    return workoutQueue;
  }

  async function checkWorkoutAction() {
    if (!plugins?.HikkiBackup) return;
    try {
      const action = await plugins.HikkiBackup.workoutReminderStatus();
      if (action.posted && action.posted !== load("hikki_last_native_workout_post", 0)) {
        save("hikki_last_native_workout_post", action.posted);
        record("Publicada pelo Android", [{ id: 92000 }]);
      }
      if (!action.start) return;
      if (FitTraining.live()) FitTraining.resume();
      else {
        const today = Fit.visibleWorkouts().filter(item => FitRoutine.scheduled(item, new Date()) && !Fit.workout(item.id).optional);
        if (today.length === 1) startWorkout(today[0].id);
        else showPage("home");
      }
    } catch (error) {
      console.error("Ação de lembrete:", error);
    }
  }

  function scheduleTimer(time, body) {
    return setTimer(time, body);
  }

  function cancelTimer() {
    return setTimer(0);
  }

  async function consumeTimer(deadline) {
    await timerQueue;
    try {
      const reply = await plugins?.HikkiBackup?.trainingAlarmStatus({ deadline });
      return reply?.delivered === true;
    } catch (_) {
      return false;
    }
  }

  function testTimer() {
    return run(async () => {
      const id = "hikki_timer_test";
      await channel(id, "Teste de cronômetro", false, false);
      await plugin.schedule({ notifications: [payload("timer", 94101, "Teste de cronômetro", id)] });
    });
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
    // Remove plugin alarms left by RC.1 before installing the native planner.
    void (async () => {
      try {
        await plugin.cancel({ notifications: [...weeklyIds, { id: 92050 }, { id: 94100 }] });
        await plugin.removeDeliveredNotifications({ notifications: [{ id: 94100 }] });
      } catch (error) {
        console.error("Limpeza de alarmes anteriores:", error);
      }
      await sync();
      await checkWorkoutAction();
    })();
    void cancelTimer();
    plugin.addListener("localNotificationReceived", item => record("Recebida com app ativo", [item]));
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) { void sync(); void checkWorkoutAction(); }
    });
    window.addEventListener("focus", () => { void checkWorkoutAction(); });
  }

  return { sync, scheduleTimer, cancelTimer, consumeTimer, testTimer, alert, backup, history: () => loadArray(recordsKey) };
})();
