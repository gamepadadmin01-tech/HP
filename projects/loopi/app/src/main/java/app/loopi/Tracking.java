package app.loopi;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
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
            if(manager!=null) for(AccessibilityServiceInfo info:manager.getEnabledAccessibilityServiceList(
                    AccessibilityServiceInfo.FEEDBACK_ALL_MASK)) {
                if(info==null) continue;
                if(matches(ours,info.getId())) return true;
                ResolveInfo result=info.getResolveInfo();
                ServiceInfo service=result==null?null:result.serviceInfo;
                if(service!=null && ours.getPackageName().equals(service.packageName)
                    && matches(ours,service.packageName+"/"+service.name)) return true;
            }
        } catch(RuntimeException ignored) { /* Fall through if the system service is restarting. */ }
        // A configured service can be missing from the bound list during startup.
        try {
            String list=Settings.Secure.getString(context.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if(list!=null) for(String id:list.split(":")) {
                if(matches(ours,id)) return true;
            }
        } catch(RuntimeException ignored) { /* Some devices restrict secure settings. */ }
        return false;
    }
    static boolean matches(ComponentName ours,String id) {
        return id!=null && ours.equals(ComponentName.unflattenFromString(id.trim()));
    }
}
