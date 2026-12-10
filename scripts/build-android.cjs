const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..'), out=path.join(root,'www');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out);
for(const name of ['index.html','style.css','script.js','media.js','final.js','icon.svg','native.js','journey.js','android-restore.js','android-start.js','fit-model.js','fit-ui.js','fit-exercises.js','fit-routines.js','fit-training.js','fit-pages.js','fit-notifications.js','fit-packages.js','fit-backup.js','fit-measures.js','fit-alternatives.js','fit.css'])fs.copyFileSync(path.join(root,name),path.join(out,name));
let html=fs.readFileSync(path.join(out,'index.html'),'utf8');
const scripts = ['script.js', 'media.js', 'final.js', 'push.js'];
for (const script of scripts) {
  const tag = '<script src="' + script + '" defer></script>';
  if (!html.includes(tag)) throw Error('Script Android ausente: ' + script);
  html = html.replace(tag, '');
}
if (!html.includes('<div class="app">')) throw Error('Contêiner Android ausente');
html = html.replace(/<link[^>]+rel="manifest"[^>]*>/, '')
  .replace('</head>', '<link rel="stylesheet" href="fit.css"><script src="fit-model.js" defer></script><script src="android-restore.js" defer></script><script src="android-start.js" defer></script></head>')
  .replace('<div class="app">', '<p id="android-recovery" role="status">Abrindo dados…</p><div class="app" inert>');
fs.writeFileSync(path.join(out,'index.html'),html);
let final=fs.readFileSync(path.join(out,'final.js'),'utf8');
// Preserve backup format; use native share for exporting JSON.
final=final.replace('function downloadJson(value){','async function downloadJson(value, share=false){\n    if(window.hikkiNativeExport) return window.hikkiNativeExport(value, share);');
final=final.replace('downloadJson(backup);','await downloadJson(backup);');
final=final.replace('$id("exportBackup").onclick=async()=>{','async function exportBackup(share=false){')
.replace('await downloadJson(backup);','if(new Blob([JSON.stringify(backup)]).size>90*1024*1024) throw Error("Backup excede 90 MB"); await downloadJson(backup,share);')
.replace('  function decodeDataUrl(value){','  $id("exportBackup").onclick=()=>exportBackup(false);\n  const shareButton=document.createElement("button");shareButton.className="secondary-btn wide";shareButton.textContent="Compartilhar backup";shareButton.onclick=()=>exportBackup(true);$id("exportBackup").after(shareButton);\n  function decodeDataUrl(value){')
.replace('card.after(installCard);','if(!window.Capacitor?.isNativePlatform?.())card.after(installCard);')
.replace('if("serviceWorker" in navigator','if(!window.Capacitor?.isNativePlatform?.() && "serviceWorker" in navigator');

final = final.replace("  function validV2(backup){", "  window.HikkiBackupCodec = { read: readAllMedia, decode: decodeDataUrl, validate: validV2 };\n  function validV2(backup){");

const legacyMediaWriter = final.indexOf('  function writeMediaBatch(entries){');
const importHandler = final.indexOf('  const originalBackupImport', legacyMediaWriter);
if (legacyMediaWriter === -1 || importHandler === -1) throw Error('Importação Android ausente');
final = final.slice(0, legacyMediaWriter) + final.slice(importHandler);

const restoreStart = final.indexOf('    const keys=[KEYS.exercises,KEYS.workouts,KEYS.history,KEYS.reminders,KEYS.theme];');
const restoreEnd = final.indexOf('  // Instalação PWA', restoreStart);
if (restoreStart === -1 || restoreEnd === -1) throw Error('Restauração Android ausente');
final = final.slice(0, restoreStart) + `    try {
      const decoded = backup.media.map(media => {
        if (media.kind === "link") return [media.id, {kind:"link", url:media.url, type:media.type}];
        const blob = decodeDataUrl(media.content);
        if (blob.size > MEDIA_MAX_SIZE) throw Error("Mídia excede 30 MB");
        return [media.id, {kind:"file", name:media.name, mime:blob.type, blob}];
      });
      const next = Object.fromEntries(["exercises", "workouts", "history", "reminders", "theme"].map(key => [
        KEYS[key], JSON.stringify(backup.data[key])
      ]));
      if (window.hikkiJourney && backup.journey) {
        next[window.hikkiJourney.key] = JSON.stringify(window.hikkiJourney.normalize(backup.journey));
      }
      next[KEYS.reminderDismissed] = null;
      next[KEYS.reminderSent] = null;
      const app = document.querySelector(".app");
      app.inert = true;
      try {
        await AndroidRestore.restore(next, decoded);
      } catch (error) {
        if (error instanceof AggregateError) {
          location.reload();
          return;
        }
        app.inert = false;
        throw error;
      }
      alert("Backup restaurado! O aplicativo será recarregado.");
      location.reload();
    } catch (error) {
      console.error(error);
      toast("Não foi possível restaurar o backup.");
    } finally {
      btn.disabled = false;
    }
  };

` + final.slice(restoreEnd);

final = final.replace('version:2,media};','version:2,media,journey:window.hikkiJourney?.export()};');
for(const required of ['journey:window.hikkiJourney?.export()', 'window.hikkiJourney.normalize(backup.journey)', 'AndroidRestore.restore(next, decoded)', 'window.hikkiNativeExport(value, share)', 'exportBackup(true)', 'new Set(backup.media.map(m=>m?.id))']){
  if(!final.includes(required))throw Error('Adaptação Android ausente: '+required);
}
fs.writeFileSync(path.join(out,'final.js'),final);
