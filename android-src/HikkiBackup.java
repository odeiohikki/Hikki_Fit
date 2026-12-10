package com.hikkistudio.fit.experimental;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.io.*;

@CapacitorPlugin(name="HikkiBackup")
public class HikkiBackup extends Plugin {
 @PluginMethod public void setAwake(PluginCall call) {
  boolean enabled=Boolean.TRUE.equals(call.getBoolean("enabled",false));
  getActivity().runOnUiThread(()->{
   if(enabled)getActivity().getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
   else getActivity().getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
   call.resolve();
  });
 }
 @PluginMethod public void setTrainingAlarm(PluginCall call) {
  long deadline = call.getLong("deadline", 0L);
  TrainingAlarm.update(getContext(), deadline, call.getBoolean("rest", true),
          call.getBoolean("sound", true), call.getBoolean("vibration", true));
  call.resolve();
 }
 @PluginMethod public void trainingAlarmStatus(PluginCall call) {
  JSObject data = new JSObject();
  data.put("delivered", TrainingAlarm.wasDelivered(getContext(), call.getLong("deadline", 0L)));
  call.resolve(data);
 }
 @PluginMethod public void setupWorkoutReminders(PluginCall call) {
  JSObject rules = call.getObject("rules");
  if (rules == null) { call.reject("Planejamento inválido"); return; }
  WorkoutReminder.update(getContext(), rules);
  call.resolve();
 }
 @PluginMethod public void workoutReminderStatus(PluginCall call) {
  Intent intent = getActivity().getIntent();
  boolean start = intent != null && intent.getBooleanExtra("hikki_start_workout", false);
  if (start && call.getBoolean("consume", true)) intent.removeExtra("hikki_start_workout");
  JSObject data = new JSObject();
  data.put("start", start);
  data.put("posted", WorkoutReminder.lastPosted(getContext()));
  data.put("next", WorkoutReminder.nextAlarm(getContext()));
  call.resolve(data);
 }
 @PluginMethod public void save(PluginCall call) {
  String name=call.getString("name");
  if(name==null || call.getString("uri")==null){call.reject("Arquivo inválido");return;}
  Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
  intent.addCategory(Intent.CATEGORY_OPENABLE);
  intent.setType(name.endsWith(".txt") ? "text/plain" : "application/json");
  intent.putExtra(Intent.EXTRA_TITLE,name);
  startActivityForResult(call,intent,"saved");
 }
 @ActivityCallback private void saved(PluginCall call, ActivityResult result){
  if(call==null)return;
  if(result.getResultCode()!=Activity.RESULT_OK || result.getData()==null){call.reject("Salvamento cancelado");return;}
  Uri target=result.getData().getData();
  try {
   File source=new File(Uri.parse(call.getString("uri")).getPath()).getCanonicalFile();
   File cache=getContext().getCacheDir().getCanonicalFile();
   if(!source.getPath().startsWith(cache.getPath()+File.separator))throw new IOException("Origem inválida");
   try(InputStream in=new FileInputStream(source); OutputStream out=getContext().getContentResolver().openOutputStream(target,"wt")){
    if(out==null)throw new IOException("Destino indisponível");
    byte[] buffer=new byte[65536];int n;while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
   }
   call.resolve();
  }catch(Exception e){call.reject("Não foi possível salvar",e);}
 }
}
