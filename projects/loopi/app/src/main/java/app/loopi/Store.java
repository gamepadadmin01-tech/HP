package app.loopi;

import android.content.*;
import java.time.*;
import java.util.*;
import org.json.*;

/** Accessed exclusively on the main looper. Content and playback positions never enter this store. */
final class Store {
    static final String[] APPS = {"Instagram","YouTube","TikTok","Facebook","Snapchat","Likee","Moj","Josh","ShareChat","Instagram Lite","TikTok Lite","YouTube Music","Triller"};
    static final String[] PACKAGES = {"com.instagram.android","com.google.android.youtube","com.zhiliaoapp.musically","com.facebook.katana","com.snapchat.android","video.like","in.mohalla.video","com.eterno.shortvideos","in.mohalla.sharechat","com.instagram.lite","com.zhiliaoapp.musically.go","com.google.android.apps.youtube.music","co.triller.droid"};
    static final ArrayList<String> names=new ArrayList<>(Arrays.asList(APPS));
    static final ArrayList<String> packages=new ArrayList<>(Arrays.asList(PACKAGES));
    static int app(String pkg) {
        if ("com.ss.android.ugc.trill".equals(pkg)) return 2;
        return packages.indexOf(pkg);
    }
    final SharedPreferences p;
    private final Context appContext;
    private final Random rng = new Random();
    Store(Context c) {
        appContext=c.getApplicationContext();
        p=c.getSharedPreferences("local",0);
        // Upgrades keep the original full-app rule, including an active break.
        if(!p.contains("whole") && (p.contains("until") || p.contains("consent"))) {
            p.edit().putBoolean("whole",true).putBoolean("introDone",consent()).apply();
        }
        while(packages.size()<30 && p.contains("package"+packages.size())) {
            int i=packages.size();
            names.add(p.getString("name"+i,"Video app"));
            packages.add(p.getString("package"+i,""));
        }
    }
    void register(String pkg,String name) {
        int i=packages.size();
        if(app(pkg)>=0 || i>=30 || locked()) return;
        p.edit().putString("package"+i,pkg).putString("name"+i,name).apply();
        packages.add(pkg);
        names.add(name);
    }
    boolean whole() { return p.getBoolean("whole",false); }
    // Older releases sometimes enabled tracking before saving a plan. Keep
    // their existing deadline and counts, even after tracking is turned off.
    boolean planSet() { return p.contains("minutes") || p.contains("consent"); }
    boolean introDone() { return p.getBoolean("introDone",false) || consent(); }
    void finishIntro() {
        p.edit().putBoolean("introDone",true).putBoolean("whole",whole()).apply();
    }
    boolean consent() { return p.getBoolean("consent",false); }
    boolean music() { return p.getBoolean("music",false); }
    boolean centerDance() { return p.getBoolean("centerDance",true); }
    int danceStyle() { return p.getInt("danceStyle",0); }
    int bpm() { return p.getInt("bpm",120); }
    void rhythm(int style,int bpm) {
        if(style<0 || style>5 || bpm<40 || bpm>220) return;
        p.edit().putInt("bpm",bpm).putInt("danceStyle",style).apply();
    }
    int mask() { return p.getInt("mask",1); }
    boolean tracks(int i) { return i>=0 && (mask() & (1<<i))!=0; }
    int limit() { return p.getInt("limit",40); }
    int minutes() { return p.getInt("minutes",420); }
    int bonus() { return p.getInt("bonus",1); }
    long until() { return p.getLong("until",0); }
    int total() { return p.getInt("total",0); }
    // Keep the daily total for Insights. Enforcement always uses the
    // selected app's own subtotal, including on upgrade during a break.
    int count(int i) {
        if(i<0) return 0;
        if(p.contains("count"+i)) return p.getInt("count"+i,0);
        // Very old, single-app installs may only have a total.
        if(mask()!=(1<<i) || total()==0) return 0;
        for(int j=0;j<names.size();j++) if(p.contains("count"+j)) return 0;
        return total();
    }
    boolean locked(int i) { return tracks(i) && Budget.locked(count(i),limit(),bonus()); }
    int locks() {
        int bits=0;
        for(int i=0;i<names.size();i++) if(locked(i)) bits|=1<<i;
        return bits;
    }
    boolean locked() { return locks()!=0; }
    int mood(int i,int passes) { return Budget.mood(count(i),limit(),bonus(),passes); }
    int mood(int passes) { return Budget.mood(total(),limit(),bonus(),passes); }
    int position() { return p.getInt("position",0); }
    void refresh() {
        long now=System.currentTimeMillis();
        if(now<until()) return;
        // The old deadline always ends the current break. Apply any queued
        // choices together with the reset, without touching calendar history.
        int minutes=p.getInt("nextMinutes",minutes());
        SharedPreferences.Editor e=p.edit().putInt("total",0).putInt("bonus",Budget.draw(rng))
            .putBoolean("whole",p.getBoolean("nextWhole",whole()))
            .putLong("until",Budget.next(now,minutes,ZoneId.systemDefault()));
        if(p.contains("nextMinutes")) {
            e.putInt("minutes",minutes).putInt("mask",p.getInt("nextMask",mask()))
                .putInt("limit",p.getInt("nextLimit",limit()));
            clearNextPlan(e);
        }
        for(int i=0;i<names.size();i++) e.remove("count"+i);
        e.apply();
    }
    void add(int i) {
        refresh();
        if(!tracks(i)||locked(i)) return;
        String key="day"+LocalDate.now();
        p.edit().putInt("total",total()+1).putInt("count"+i,count(i)+1)
          .putInt(key,p.getInt(key,0)+1).apply();
    }
    void configure(int limit,int minutes,int mask,int position) {
        configure(limit,minutes,mask,position,whole());
    }
    private static boolean validPlan(int limit,int minutes,int mask) {
        return limit>=1 && limit<=999 && minutes>=0 && minutes<1440 &&
                mask>0 && mask<(1<<names.size());
    }
    private static void clearNextPlan(SharedPreferences.Editor e) {
        e.remove("nextLimit").remove("nextMinutes").remove("nextMask").remove("nextWhole");
    }
    void cancelNextPlan() {
        refresh();
        if(!p.contains("nextMinutes")) return;
        SharedPreferences.Editor e=p.edit();
        clearNextPlan(e);
        e.apply();
    }
    void position(int position) {
        if(position>=0 && position<=4) p.edit().putInt("position",position).apply();
    }
    void nextPlan(int limit,int minutes,int mask,boolean whole) {
        refresh();
        if(!validPlan(limit,minutes,mask)) return;
        if(!locked()) {
            // The reset may have passed while the review screen was open.
            configure(limit,minutes,mask,position(),whole);
            return;
        }
        SharedPreferences.Editor e=p.edit();
        if(limit==limit() && minutes==minutes() && mask==mask() && whole==whole()) {
            clearNextPlan(e);
        } else {
            e.putInt("nextLimit",limit).putInt("nextMinutes",minutes)
                .putInt("nextMask",mask).putBoolean("nextWhole",whole);
        }
        e.apply();
    }
    void configure(int limit,int minutes,int mask,int position,boolean whole) {
        refresh();
        SharedPreferences.Editor e=p.edit();
        if(position<0 || position>4 || !validPlan(limit,minutes,mask)) return;
        e.putInt("position",position);
        if(!locked()) {
            if(!planSet() || minutes!=minutes()) e.putLong("until",Budget.next(System.currentTimeMillis(),minutes,ZoneId.systemDefault()));
            e.putBoolean("whole",whole).putInt("minutes",minutes).putInt("mask",mask).putInt("limit",limit);
        }
        e.apply();
    }
    String json(String status) {
        refresh();
        JSONArray counts=new JSONArray(), days=new JSONArray();
        for(int i=0;i<names.size();i++) counts.put(count(i));
        LocalDate today=LocalDate.now();
        for(int i=6;i>=0;i--) days.put(p.getInt("day"+today.minusDays(i),0));
        SharedPreferences.Editor cleanup=p.edit();
        for(String k:p.getAll().keySet()) if(k.startsWith("day") && k.compareTo("day"+today.minusDays(6))<0) cleanup.remove(k);
        cleanup.apply();
        WatchService live=WatchService.live;
        try {
            JSONObject next=p.contains("nextMinutes") ? new JSONObject()
                .put("limit",p.getInt("nextLimit",limit())).put("minutes",p.getInt("nextMinutes",minutes()))
                .put("mask",p.getInt("nextMask",mask())).put("whole",p.getBoolean("nextWhole",whole())) : null;
            return new JSONObject().put("counts",counts).put("days",days).put("names",new JSONArray(names))
                .put("nextPlan",next)
                .put("whole",whole()).put("introDone",introDone()).put("planSet",planSet()).put("mask",mask()).put("limit",limit()).put("minutes",minutes()).put("until",until()).put("locked",locked()).put("locks",locks())
                .put("position",position()).put("enabled","on".equals(status)).put("consent",consent()).put("music",music())
                .put("bpm",bpm()).put("danceStyle",danceStyle())
                .put("xiaomi",AccessSettings.xiaomi()).put("battery",AccessSettings.battery(appContext))
                .put("centerDance",centerDance())
                .put("restrictedHelp",android.os.Build.VERSION.SDK_INT>=33)
                .put("status",status).put("seen",live==null?-1:live.lastSeen)
                .put("counted",live==null?-1:live.lastCounted).toString();
        } catch(JSONException impossible) { throw new IllegalStateException(impossible); }
    }
}
