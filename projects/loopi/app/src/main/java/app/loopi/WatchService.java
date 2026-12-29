package app.loopi;

import android.accessibilityservice.AccessibilityService;
import android.content.*;
import android.os.*;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.view.accessibility.*;
import android.widget.Toast;
import java.util.concurrent.*;

public final class WatchService extends AccessibilityService {
    static WatchService live;
    static Runnable listener;
    int lastSeen=-1, lastCounted=-1;
    private boolean registered;
    private static void notifyDashboard() { if(listener!=null) listener.run(); }
    final Handler handler=new Handler(Looper.getMainLooper());
    private final Feed feed=new Feed();
    // One bounded traversal at a time. Only the main looper mutates counters,
    // performs navigation or draws the overlay. The reader expires when idle.
    private final ExecutorService worker=new ThreadPoolExecutor(0,1,15,TimeUnit.SECONDS,
        new LinkedBlockingQueue<>(),task->new Thread(task,"Loopi-player"));
    Executor reader=worker;
    private boolean reading, rescan;
    private int generation;
    private long settleAt, backAfter, arrivingUntil;
    private int backAttempts;
    private int playerWindow;
    private Store store;
    private boolean musicWindow, musicPlaying, centerEligible;
    private String playerPackage, cachedPackage;
    private boolean cachedMusic, cachedHome;
    private static final long DANCE_DELAY=2000;
    private long idleAt;
    private final Runnable growDance=this::expandIfIdle;
    private boolean musicApp(String pkg) {
        if(!pkg.equals(cachedPackage)) {
            cachedPackage=pkg;
            cachedMusic=knownPlayer(pkg);
            cachedHome=false;
            if(!cachedMusic) try {
                cachedMusic=getPackageManager().getApplicationInfo(pkg,0).category==
                    android.content.pm.ApplicationInfo.CATEGORY_AUDIO;
            } catch(android.content.pm.PackageManager.NameNotFoundException | SecurityException ignored) {}
            if(!cachedMusic && musicPlaying) {
                cachedHome=homeApp(pkg);
            }
        }
        return cachedMusic;
    }
    private boolean homeApp(String pkg) {
        if("com.miui.home".equals(pkg) || "com.android.launcher3".equals(pkg)
                || "com.google.android.apps.nexuslauncher".equals(pkg)
                || "com.sec.android.app.launcher".equals(pkg)) return true;
        try {
            Intent home=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
            android.content.pm.ResolveInfo r=getPackageManager().resolveActivity(home,
                android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
            return r!=null && r.activityInfo!=null && pkg.equals(r.activityInfo.packageName);
        } catch(SecurityException ignored) { return false; }
    }
    private boolean unlocked() {
        android.app.KeyguardManager keyguard=getSystemService(android.app.KeyguardManager.class);
        return getSystemService(PowerManager.class).isInteractive() && (keyguard==null || !keyguard.isKeyguardLocked());
    }
    // No coordinates, gesture history or continuous background polling. A single
    // deadline is armed only while music is playing in a player or on Home.
    void musicInteraction() {
        if(!centerEligible) return;
        island.expand(false);
        idleAt=SystemClock.uptimeMillis()+DANCE_DELAY;
        handler.removeCallbacks(growDance);
        handler.postAtTime(growDance,idleAt);
    }
    private void expandIfIdle() {
        if(!centerEligible || !musicPlaying || !store.music() || !store.centerDance()
                || live!=this || !canDance() || !unlocked()) return;
        if(!getSystemService(AudioManager.class).isMusicActive()) { queue(0); return; }
        if(SystemClock.uptimeMillis()>=idleAt) island.expand(true);
    }
    private void centerMode(boolean enabled) {
        if(enabled==centerEligible) return;
        centerEligible=enabled;
        handler.removeCallbacks(growDance);
        island.watchTouches(enabled?this::musicInteraction:null);
        if(enabled) musicInteraction();
        else island.expand(false);
    }
    void updateCenterPreference() {
        if(!store.centerDance()) centerMode(false);
        if(musicWindow) queue(0);
    }
    private final AudioManager.AudioPlaybackCallback playback=new AudioManager.AudioPlaybackCallback() {
        @Override public void onPlaybackConfigChanged(java.util.List<AudioPlaybackConfiguration> ignored) {
            if(musicWindow) queue(80);
        }
    };
    private static boolean knownPlayer(String pkg) {
        return "com.spotify.music".equals(pkg) || "com.apple.android.music".equals(pkg)
            || "com.amazon.mp3".equals(pkg) || "com.jio.media.jiobeats".equals(pkg)
            || "com.google.android.apps.youtube.music".equals(pkg) || "com.spotify.lite".equals(pkg)
            || "com.soundcloud.android".equals(pkg) || "deezer.android.app".equals(pkg)
            || "com.aspiro.tidal".equals(pkg) || "com.pandora.android".equals(pkg)
            || "com.gaana".equals(pkg) || "com.bsbportal.music".equals(pkg)
            || "com.samsung.android.app.music".equals(pkg) || "com.miui.player".equals(pkg)
            || "com.maxmpz.audioplayer".equals(pkg) || "in.krosbits.musicolet".equals(pkg);
    }
    void stopMusic() {
        if(!musicWindow) return;
        centerMode(false);
        playerPackage=null;
        musicWindow=musicPlaying=false;
        getSystemService(AudioManager.class).unregisterAudioPlaybackCallback(playback);
        handler.removeCallbacks(endNap);
        island.hide();
    }
    private boolean canDance() {
        // A video budget does not cover untracked music players. The actual
        // break notice and any selected app always take priority.
        return store.consent() && store.position()!=4 && !bubble.showing();
    }
    private long lastTap;
    void rhythm(long tap) {
        if(tap>0) lastTap=tap;
        island.rhythm(store.danceStyle(),store.bpm(),lastTap);
    }
    void previewDance() {
        if(!canDance() || active!=-1) return;
        // The initial service scan may still be queued when opening Buddy.
        // Cancel that one-off scan, never the playback callback for a live dance.
        if(!musicWindow && scheduled!=0) {
            handler.removeCallbacks(scan);
            scheduled=0;
        }
        handler.removeCallbacks(endNap);
        island.rhythm(store.danceStyle(),store.bpm(),lastTap);
        island.show(Island.MUSIC,0,store.position());
        if(!musicPlaying) handler.postDelayed(endNap,6000);
    }
    private void musicChanged(String pkg,boolean playerInFront,boolean launcher) {
        AudioManager audio=getSystemService(AudioManager.class);
        if(!musicWindow) {
            leave();
            audio.registerAudioPlaybackCallback(playback,handler);
            musicWindow=true;
        }
        boolean changed=!pkg.equals(playerPackage);
        playerPackage=pkg;
        musicPlaying=audio.isMusicActive();
        handler.removeCallbacks(endNap);
        if(musicPlaying) {
            island.rhythm(store.danceStyle(),store.bpm(),lastTap);
            island.show(Island.MUSIC,0,store.position());
            boolean eligible=(playerInFront || launcher) && store.centerDance() && island.attached();
            if(changed && centerEligible) centerMode(false);
            centerMode(eligible);
        } else {
            centerMode(false);
            island.hide();
            if(!playerInFront) stopMusic();
        }
    }
    Island island;
    BreakBubble bubble;
    private int active=-1, page=-1;
    private boolean pager, coveredBySystemUi;
    private long scheduled, checked, left, home, lastNotice=-10000, lastClip, leavingPlayerUntil, anonymousSince;
    private final BroadcastReceiver screen=new BroadcastReceiver() {
        public void onReceive(Context c,Intent i) {
            if(Intent.ACTION_SCREEN_OFF.equals(i.getAction())) resetWindows();
            else if(store.consent()) queue(120);
        }
    };
    @Override protected void onServiceConnected() {
        if(live==this) return;
        store=new Store(this);
        island=new Island(this);
        bubble=new BreakBubble(this);
        IntentFilter f=new IntentFilter(Intent.ACTION_SCREEN_OFF);
        f.addAction(Intent.ACTION_USER_PRESENT);
        if(Build.VERSION.SDK_INT>=33) registerReceiver(screen,f,Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(screen,f);
        registered=true;
        live=this;
        check();
        notifyDashboard();
    }

    private void leave() {
        stopMusic();
        handler.removeCallbacks(scan);
        handler.removeCallbacks(endNap);
        generation++;
        retries=0;
        rescan=false;
        scheduled=settleAt=backAfter=arrivingUntil=0;
        backAttempts=0;
        pager=coveredBySystemUi=false;
        page=active=-1;
        left=lastClip=anonymousSince=0;
        feed.clear();
        if(island!=null) island.hide();
    }
    // During a warm start Instagram briefly exposes the old player underneath
    // its launch screen. Don't attach a window for that transient frame.
    private void enter(int app) {
        leave();
        active=app;
        if((app==0 || app==9) && !store.locked(app)) {
            long now=SystemClock.uptimeMillis();
            settleAt=now+170;
            arrivingUntil=now+760;
        }
    }
    private void resetWindows() {
        leave();
        if(bubble!=null) bubble.hideBubble();
        lastNotice=-10000;
    }
    boolean preview() {
        if(!store.consent() || store.position()==4) return false;
        resetWindows();
        island.show(store.mood(1),store.total(),store.position());
        island.react(14);
        if(!island.attached()) return false;
        handler.postDelayed(endNap,5000);
        return true;
    }
    void check() { resetWindows(); if(store.consent()) queue(120); }

    @Override public void onAccessibilityEvent(AccessibilityEvent event) {
        if(live!=this || !store.consent() || event.getPackageName()==null) return;
        int type=event.getEventType();
        String pkg=event.getPackageName().toString();
        int app=Store.app(pkg);
        // A scheduled change may start tracking this app at the reset.
        if(app>=0) store.refresh();
        if(!store.tracks(app)) {
            boolean window=type==AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED;
            if(centerEligible && (type==AccessibilityEvent.TYPE_VIEW_SCROLLED ||
                    type==AccessibilityEvent.TYPE_VIEW_CLICKED || (window && !pkg.equals(playerPackage)))) {
                musicInteraction();
            }
            boolean player=store.music() && (window?musicApp(pkg):knownPlayer(pkg));
            if((active!=-1 || musicWindow || player)
                    && (type==AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ||
                        (player && !musicWindow && active==-1 && !bubble.showing() && store.position()!=4))) {
                generation++;
                if(arrivingUntil==0) settleAt=0;
                queue(65);
            }
            return;
        }
        if(app!=active) enter(app);
        if(type==AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || (store.locked(app) && store.whole())) {
            // A same-package navigation (for example, Reels to the inbox)
            // must also invalidate the pending player scan before it sends Back.
            if(type==AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) generation++;
            queue(35);
            return;
        }
        if(type==AccessibilityEvent.TYPE_VIEW_SCROLLED || type==AccessibilityEvent.TYPE_VIEW_SELECTED) {
            String cls=String.valueOf(event.getClassName());
            int from=event.getFromIndex(), to=event.getToIndex();
            boolean verticalPage=from>=0 && to>=from && to<=from+1 && event.getItemCount()>1 &&
                event.getScrollDeltaX()==0 && (from==to || Math.abs(event.getScrollDeltaY())>0);
            boolean reel=app==0 || app==9;
            boolean pageEvent=cls.contains("Pager") || (verticalPage && cls.contains("RecyclerView"));
            // Selection updates and horizontal carousel changes can fire on a
            // stationary Reel. Require real vertical travel on the video pager.
            boolean vertical=type==AccessibilityEvent.TYPE_VIEW_SCROLLED &&
                Math.abs(event.getScrollDeltaX())<=1 && Math.abs(event.getScrollDeltaY())>1;
            if(pageEvent && (!reel || vertical)) {
                if(reel) {
                    generation++;
                    settleAt=SystemClock.uptimeMillis()+155;
                }
                pager=true;
                if(from>=0) page=from;
            }
            queue(165);
        } else queue(Math.max(110,480-(SystemClock.uptimeMillis()-checked)));
    }
    private void queue(long delay) {
        long due=Math.max(settleAt,SystemClock.uptimeMillis()+delay);
        if(scheduled!=0 && scheduled<=due) return;
        handler.removeCallbacks(scan);
        scheduled=due;
        handler.postAtTime(scan,due);
    }
    private final Runnable scan=this::inspect;
    private final Runnable endNap=()->{ if(island!=null) island.hide(); };
    private int retries;
    private void inspect() {
        scheduled=0;
        if(!store.consent() || !getSystemService(PowerManager.class).isInteractive()) { resetWindows(); return; }
        if(SystemClock.uptimeMillis()<settleAt) { queue(1); return; }
        if(reading) { rescan=true; return; }
        // Back is already in flight. Asking the exiting player for a root
        // can block the UI thread through the start of the break animation.
        // enter() clears backAfter if a different tracked app takes focus.
        long wait=backAfter-SystemClock.uptimeMillis();
        if(wait>0 && bubble.showing() && store.locked(active)) {
            queue(wait);
            return;
        }
        AccessibilityNodeInfo root=getRootInActiveWindow();
        if(root==null) {
            if((active>=0 || musicWindow) && retries++<3) queue(180);
            else leave();
            return;
        }
        retries=0;
        boolean handedOff=false;
        try {
            String pkg=String.valueOf(root.getPackageName());
            int app=Store.app(pkg);
            store.refresh();
            // Only check the foreground package and the device playback flag.
            // Selected video apps always take precedence over music reactions.
            // Start only inside a music app, then follow an ongoing playback
            // session on Home. Never start a new dance from arbitrary audio.
            if(!store.tracks(app) && store.music() && (musicApp(pkg) || musicPlaying)) {
                if(canDance() && unlocked()) musicChanged(pkg,cachedMusic,cachedHome);
                else leave();
                return;
            }
            // The notification shade temporarily takes focus while the same
            // Reel keeps playing. Hide the buddy without forgetting its page.
            // Never traverse the shade or send Back to a system window.
            if("com.android.systemui".equals(pkg) && (active==0 || active==9)
                    && feed.passes>0 && !store.locked(active)) {
                coveredBySystemUi=true;
                island.hide();
                return;
            }
            if(!store.tracks(app)) { leave(); return; }
            if(coveredBySystemUi) {
                coveredBySystemUi=false;
                if(root.getWindowId()!=playerWindow) leave();
            }
            if(active!=app) {
                enter(app);
                if(settleAt>0) { queue(1); return; }
            }
            lastSeen=app;
            checked=SystemClock.uptimeMillis();
            if(store.locked(app) && store.whole()) {
                if(checked<leavingPlayerUntil) queue(leavingPlayerUntil-checked);
                else block(app);
                return;
            }
            if(store.locked(app) && checked<backAfter) { queue(backAfter-checked); return; }
            playerWindow=root.getWindowId();
            int stamp=generation;
            reading=true;
            handedOff=true;
            reader.execute(()->readPlayer(root,app,stamp));
        } finally { if(!handedOff) root.recycle(); }
    }
    private void readPlayer(AccessibilityNodeInfo root,int app,int stamp) {
        Snapshot snap=new Snapshot(app);
        boolean ok=false;
        try {
            snap.visit(root);
            ok=true;
        } catch(IllegalStateException | SecurityException ignored) {
            // The window was replaced or access was revoked during traversal.
        } finally {
            root.recycle();
            boolean valid=ok;
            handler.post(()->{
                reading=false;
                if(live!=this) return;
                if(stamp==generation && active==app && store.consent()) {
                    if(valid) applyPlayer(app,snap);
                    else leave();
                }
                if(rescan) { rescan=false; queue(30); }
            });
        }
    }
    private boolean stillForeground(int app) {
        AccessibilityNodeInfo root=getRootInActiveWindow();
        if(root==null) return false;
        try { return playerWindow==root.getWindowId() &&
                app==Store.app(String.valueOf(root.getPackageName())); }
        finally { root.recycle(); }
    }
    private void applyPlayer(int app,Snapshot snap) {
        int index=page;
        boolean moved=pager;
        pager=false; page=-1;
        store.refresh();
        if(!store.tracks(app)) { leave(); return; }
        if(store.locked(app)) {
            if(snap.canDismiss()) dismissFeed(app);
            else {
                backAttempts=0;
                feed.clear();
                island.hide();
            }
            return;
        }
        bubble.hideBubble();
        backAttempts=0;
        if(!snap.isFeed()) {
            if((app==0 || app==9) && snap.menuOpen()) {
                // Closing comments on the same Reel isn't a new view.
                left=0;
                island.hide();
                return;
            }
            if(checked<arrivingUntil && !snap.menuOpen()) queue(225);
            if(left==0) left=checked;
            if(!snap.menuOpen() && feed.passes>0 && checked-left<480) {
                // During a transition the pager can be empty for one frame.
                page=index; pager=moved;
                queue(240);
            } else {
                island.hide();
                if(checked-left>1800 && !snap.menuOpen()) feed.clear();
            }
            return;
        }
        // The accessibility scan runs off the main thread. If the result
        // came back after a switch, it must not flash the old overlay.
        if(feed.passes==0 && !stillForeground(app)) { leave(); return; }
        arrivingUntil=0;
        if(left!=0 && checked-left>1800) feed.clear();
        left=0;
        int identity=snap.identity();
        if(snap.anonymousShort()) {
            if(anonymousSince==0) anonymousSince=checked;
            if(checked-anonymousSince>=340) identity=Integer.MIN_VALUE;
            else queue(420-(checked-anonymousSince));
        } else anonymousSince=0;
        boolean fresh=app==0 || app==9 ? feed.observeReel(checked,identity,index,moved,snap.progress) :
            feed.observe(checked,identity,index,moved,snap.progress);
        if(fresh) {
            store.add(app);
            lastCounted=app;
            notifyDashboard();
        }
        if(store.locked(app)) {
            if(!store.whole()) {
                if(snap.canDismiss()) dismissFeed(app);
                else showBreak(SystemClock.uptimeMillis(),app);
                return;
            }
            if(!stillForeground(app)) { leave(); return; }
            // Leaving Shorts with Home alone can start picture-in-picture.
            // Back out of the verified player first, then recheck the foreground
            // before requesting Home. Never navigate a different app.
            if(app==1 && performGlobalAction(GLOBAL_ACTION_BACK)) {
                island.hide();
                leavingPlayerUntil=checked+350;
                queue(350);
            } else block(app);
            return;
        }
        island.show(store.mood(app,feed.passes),store.count(app),store.position());
        if(fresh) {
            if(feed.passes==1 && store.count(app)*2<store.limit()) {
                if(lastClip==0) island.react(14);
                else if(checked-lastClip<1100) island.react(16);
                else if(store.count(app)%3==0) island.react(12+(store.count(app)/3)%6);
            }
            lastClip=checked;
        }

    }
    // Exit only a verified short-video viewer. Re-read the foreground on
    // each attempt. Never fall back to Home in this mode.
    private void dismissFeed(int app) {
        if(!stillForeground(app)) { leave(); return; }
        long now=SystemClock.uptimeMillis();
        if(now<backAfter) return;
        feed.clear();
        island.hide();
        backAttempts++;
        backAfter=now+(backAttempts>1?2000:650);
        performGlobalAction(GLOBAL_ACTION_BACK);
        if(backAttempts==1) queue(675);
        showBreak(now,app);
    }
    private void block(int app) {
        leave();
        long now=SystemClock.uptimeMillis();
        if(now-home<350) { queue(380); return; }
        home=now;
        if(!performGlobalAction(GLOBAL_ACTION_HOME)) queue(450);
        showBreak(now,app);
    }
    private void showBreak(long now,int app) {
        island.hide();
        // Home/Back and repeated taps can generate several accessibility events.
        // Keep one animation alive across the transition, on its own deadline.
        if(bubble.showing() || now-lastNotice<BreakBubble.LIFE+800) return;
        lastNotice=now;
        if(!bubble.showBreak(store,app) && store.until()>System.currentTimeMillis())
            Toast.makeText(this,bubble.getContentDescription(),Toast.LENGTH_LONG).show();
    }
    @Override public void onInterrupt() { resetWindows(); }
    private void disconnect() {
        resetWindows();
        if(registered) { unregisterReceiver(screen); registered=false; }
        if(live==this) { live=null; notifyDashboard(); }
    }
    @Override public boolean onUnbind(Intent intent) {
        disconnect();
        return super.onUnbind(intent);
    }
    @Override public void onDestroy() { disconnect(); worker.shutdown(); super.onDestroy(); }
}
