package app.loopi;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;

/** User-initiated system screens only. OEM battery policies are independent of Android's allowlist. */
final class AccessSettings {
    private AccessSettings() {}

    static boolean xiaomi() {
        return "Xiaomi".equalsIgnoreCase(Build.MANUFACTURER) || "POCO".equalsIgnoreCase(Build.BRAND)
            || "Redmi".equalsIgnoreCase(Build.BRAND) || "Xiaomi".equalsIgnoreCase(Build.BRAND);
    }
    static String battery(Context c) {
        try {
            ActivityManager am=c.getSystemService(ActivityManager.class);
            if(am!=null && am.isBackgroundRestricted()) return "restricted";
            PowerManager pm=c.getSystemService(PowerManager.class);
            if(pm!=null) return pm.isIgnoringBatteryOptimizations(c.getPackageName()) ? "allowed" : "optimized";
        } catch(RuntimeException ignored) { /* A vendor may withhold its power policy. */ }
        return "unknown";
    }
    private static Intent appScreen(Context c,String action) {
        return new Intent(action,Uri.fromParts("package",c.getPackageName(),null));
    }
    // Some devices advertise a settings activity but prevent third-party apps from starting it.
    private static boolean tryOpen(Activity a,Intent i) {
        try { a.startActivity(i); return true; }
        catch(ActivityNotFoundException | SecurityException | IllegalArgumentException ignored) { return false; }
    }
    private static boolean appInfo(Activity a) {
        return tryOpen(a,appScreen(a,Settings.ACTION_APPLICATION_DETAILS_SETTINGS));
    }
    static Intent accessibilityList(Context c) {
        String key=new ComponentName(c,WatchService.class).flattenToString();
        Bundle args=new Bundle();
        args.putString(":settings:fragment_args_key",key);
        return new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
            .putExtra(":settings:fragment_args_key",key)
            .putExtra(":settings:show_fragment_args",args);
    }
    static boolean accessibility(Activity a) {
        // The service-specific settings action is protected on stock Android.
        // Use it only if the system actually exposes it to this app.
        Intent details=new Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS")
            .putExtra(Intent.EXTRA_COMPONENT_NAME,new ComponentName(a,WatchService.class).flattenToString());
        try {
            if(details.resolveActivity(a.getPackageManager())!=null && tryOpen(a,details)) return true;
        } catch(SecurityException ignored) { /* The public list is still available. */ }
        return tryOpen(a,accessibilityList(a)) || tryOpen(a,new Intent(Settings.ACTION_SETTINGS));
    }
    static boolean open(Activity a,String page) {
        switch(page) {
            case "info": return appInfo(a);
            case "power":
                if("optimized".equals(battery(a)) &&
                    tryOpen(a,appScreen(a,Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS))) return true;
                return powerDetails(a);
            case "details": return powerDetails(a);
            case "saver":
                if(xiaomi()) {
                    Intent saver=new Intent("miui.intent.action.HIDDEN_APPS_CONFIG_ACTIVITY")
                        .setPackage("com.miui.powerkeeper").putExtra("package_name",a.getPackageName())
                        .putExtra("package_label","Loopi");
                    if(tryOpen(a,saver) || tryOpen(a,new Intent(saver).setClassName("com.miui.powerkeeper",
                        "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"))) return true;
                }
                return appInfo(a);
            case "autostart":
                if(xiaomi() && tryOpen(a,new Intent().setClassName("com.miui.securitycenter",
                    "com.miui.permcenter.autostart.AutoStartManagementActivity"))) return true;
                return appInfo(a);
            default: return false;
        }
    }
    private static boolean powerDetails(Activity a) {
        return tryOpen(a,appScreen(a,"android.settings.VIEW_ADVANCED_POWER_USAGE_DETAIL"))
            || appInfo(a) || tryOpen(a,new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
    }
}
