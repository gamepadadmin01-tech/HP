package app.loopi;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.content.ComponentName;
import android.content.Context;
import android.provider.Settings;
import android.view.accessibility.AccessibilityManager;

/** Permission, consent and an actual service binding are independent. Main thread only. */
final class Tracking {
    private Tracking() {}
    static String state(boolean allowed, boolean connected, boolean consent, boolean overdue) {
        if(!connected && !allowed) return "off";
        if(!consent) return "confirm";
        if(connected) return "on";
        return overdue ? "reconnect" : "connecting";
    }
    static boolean configured(Context context) {
        ComponentName ours=new ComponentName(context,WatchService.class);
        try {
            AccessibilityManager manager=context.getSystemService(AccessibilityManager.class);
            for(AccessibilityServiceInfo info:manager.getEnabledAccessibilityServiceList(
                    AccessibilityServiceInfo.FEEDBACK_ALL_MASK)) {
                if(info.getId()!=null && ours.equals(ComponentName.unflattenFromString(info.getId()))) return true;
            }
        } catch(SecurityException ignored) {}
        // A configured service can be missing from the bound list during startup.
        try {
            String list=Settings.Secure.getString(context.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if(list!=null) for(String id:list.split(":")) {
                if(ours.equals(ComponentName.unflattenFromString(id))) return true;
            }
        } catch(SecurityException ignored) {}
        return false;
    }
}
