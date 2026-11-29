package tv.lightiptv;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.IBinder;

/**
 * Keeps the box's home screen in front after standby, whatever app was open: when the screen turns off
 * (and again when it turns on) it opens the launcher. Screen on/off can only be heard by a running
 * component, so this is a small foreground service, started at boot and when Bu IPTV opens.
 */
public class HomeOnWake extends Service {
    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
        }
    };

    public static void start(Context c) {
        Intent i = new Intent(c, HomeOnWake.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    }

    @Override public void onCreate() {
        super.onCreate();
        Notification.Builder n;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel("home", "Home after standby", NotificationManager.IMPORTANCE_MIN);
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
            n = new Notification.Builder(this, "home");
        } else n = new Notification.Builder(this);
        startForeground(1, n.setSmallIcon(R.mipmap.ic_launcher).setContentTitle("Bu IPTV").build());
        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        f.addAction(Intent.ACTION_SCREEN_ON);
        registerReceiver(screen, f);
    }

    @Override public int onStartCommand(Intent i, int flags, int id) { return START_STICKY; }

    @Override public void onDestroy() { unregisterReceiver(screen); super.onDestroy(); }

    @Override public IBinder onBind(Intent i) { return null; }

    /** Starts the service when the box boots. */
    public static class Boot extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) { start(c); }
    }
}
