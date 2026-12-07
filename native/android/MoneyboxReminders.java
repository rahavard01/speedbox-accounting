package ir.speedbox.accounting;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name="MoneyboxReminders",permissions={@Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})})
public class MoneyboxReminders extends Plugin {
    private static final String CHANNEL="moneybox_reminders", STORE="moneybox_reminders_v1", OPEN="moneybox_open_reminders";
    private static final int ALARM=28071, NOTIFICATION=28072;
    private static SharedPreferences store(Context c){return c.getSharedPreferences(STORE,Context.MODE_PRIVATE);}
    private static AlarmManager manager(Context c){return (AlarmManager)c.getSystemService(Context.ALARM_SERVICE);}
    private static NotificationManager notifications(Context c){return (NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);}
    private static boolean exact(Context c){return Build.VERSION.SDK_INT<31||manager(c).canScheduleExactAlarms();}
    private static boolean enabled(Context c){return Build.VERSION.SDK_INT<24||notifications(c).areNotificationsEnabled();}
    private static PendingIntent alarm(Context c){return PendingIntent.getBroadcast(c,ALARM,new Intent(c,AlarmReceiver.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
    private static JSONArray read(Context c){try{return new JSONArray(store(c).getString("alarms","[]"));}catch(Exception e){return new JSONArray();}}
    private static void channel(Context c){if(Build.VERSION.SDK_INT>=26)notifications(c).createNotificationChannel(new NotificationChannel(CHANNEL,"MONEYBOX یادآوری‌ها",NotificationManager.IMPORTANCE_DEFAULT));}
    private static void schedule(Context c,JSONArray rows){
        AlarmManager a=manager(c);PendingIntent p=alarm(c);a.cancel(p);
        if(rows.length()==0||!enabled(c))return;
        long earliest=Long.MAX_VALUE;for(int i=0;i<rows.length();i++)earliest=Math.min(earliest,rows.optJSONObject(i).optLong("at"));
        long at=Math.max(System.currentTimeMillis()+1000,earliest);
        if(exact(c)){try{a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,p);return;}catch(SecurityException ignored){}}
        a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,p);
    }
    @PluginMethod public void status(PluginCall call){JSObject out=new JSObject();out.put("granted",enabled(getContext()));out.put("exact",exact(getContext()));call.resolve(out);}
    @PluginMethod public void requestPermission(PluginCall call){
        channel(getContext());
        if(Build.VERSION.SDK_INT>=33&&getPermissionState("notifications")!=PermissionState.GRANTED)requestPermissionForAlias("notifications",call,"permissionResult");else status(call);
    }
    @PermissionCallback private void permissionResult(PluginCall call){status(call);}
    @PluginMethod public void requestExact(PluginCall call){
        if(Build.VERSION.SDK_INT>=31&&!exact(getContext()))try{getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getContext().getPackageName())));}catch(Exception e){call.reject("Exact alarm settings unavailable");return;}
        status(call);
    }
    @PluginMethod public void sync(PluginCall call){
        try{
            JSArray input=call.getArray("alarms");if(input==null||input.length()>256)throw new IllegalArgumentException();
            JSONArray rows=new JSONArray();long now=System.currentTimeMillis();
            for(int i=0;i<input.length();i++){JSONObject item=input.getJSONObject(i);String id=item.getString("id");long at=item.getLong("at");if(!id.matches("mbr-[a-f0-9]{12}")||at>now+316224000000L)throw new IllegalArgumentException();if(at>now)rows.put(new JSONObject().put("id",id).put("at",at).put("title",item.optString("title","یادآوری سررسید")).put("body",item.optString("body","برای مشاهده یادآوری‌ها برنامه را باز کنید.")).put("target",item.optString("target","")));}
            synchronized(MoneyboxReminders.class){channel(getContext());if(!store(getContext()).edit().putString("alarms",rows.toString()).commit())throw new IllegalStateException();schedule(getContext(),rows);}
            status(call);
        }catch(Exception e){call.reject("Reminder scheduling unavailable");}
    }
    @PluginMethod public void consumeOpen(PluginCall call){
        Intent intent=getActivity().getIntent();boolean open=intent!=null&&intent.getBooleanExtra(OPEN,false);
        JSObject out=new JSObject();out.put("open",open);if(open){out.put("target",intent.getStringExtra("reminderTarget"));intent.removeExtra(OPEN);intent.removeExtra("reminderTarget");}call.resolve(out);
    }
    @Override protected void handleOnNewIntent(Intent intent){super.handleOnNewIntent(intent);if(intent.getBooleanExtra(OPEN,false)){getActivity().setIntent(intent);notifyListeners("openReminders",new JSObject(),true);}}
    public static class AlarmReceiver extends BroadcastReceiver{
        @Override public void onReceive(Context c,Intent intent){
            synchronized(MoneyboxReminders.class){
                JSONArray rows=read(c),future=new JSONArray();long now=System.currentTimeMillis();JSONArray due=new JSONArray();
                for(int i=0;i<rows.length();i++){JSONObject r=rows.optJSONObject(i);if(r==null)continue;if(r.optLong("at")<=now){due.put(r);}else future.put(r);}
                if(!store(c).edit().putString("alarms",future.toString()).commit())return;
                try{if(due.length()>0&&enabled(c)){
                    channel(c);Intent launch=c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
                    if(launch!=null)for(int i=0;i<due.length();i++){
                        JSONObject r=due.optJSONObject(i);String id=r.optString("id");Intent itemLaunch=new Intent(launch);itemLaunch.putExtra("reminderTarget",r.optString("target"));
                        itemLaunch.putExtra(OPEN,true).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
                        PendingIntent open=PendingIntent.getActivity(c,id.hashCode(),itemLaunch,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
                        Notification.Builder builder=Build.VERSION.SDK_INT>=26?new Notification.Builder(c,CHANNEL):new Notification.Builder(c);
                        notifications(c).notify(id,NOTIFICATION,builder.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(r.optString("title","یادآوری سررسید")).setContentText(r.optString("body","برای مشاهده یادآوری‌ها برنامه را باز کنید.")).setStyle(new Notification.BigTextStyle().bigText(r.optString("body","برای مشاهده یادآوری‌ها برنامه را باز کنید."))).setContentIntent(open).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build());
                    }
                }}catch(SecurityException ignored){}
                schedule(c,future);
            }
        }
    }
    public static class BootReceiver extends BroadcastReceiver{
        @Override public void onReceive(Context c,Intent intent){String a=intent.getAction();if(!Intent.ACTION_BOOT_COMPLETED.equals(a)&&!Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)&&!"android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(a))return;synchronized(MoneyboxReminders.class){schedule(c,read(c));}}
    }
}
