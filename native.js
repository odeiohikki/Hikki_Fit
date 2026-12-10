"use strict";
(function(){
 const cap=window.Capacitor;
 if(!cap?.isNativePlatform?.())return;
 const plugins=cap.Plugins, notifications=plugins.LocalNotifications;
 const profile=document.getElementById('profile');
 const panel=document.createElement('section');panel.className='card';
 const heading=document.createElement('h3');heading.textContent='🔔 Notificações nativas — teste';panel.append(heading);
 const status=document.createElement('p');status.className='muted';status.setAttribute('role','status');status.textContent='Teste local, sem Firebase. Agende e feche normalmente o aplicativo.';panel.append(status);
 const channelId='hikki_reminders_high_v1';
 async function ensureChannel(){await notifications.createChannel({id:channelId,name:'Lembretes de treino',description:'Lembretes e testes do Hikki Fit',importance:4,visibility:1,vibration:true});}
 const ids=[91001,91002,91003,91004];
 const log=(message)=>{try{const entries=JSON.parse(localStorage.getItem('hikki_native_log')||'[]');entries.push(new Date().toISOString()+' '+message);localStorage.setItem('hikki_native_log',JSON.stringify(entries.slice(-30)));}catch{}};
 notifications.addListener('localNotificationReceived',n=>log('Recebida '+n.id));
 async function permission(){let p=await notifications.checkPermissions();if(p.display!=='granted')p=await notifications.requestPermissions();if(p.display!=='granted')throw Error('Permissão não concedida');}
 function button(label,action){const b=document.createElement('button');b.className='secondary-btn wide';b.textContent=label;b.onclick=async()=>{b.disabled=true;try{status.textContent=await action();}catch(e){status.textContent='Falha: '+e.message;}finally{b.disabled=false;}};panel.append(b);}
 async function schedule(delay,id){await permission();await ensureChannel();await notifications.cancel({notifications:[{id}]});await notifications.schedule({notifications:[{id,channelId,smallIcon:'ic_notification_workout',title:'Hikki Fit 💜',body:'🐢 Lembrete local experimental',schedule:{at:new Date(Date.now()+delay),allowWhileIdle:true}}]});log('Agendado '+id+' para '+new Date(Date.now()+delay).toISOString());return 'Teste agendado. O Android pode atrasar a entrega.';}
 button('Solicitar permissão',async()=>{await permission();return 'Permissão concedida.';});
 button('Testar notificação agora',()=>schedule(2000,ids[0]));
 button('Agendar teste em 1 minuto',()=>schedule(60000,ids[1]));
 button('Agendar teste em 5 minutos',()=>schedule(300000,ids[2]));
 button('Agendar teste em 15 minutos',()=>schedule(900000,ids[3]));
 button('Permitir alarmes exatos',async()=>{const p=await notifications.changeExactNotificationSetting();return 'Alarmes exatos: '+p.exact_alarm;});
 button('Diagnóstico',async()=>{const p=await notifications.checkPermissions();const e=await notifications.checkExactNotificationSetting();const pending=await notifications.getPending();const plan=await plugins.HikkiBackup.workoutReminderStatus({consume:false});return 'Próximo treino: '+(plan.next?new Date(plan.next).toLocaleString('pt-BR'):'sem alarme')+' • Notificações: '+p.display+' • Alarmes exatos: '+e.exact_alarm+' • Pendentes: '+pending.notifications.map(n=>n.id).join(', ')+' • '+(JSON.parse(localStorage.getItem('hikki_native_log')||'[]').slice(-5).join(' | '));});
 button('Cancelar notificações de teste',async()=>{await notifications.cancel({notifications:ids.map(id=>({id}))});log('Testes cancelados');return 'Testes cancelados.';});
 const about=document.createElement('section');about.className='card';
 const version=document.createElement('button');version.type='button';version.className='secondary-btn wide';version.textContent='Hikki Fit 3.0.0-rc.2 • Hikki Studio';
 const hint=document.createElement('p');hint.className='muted small';hint.setAttribute('aria-live','polite');
 const dev=document.createElement('section');dev.className='card';dev.id='developerMenu';
 const title=document.createElement('h3');title.textContent='🛠 Menu de desenvolvedor';
 const close=document.createElement('button');close.type='button';close.className='secondary-btn wide';close.textContent='Desativar modo desenvolvedor';
 const diagnostic=profile.querySelector('.diagnostic-panel');
 const legacyTest=document.getElementById('testReminder');
 const reminderCard=document.getElementById('saveReminder').closest('.card');
 const legacyNote=reminderCard.querySelector('p:last-child');
 if(legacyNote)legacyNote.textContent='Os lembretes nativos estão em validação. O Android pode atrasar a entrega.';
 const syncStatus=document.createElement('p');syncStatus.className='muted small';syncStatus.setAttribute('role','status');reminderCard.append(syncStatus);
 const allow=document.createElement('button');allow.type='button';allow.className='secondary-btn wide';allow.textContent='Permitir notificações';allow.onclick=async()=>{try{await permission();syncStatus.textContent='Permissão concedida.';}catch(e){syncStatus.textContent=e.message;}};reminderCard.append(allow);
 dev.append(title,panel);if(diagnostic)dev.append(diagnostic);if(legacyTest)dev.append(legacyTest);dev.append(close);
 let taps=0;function toggle(enabled){dev.hidden=!enabled;dev.style.display=enabled?'':'none';try{localStorage.setItem('hikki_dev_enabled',enabled?'1':'0');}catch{}hint.textContent=enabled?'Modo desenvolvedor ativo.':'';}
 version.onclick=()=>{if(!dev.hidden){aboutDialog.close();dev.scrollIntoView({block:'start'});return;}taps++;if(taps>=7){toggle(true);taps=0;aboutDialog.close();dev.scrollIntoView({block:'start'});}else if(taps>=3)hint.textContent='Faltam '+(7-taps)+' toques.';};
 close.onclick=()=>{taps=0;toggle(false);};
 const aboutDialog=document.createElement('dialog');const aboutTitle=document.createElement('h2');aboutTitle.textContent='Sobre o Hikki Fit';const aboutCopy=document.createElement('p');aboutCopy.textContent='Hikki Studio • Seu treino, seu ritmo. Aplicativo pessoal de exercícios, com dados armazenados localmente e funcionamento offline. Mídias externas podem exigir internet.';const aboutClose=document.createElement('button');aboutClose.className='secondary-btn wide';aboutClose.textContent='Voltar';aboutClose.onclick=()=>aboutDialog.close();aboutDialog.append(aboutTitle,aboutCopy,version,hint,aboutClose);document.body.append(aboutDialog);const openAbout=document.createElement('button');openAbout.className='secondary-btn wide';openAbout.textContent='Sobre o aplicativo';openAbout.onclick=()=>aboutDialog.showModal();about.append(openAbout);profile.append(about,dev);toggle(localStorage.getItem('hikki_dev_enabled')==='1');

 const backupPref=document.createElement('label');const backupCheck=document.createElement('input');backupCheck.type='checkbox';backupCheck.checked=localStorage.getItem('hikki_backup_reminder')==='1';backupPref.append(backupCheck,document.createTextNode(' Lembrar de fazer backup a cada 30 dias'));const backupStatus=document.createElement('p');backupStatus.className='muted small';document.getElementById('exportBackup').closest('.card').append(backupPref,backupStatus);
 function checkBackup(){const last=Number(localStorage.getItem('hikki_last_backup')||0);backupStatus.textContent=backupCheck.checked&&Date.now()-last>=30*86400000?'💾 Está na hora de guardar uma cópia dos seus dados.':'';}
 backupCheck.onchange=()=>{localStorage.setItem('hikki_backup_reminder',backupCheck.checked?'1':'0');checkBackup();};checkBackup();document.addEventListener('visibilitychange',checkBackup);
 let wakeLock=null,wakePending=false;
 async function syncWake(){try{await plugins.HikkiBackup.setAwake({enabled:!!session&&!document.hidden&&FitModel.migrate(localStorage).settings.awake});return;}catch{}if(!session||document.hidden||!FitModel.migrate(localStorage).settings.awake){if(wakeLock){const old=wakeLock;wakeLock=null;await old.release().catch(()=>{});}return;}if(wakeLock||wakePending||!navigator.wakeLock)return;wakePending=true;try{const lock=await navigator.wakeLock.request('screen');if(!session||document.hidden||!FitModel.migrate(localStorage).settings.awake){await lock.release();return;}wakeLock=lock;lock.addEventListener('release',()=>{if(wakeLock===lock)wakeLock=null;});}catch{}finally{wakePending=false;}}
 const pageBeforeWake=showPage;showPage=function(page){pageBeforeWake(page);void syncWake();};document.addEventListener('visibilitychange',()=>void syncWake());
 const reminderIds=Array.from({length:7},(_,i)=>92000+i);
 const reminderSyncKey='hikki_native_reminder_config';
 const reminderSignature=()=>JSON.stringify([reminders.enabled,reminders.time,reminders.days]);
 let reminderQueue=Promise.resolve();
 async function syncReminders(){
  if(reminders.enabled){await permission();await ensureChannel();}
  await notifications.cancel({notifications:reminderIds.map(id=>({id}))});
  if(!reminders.enabled){localStorage.setItem(reminderSyncKey,reminderSignature());return;}
  const [hour,minute]=reminders.time.split(':').map(Number);
  const list=reminders.days.map(day=>({id:92000+Number(day),channelId,smallIcon:'ic_notification_workout',title:'Hikki Fit 💜',body:'🐢 Seu treino, seu ritmo.',schedule:{on:{weekday:Number(day)+1,hour,minute},allowWhileIdle:true}}));
  if(list.length)await notifications.schedule({notifications:list});
  localStorage.setItem(reminderSyncKey,reminderSignature());
 }
 document.getElementById('saveReminder').addEventListener('click',()=>{setTimeout(()=>{if(window.FitNotifications){void window.FitNotifications.sync();return;}reminderQueue=reminderQueue.catch(()=>{}).then(syncReminders).then(()=>{syncStatus.textContent='Lembretes nativos atualizados.';}).catch(e=>{syncStatus.textContent='Falha ao sincronizar: '+e.message;});},0);});

 async function reconcileReminders(){
  if(localStorage.getItem(reminderSyncKey)===reminderSignature())return;
  if(reminders.enabled&&(await notifications.checkPermissions()).display!=='granted'){syncStatus.textContent='Permita notificações e salve os lembretes para ativá-los.';return;}
  reminderQueue=reminderQueue.catch(()=>{}).then(syncReminders);await reminderQueue;
 }

 // Existing browser reminder UI remains available for in-app reminders only.
 const old=document.getElementById('enableNotifications');if(old)old.hidden=true;
 window.hikkiNativeSaveText=async (name,data)=>{
   const file=await plugins.Filesystem.writeFile({path:name,data,directory:"CACHE",encoding:"utf8"});
   await plugins.HikkiBackup.save({uri:file.uri,name});
 };
 window.hikkiNativeExport=async (value,share=false,name='hikki-fit-backup-v2-'+new Date().toISOString().slice(0,10)+'.json')=>{
 const file=await plugins.Filesystem.writeFile({path:name,data:JSON.stringify(value),directory:'CACHE',encoding:'utf8'});
 if(!share){const result=await plugins.HikkiBackup.save({uri:file.uri,name});localStorage.setItem('hikki_last_backup',String(Date.now()));checkBackup();return result;}
 await plugins.Share.share({title:'Backup Hikki Fit',files:[file.uri],dialogTitle:'Salvar backup'});
 };
})();
