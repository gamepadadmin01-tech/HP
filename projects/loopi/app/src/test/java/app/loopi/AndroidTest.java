package app.loopi;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;
import android.accessibilityservice.AccessibilityService;
import android.content.*;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.view.accessibility.*;
import android.webkit.WebView;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import org.robolectric.android.controller.ActivityController;
import java.time.Duration;
import org.json.JSONObject;

@RunWith(RobolectricTestRunner.class)
@Config(sdk={34,36})
public class AndroidTest {
    Store store;
    Context context;
    WatchService service;
    ActivityController<MainActivity> screen;
    WebView web;
    void advance(int ms) { shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms)); }
    void configure(String enabled) {
        Settings.Secure.putString(context.getContentResolver(),Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,enabled);
        advance(5);
    }
    void launch() {
        screen=Robolectric.buildActivity(MainActivity.class).setup();
        ViewGroup content=screen.get().findViewById(android.R.id.content);
        web=(WebView)content.getChildAt(0);
    }
    MainActivity.Bridge bridge() { return (MainActivity.Bridge)shadowOf(web).getJavascriptInterface("Device"); }
    void status(String name) {
        String script=shadowOf(web).getLastEvaluatedJavascript();
        assertTrue("expected "+name+" in "+script,script.contains("\"status\":\""+name+"\""));
    }
    void connect() {
        service=Robolectric.buildService(WatchService.class).create().get();
        service.reader=Runnable::run;
        service.onServiceConnected();
    }
    @Before public void setup() {
        context=RuntimeEnvironment.getApplication();
        store=new Store(context);
        store.p.edit().clear().commit();
        store.refresh();
        configure("");
    }
    @After public void finish() {
        if(screen!=null) screen.pause().stop().destroy();
        if(service!=null) service.onDestroy();
    }
    @Test public void settingsFirstRequiresConsentThenConfirmsWhileOpen() {
        configure("other.app/.Other:app.loopi/.WatchService");
        connect();
        launch();
        status("confirm");
        assertFalse(store.consent());
        bridge().save(25,480,1,0,false);
        bridge().accessibility(true);
        advance(100);
        status("on");
        assertTrue(store.consent());
        assertNull(shadowOf(screen.get()).getNextStartedActivity());
        service.onUnbind(null);
        configure("");
        status("off");
    }
    @Test public void delayAndRebindUpdateOpenDashboard() {
        launch();
        status("off");
        bridge().save(25,480,1,0,false);
        bridge().accessibility(true);
        advance(100);
        assertEquals(Settings.ACTION_ACCESSIBILITY_SETTINGS,shadowOf(screen.get()).getNextStartedActivity().getAction());
        screen.pause();
        assertNull(WatchService.listener);
        configure("app.loopi/app.loopi.WatchService");
        screen.resume();
        status("connecting");
        advance(7200);
        status("reconnect");
        connect();
        status("on");
        configure("");
        service.onUnbind(null);
        status("off");
        service.onServiceConnected();
        status("on");
    }
    @Test public void batteryGrantAndDenialAreIndependentFromCounting() {
        PowerManager power=context.getSystemService(PowerManager.class);
        String pkg=context.getPackageName();
        shadowOf(power).setIgnoringBatteryOptimizations(pkg,false);
        store.p.edit().putBoolean("consent",true).apply();
        connect();
        launch();
        status("on");
        assertTrue(shadowOf(web).getLastEvaluatedJavascript().contains("\"battery\":\"optimized\""));
        assertNull(shadowOf(screen.get()).getNextStartedActivity());
        assertFalse("Never ask to bypass Android battery optimization",AccessSettings.open(screen.get(),"power"));
        bridge().openSetting("details");
        advance(10);
        Intent detailsBefore=shadowOf(screen.get()).getNextStartedActivity();
        assertNotEquals(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,detailsBefore.getAction());
        assertEquals("package:"+pkg,detailsBefore.getDataString());
        screen.pause().resume();
        advance(5000);
        status("on");
        assertTrue(shadowOf(web).getLastEvaluatedJavascript().contains("\"battery\":\"optimized\""));
        assertNull("A refusal must never reopen settings",shadowOf(screen.get()).getNextStartedActivity());
        shadowOf(power).setIgnoringBatteryOptimizations(pkg,true);
        screen.pause().resume();
        status("on");
        assertTrue(shadowOf(web).getLastEvaluatedJavascript().contains("\"battery\":\"allowed\""));
        bridge().openSetting("details");
        advance(30);
        Intent details=shadowOf(screen.get()).getNextStartedActivity();
        assertNotEquals(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,details.getAction());
        assertEquals("package:"+pkg,details.getDataString());
        shadowOf(power).setIgnoringBatteryOptimizations(pkg,false);
    }
    @Test public void delayedPowerPolicyAndRestrictedBackgroundRefreshWithoutReopening() {
        PowerManager power=context.getSystemService(PowerManager.class);
        android.app.ActivityManager manager=context.getSystemService(android.app.ActivityManager.class);
        shadowOf(power).setIgnoringBatteryOptimizations(context.getPackageName(),false);
        launch();
        status("off");
        assertEquals("optimized",AccessSettings.battery(context));
        shadowOf(power).setIgnoringBatteryOptimizations(context.getPackageName(),true);
        advance(500);
        assertTrue(shadowOf(web).getLastEvaluatedJavascript().contains("\"battery\":\"allowed\""));
        shadowOf(manager).setBackgroundRestricted(true);
        advance(1500);
        assertTrue(shadowOf(web).getLastEvaluatedJavascript().contains("\"battery\":\"restricted\""));
        status("off");
        assertNull(shadowOf(screen.get()).getNextStartedActivity());
        shadowOf(manager).setBackgroundRestricted(false);
        shadowOf(power).setIgnoringBatteryOptimizations(context.getPackageName(),false);
    }
    @Test public void accessSettingsTargetOnlyLoopiAndHandleSettingsLag() {
        launch();
        store.configure(25,480,1,0,false);
        bridge().accessibility(true);
        advance(20);
        Intent access=shadowOf(screen.get()).getNextStartedActivity();
        assertEquals(Settings.ACTION_ACCESSIBILITY_SETTINGS,access.getAction());
        assertEquals(new ComponentName(context,WatchService.class).flattenToString(),
            access.getStringExtra(":settings:fragment_args_key"));
        screen.pause().resume();
        status("off");
        // Simulate a manufacturer which updates the value without notifying our observer.
        context.getContentResolver().unregisterContentObserver(
            org.robolectric.util.ReflectionHelpers.getField(screen.get(),"observer"));
        configure("other.app/.Service: app.loopi/.WatchService ");
        advance(450);
        status("connecting");
        connect();
        status("on");
        bridge().openSetting("info");
        advance(10);
        Intent info=shadowOf(screen.get()).getNextStartedActivity();
        assertEquals(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,info.getAction());
        assertEquals("package:app.loopi",info.getDataString());
        assertFalse(AccessSettings.open(screen.get(),"untrusted"));
        screen.pause();
        bridge().openSetting("details");
        advance(5000);
        assertNull(shadowOf(screen.get()).getNextStartedActivity());
        screen.resume();
        status("on");
    }
    public static class LimitedSettings extends android.app.Activity {
        final java.util.List<Intent> attempted=new java.util.ArrayList<>();
        @Override public void startActivity(Intent intent) {
            attempted.add(intent);
            if(intent.getComponent()!=null || intent.getPackage()!=null ||
                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS.equals(intent.getAction())) {
                throw new SecurityException("Unavailable on this phone");
            }
            if(!Settings.ACTION_APPLICATION_DETAILS_SETTINGS.equals(intent.getAction())) {
                throw new ActivityNotFoundException();
            }
        }
    }
    @Test public void vendorScreensAndBlockedRequestsFallBackToLoopiAppInfo() {
        org.robolectric.shadows.ShadowBuild.setBrand("POCO");
        try(ActivityController<LimitedSettings> activity=Robolectric.buildActivity(LimitedSettings.class).setup()) {
            LimitedSettings limited=activity.get();
            assertTrue(AccessSettings.xiaomi());
            for(String page:new String[]{"details","autostart","saver"}) {
                limited.attempted.clear();
                assertTrue(AccessSettings.open(limited,page));
                Intent first=limited.attempted.get(0);
                if("details".equals(page)) assertNotEquals(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,first.getAction());
                if("autostart".equals(page)) assertEquals("com.miui.securitycenter",first.getComponent().getPackageName());
                if("saver".equals(page)) assertEquals("app.loopi",first.getStringExtra("package_name"));
                Intent last=limited.attempted.get(limited.attempted.size()-1);
                assertEquals(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,last.getAction());
                assertEquals("package:app.loopi",last.getDataString());
            }
        }
    }
    @Test public void cameraPreviewDoesNotCount() {
        store.p.edit().putBoolean("consent",true).apply();
        connect();
        launch();
        status("on");
        assertTrue(service.preview());
        advance(5100);
        assertEquals(0,store.total());
        store.configure(10,420,1,4);
        assertFalse(service.preview());
        bridge().accessibility(false);
        advance(100);
        assertFalse(store.consent());
        assertFalse(service.preview());
    }
    @Test public void exactComponentAndConsent() {
        configure("app.loopi/.WatchServiceOther:other.app/.WatchService");
        assertFalse(Tracking.configured(context));
        assertEquals("off",Tracking.state(false,false,true,false));
        assertEquals("confirm",Tracking.state(false,true,false,false));
        assertEquals("on",Tracking.state(false,true,true,false));
        assertEquals("connecting",Tracking.state(true,false,true,false));
    }
    @Test public void restartAndReset() throws Exception {
        store.configure(3,10,3,4);
        int b=store.bonus();
        for(int i=0;i<3+b;i++)store.add(0);
        Store next=new Store(context);
        assertTrue(next.locked());
        assertEquals(b,next.bonus());
        long deadline=next.until();
        next.configure(100,999,1,2);
        assertEquals(deadline,next.until());
        assertEquals(3,next.mask());
        assertEquals(3,next.limit());
        next.p.edit().putLong("until",System.currentTimeMillis()-1).apply();
        JSONObject data=new JSONObject(next.json("on"));
        assertFalse(data.getBoolean("locked"));
        assertEquals(0,data.getJSONArray("counts").getInt(0));
        assertEquals(3+b,data.getJSONArray("days").getInt(6));
    }
    private void startInstagramBreak() {
        store.configure(1,420,1,4,false);
        store.p.edit().putInt("bonus",1).putLong("until",System.currentTimeMillis()+3600000).apply();
        store.add(0);
        store.add(0);
        assertTrue(store.locked(0));
    }
    @Test public void queuedPlanReplacesAnotherAndStartsOnlyAtReset() throws Exception {
        startInstagramBreak();
        long deadline=store.until();
        launch();
        bridge().nextPlan(9,480,3,false);
        bridge().nextPlan(23,0,2,true);
        advance(50);
        Store restored=new Store(context);
        restored.nextPlan(0,540,3,false);
        restored.nextPlan(12,1440,3,false);
        restored.nextPlan(12,540,0,false);
        JSONObject plan=new JSONObject(restored.json("off")).getJSONObject("nextPlan");
        assertEquals(23,plan.getInt("limit"));
        assertEquals(0,plan.getInt("minutes"));
        assertEquals(2,plan.getInt("mask"));
        assertTrue(plan.getBoolean("whole"));
        assertTrue(restored.locked(0));
        assertEquals(1,restored.mask());
        assertEquals(1,restored.limit());
        assertFalse(restored.whole());
        assertEquals(deadline,restored.until());
        assertEquals(420,restored.minutes());
        assertEquals(1,restored.bonus());
        assertEquals(2,restored.count(0));
        restored.p.edit().putLong("until",1L).apply();
        restored.refresh();
        assertFalse(restored.locked());
        assertEquals(0,restored.total());
        assertEquals(0,restored.count(0));
        assertEquals(2,restored.mask());
        assertTrue(restored.whole());
        assertEquals(23,restored.limit());
        assertEquals(0,restored.minutes());
        assertEquals(4,restored.position());
        assertEquals(java.time.LocalTime.MIDNIGHT,java.time.Instant.ofEpochMilli(restored.until())
            .atZone(java.time.ZoneId.systemDefault()).toLocalTime());
        int bonus=restored.bonus();
        JSONObject current=new JSONObject(restored.json("off"));
        assertFalse(current.has("nextPlan"));
        assertEquals(2,current.getJSONArray("days").getInt(6));
        assertEquals(bonus,restored.bonus());
    }
    @Test public void resavingCurrentPlanCancelsPendingChanges() throws Exception {
        startInstagramBreak();
        store.nextPlan(99,300,3,true);
        assertTrue(new JSONObject(store.json("off")).has("nextPlan"));
        store.nextPlan(1,420,1,false);
        assertFalse(new JSONObject(store.json("off")).has("nextPlan"));
        assertTrue(store.locked(0));
        store.p.edit().putLong("until",1L).apply();
        store.refresh();
        assertFalse(store.locked());
        assertEquals(1,store.limit());
        assertEquals(420,store.minutes());
        assertEquals(1,store.mask());
        assertFalse(store.whole());
        store.nextPlan(12,360,3,true);
        assertEquals(12,store.limit());
        assertEquals(360,store.minutes());
        assertFalse(new JSONObject(store.json("off")).has("nextPlan"));
    }
    @Test public void cancellationAndPositionDoNotUndoAnExpiredPlan() throws Exception {
        startInstagramBreak();
        launch();
        bridge().nextPlan(19,540,2,true);
        bridge().cancelNextPlan();
        advance(50);
        assertFalse(new JSONObject(store.json("off")).has("nextPlan"));
        assertTrue(store.locked(0));
        bridge().nextPlan(19,540,2,true);
        advance(50);
        store.p.edit().putLong("until",1L).apply();
        bridge().cancelNextPlan();
        bridge().position(2);
        bridge().position(42);
        advance(50);
        assertFalse(store.locked());
        assertEquals(2,store.position());
        assertEquals(19,store.limit());
        assertTrue(store.whole());
        assertEquals(2,store.mask());
        assertEquals(540,store.minutes());
        assertFalse(new JSONObject(store.json("off")).has("nextPlan"));
    }
    @Test public void firstEventAfterResetSeesNewlySelectedApp() {
        startInstagramBreak();
        store.p.edit().putBoolean("consent",true).apply();
        store.nextPlan(10,540,2,false);
        connect();
        advance(500);
        store.p.edit().putLong("until",1L).apply();
        inspect("com.google.android.youtube","reel_player_page_container",0);
        assertEquals(2,store.mask());
        assertEquals(0,store.count(0));
        assertEquals(1,store.count(1));
        assertTrue(shadowOf(service).getGlobalActionsPerformed().isEmpty());
    }
    void inspect(String pkg,String id,int index) {
        sendWindow(pkg,id,index);
        advance(650);
    }
    void sendWindow(String pkg,String id,int index) {
        AccessibilityNodeInfo root=AccessibilityNodeInfo.obtain();
        root.setPackageName(pkg);
        root.setViewIdResourceName(pkg+":id/"+id);
        root.setVisibleToUser(true);
        shadowOf(service).setRootInActiveWindow(root);
        AccessibilityEvent event=AccessibilityEvent.obtain(index<0?AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED:AccessibilityEvent.TYPE_VIEW_SCROLLED);
        event.setPackageName(pkg);
        event.setClassName("androidx.viewpager.widget.ViewPager");
        if(index>=0) event.setScrollDeltaY(700);
        event.setFromIndex(index);event.setToIndex(index);event.setItemCount(8);
        service.onAccessibilityEvent(event);
    }
    @Test public void rapidInstagramReopenWaitsForPlayerThenReattaches() {
        store.p.edit().putBoolean("consent",true).apply();
        connect();
        String ig="com.instagram.android";
        String player="clips_viewer_view_pager";
        inspect(ig,player,0);
        assertTrue(service.island.attached());
        inspect("launcher","home",-1);
        assertFalse(service.island.attached());
        sendWindow(ig,player,-1);
        advance(65);
        assertFalse(service.island.attached());
        sendWindow("launcher","transition",-1);
        advance(110);
        assertFalse(service.island.attached());
        assertEquals(1,store.total());
        sendWindow(ig,player,-1);
        advance(360);
        assertTrue(service.island.attached());
        int count=store.total();
        // Duplicate player events and the old reaction's end must leave it attached.
        inspect(ig,player,-1);
        advance(2350);
        assertTrue(service.island.attached());
        assertEquals(count,store.total());
        assertFalse(service.bubble.showing());
        service.onInterrupt();
        assertFalse(service.island.attached());
    }
    @Test public void breakMessageSurvivesExitButDoesNotStackOrRestart() {
        store.configure(1,420,1,0,false);
        store.p.edit().putBoolean("consent",true).putInt("bonus",1)
            .putLong("until",System.currentTimeMillis()+3600000).apply();
        connect();
        String ig="com.instagram.android";
        inspect(ig,"clips_viewer_root",0);
        inspect(ig,"clips_viewer_root",1);
        assertTrue(service.bubble.showing());
        assertFalse(service.island.attached());
        assertTrue(service.bubble.getContentDescription().toString().contains("2 Reels!"));
        assertTrue(service.bubble.getContentDescription().toString().contains("1 hour time-out"));
        Object first=service.bubble.getParent();
        inspect(ig,"feed_tab",-1);
        inspect("launcher","home",-1);
        inspect(ig,"clips_viewer_root",1);
        assertSame(first,service.bubble.getParent());
        assertTrue(service.bubble.showing());
        advance(3500);
        assertFalse(service.bubble.showing());
        assertEquals(2,store.total());
    }
    @Test public void wholeAppBreakCanBeCancelledAndHonoursHiddenPosition() {
        store.configure(1,420,1,0,true);
        store.p.edit().putBoolean("consent",true).putInt("total",2).putInt("bonus",1)
            .putLong("until",System.currentTimeMillis()+3600000).apply();
        connect();
        inspect("com.instagram.android","feed_tab",-1);
        assertTrue(service.bubble.showing());
        assertTrue(service.bubble.getContentDescription().toString().contains("App unlocks at"));
        service.onInterrupt();
        assertFalse(service.bubble.showing());
        store.configure(1,420,1,4,true);
        inspect("com.instagram.android","feed_tab",-1);
        assertFalse(service.bubble.showing());
    }
    @Test public void sampleNeverChangesCountsOrAccess() {
        launch();
        bridge().previewBreak();
        advance(100);
        ViewGroup host=screen.get().findViewById(android.R.id.content);
        assertEquals(2,host.getChildCount());
        bridge().previewBreak();
        advance(100);
        assertEquals(2,host.getChildCount());
        screen.pause();
        assertEquals(1,host.getChildCount());
        screen.resume();
        assertEquals(0,store.total());
        assertFalse(store.consent());
    }
    @Test public void coldBreakStartsClosedAndRecoversWithoutExtendingTheDeadline() {
        long time=BreakBubble.frameTime(57,-1,0,5600);
        assertEquals(0,time);
        time=BreakBubble.frameTime(206,57,time,5600);
        assertEquals(32,time);
        long previous=206;
        for (long now=222;now<5100;now+=16) {
            long next=BreakBubble.frameTime(now,previous,time,5600);
            assertTrue(next>=time && next-time<=32 && next<=now);
            time=next;
            previous=now;
        }
        assertEquals(previous,time);
        assertEquals(5550,BreakBubble.frameTime(5400+150,5400,5380,5600));
        assertEquals(1450,BreakBubble.frameTime(1450,1300,1200,1700));
    }
    @Test public void noticeDurationUsesRealRemainingTime() {
        assertEquals("Under 1 min",BreakBubble.timeLeft(20000));
        assertEquals("15 min",BreakBubble.timeLeft(14*60000+1));
        assertEquals("1 hour",BreakBubble.timeLeft(3600000));
        assertEquals("2 hours",BreakBubble.timeLeft(7200000));
        assertEquals("2h 5m",BreakBubble.timeLeft(7500000));
    }
    @Test public void planRequiredBeforeConsentAndTimeCanBeChanged() throws Exception {
        launch();
        assertFalse(store.introDone());
        assertFalse(store.whole());
        assertFalse(store.planSet());
        bridge().save(45,1440,3,1,false);
        bridge().save(45,0,0,1,false);
        bridge().accessibility(true);
        advance(50);
        assertFalse(store.planSet());
        assertFalse(store.consent());
        assertNull(shadowOf(screen.get()).getNextStartedActivity());
        bridge().save(20,0,3,2,false);
        advance(50);
        assertTrue(new Store(context).planSet());
        assertEquals(0,store.minutes());
        assertEquals(3,store.mask());
        assertEquals(2,store.position());
        assertEquals(java.time.LocalTime.MIDNIGHT,java.time.Instant.ofEpochMilli(store.until()).atZone(java.time.ZoneId.systemDefault()).toLocalTime());
        store.add(0);
        int bonus=store.bonus();
        bridge().finishIntro();
        advance(50);
        assertTrue(new Store(context).introDone());
        assertFalse(store.consent());
        assertNull(shadowOf(screen.get()).getNextStartedActivity());
        bridge().save(30,450,1,0,true);
        advance(50);
        assertTrue(new JSONObject(store.json("off")).getBoolean("whole"));
        assertEquals(30,store.limit());
        assertEquals(450,new Store(context).minutes());
        assertEquals(java.time.LocalTime.of(7,30),java.time.Instant.ofEpochMilli(store.until()).atZone(java.time.ZoneId.systemDefault()).toLocalTime());
        assertEquals(bonus,store.bonus());
        assertEquals(1,store.count(0));
        assertFalse(store.consent());
    }
    @Test public void feedbackIsPrivateEditableAndOptional() {
        launch();
        String note="My feedback 🐰\n</textarea>";
        assertTrue(bridge().saveFeedback(note));
        screen.pause().stop().destroy();
        launch();
        assertEquals(note,bridge().feedback());
        assertFalse(bridge().saveFeedback("x".repeat(1001)));
        assertEquals(note,bridge().feedback());
        assertFalse(store.json("off").contains("My feedback"));
        assertTrue(bridge().saveFeedback("Edited"));
        assertEquals("Edited",bridge().feedback());
        assertTrue(bridge().saveFeedback(""));
        assertEquals("",bridge().feedback());
        assertFalse(store.consent());
        assertFalse(store.planSet());
        assertNull(shadowOf(screen.get()).getNextStartedActivity());
    }
    @Test public void upgradePreservesOldBreak() {
        store.p.edit().clear().putBoolean("consent",true).putInt("total",50)
            .putLong("until",System.currentTimeMillis()+120000).commit();
        Store upgraded=new Store(context);
        assertTrue(upgraded.whole());
        assertTrue(upgraded.introDone());
        assertTrue(upgraded.locked());
        upgraded.configure(10,600,3,1,false);
        assertTrue(upgraded.whole());
        assertEquals(50,upgraded.total());
    }
    @Test public void feedOnlyExitsViewerAndLeavesMessagesAlone() {
        store.configure(1,420,1,4,false);
        store.p.edit().putBoolean("consent",true).putInt("bonus",1).apply();
        assertFalse(new Store(context).whole());
        connect();
        String ig="com.instagram.android";
        inspect(ig,"clips_viewer_view_pager",0);
        inspect(ig,"clips_viewer_view_pager",1);
        assertTrue(store.locked());
        store.configure(100,420,1,4,true);
        assertFalse(store.whole());
        inspect(ig,"direct_inbox",-1);
        inspect(ig,"feed_tab",-1);
        inspect(ig,"reel_like",-1);
        java.util.List<Integer> actions=shadowOf(service).getGlobalActionsPerformed();
        assertEquals(java.util.Arrays.asList(AccessibilityService.GLOBAL_ACTION_BACK),actions);
        inspect(ig,"clips_viewer_root",1);
        inspect(ig,"direct_thread",-1);
        assertEquals(java.util.Arrays.asList(AccessibilityService.GLOBAL_ACTION_BACK,AccessibilityService.GLOBAL_ACTION_BACK),shadowOf(service).getGlobalActionsPerformed());
        assertEquals(2,store.total());
        store.p.edit().putLong("until",1L).apply();
        inspect(ig,"clips_viewer_root",0);
        assertEquals(1,store.total());
        assertFalse(store.locked());
    }
    void playerUpdate(int percent, int eventType, int index, int dx, int dy) {
        playerUpdate(percent,eventType,index,dx,dy,700);
    }
    void playerUpdate(int percent, int eventType, int index, int dx, int dy, int delay) {
        String ig="com.instagram.android";
        AccessibilityNodeInfo root=AccessibilityNodeInfo.obtain();
        root.setPackageName(ig);
        root.setViewIdResourceName(ig+":id/clips_viewer_scrubber");
        root.setVisibleToUser(true);
        root.setRangeInfo(AccessibilityNodeInfo.RangeInfo.obtain(0,0,100,percent));
        shadowOf(service).setRootInActiveWindow(root);
        AccessibilityEvent event=AccessibilityEvent.obtain(eventType);
        event.setPackageName(ig);
        event.setClassName("androidx.viewpager.widget.ViewPager");
        event.setFromIndex(index);
        event.setToIndex(index);
        event.setItemCount(12);
        event.setScrollDeltaX(dx);
        event.setScrollDeltaY(dy);
        service.onAccessibilityEvent(event);
        advance(delay);
    }
    @Test public void fiveMinutesOfReplaysThenOneSwipeAddsOneView() throws Exception {
        store.configure(40,420,1,4,false);
        store.p.edit().putBoolean("consent",true).putLong("until",System.currentTimeMillis()+3600000L).apply();
        connect();
        playerUpdate(0,AccessibilityEvent.TYPE_VIEW_SCROLLED,3,0,640);
        // Twenty 15-second plays, with continuous progress updates.
        for(int tick=1;tick<=600;tick++) {
            playerUpdate((tick%30)*100/30,AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,-1,0,0,500);
            assertEquals("progress update "+tick,1,store.total());
        }
        // Instagram emits multiple events for both pages during one swipe.
        int scroll=AccessibilityEvent.TYPE_VIEW_SCROLLED;
        playerUpdate(4,scroll,3,0,474,125);
        playerUpdate(5,scroll,3,0,436,125);
        playerUpdate(0,scroll,4,0,849,125);
        playerUpdate(1,scroll,4,0,641,700);
        playerUpdate(5,scroll,4,0,9);
        playerUpdate(10,AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,-1,0,0);
        JSONObject saved=new JSONObject(new Store(context).json("on"));
        assertEquals(2,store.total());
        assertEquals(2,saved.getJSONArray("counts").getInt(0));
        assertEquals(2,saved.getJSONArray("days").getInt(6));
        assertFalse(store.locked());
    }
    @Test public void reelLoopsDoNotSpendAllowanceOrTriggerBreak() throws Exception {
        store.configure(1,420,1,4,false);
        store.p.edit().putBoolean("consent",true).putInt("bonus",1).apply();
        connect();
        for(int play=0;play<5;play++) {
            for(int pct:new int[]{0,35,60,92})
                playerUpdate(pct,AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,-1,0,0);
            assertEquals(1,store.total());
        }
        playerUpdate(0,AccessibilityEvent.TYPE_VIEW_SELECTED,3,0,0);
        playerUpdate(2,AccessibilityEvent.TYPE_VIEW_SCROLLED,4,0,0);
        playerUpdate(5,AccessibilityEvent.TYPE_VIEW_SCROLLED,5,300,0);
        inspect("com.instagram.android","comment_sheet",-1);
        advance(3100);
        playerUpdate(6,AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,-1,0,0);
        assertEquals(1,store.total());
        JSONObject info=new JSONObject(store.json("on"));
        assertEquals(1,info.getJSONArray("counts").getInt(0));
        assertEquals(1,info.getJSONArray("days").getInt(6));
        assertFalse(store.locked());
        assertTrue(shadowOf(service).getGlobalActionsPerformed().isEmpty());
        playerUpdate(1,AccessibilityEvent.TYPE_VIEW_SCROLLED,1,0,723);
        assertEquals(2,store.total());
        assertTrue(store.locked());
        assertEquals(java.util.Arrays.asList(AccessibilityService.GLOBAL_ACTION_BACK),
            shadowOf(service).getGlobalActionsPerformed());
    }
    @Test public void notificationShadeDoesNotRestartReelOrSpendLastView() {
        store.configure(1,420,1,0,false);
        store.p.edit().putBoolean("consent",true).putInt("bonus",1).apply();
        connect();
        int scroll=AccessibilityEvent.TYPE_VIEW_SCROLLED;
        int content=AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED;
        playerUpdate(14,scroll,3,0,640);
        assertTrue(service.island.attached());
        for(int i=0;i<3;i++) {
            inspect("com.android.systemui","notification_shade",-1);
            assertFalse(service.island.attached());
            advance(1800);
            playerUpdate(34,content,-1,0,0);
            assertEquals(1,store.total());
            assertTrue(service.island.attached());
            assertFalse(service.bubble.showing());
            assertTrue(shadowOf(service).getGlobalActionsPerformed().isEmpty());
        }
        playerUpdate(35,scroll,3,0,240);
        assertEquals(1,store.total());
        playerUpdate(0,scroll,4,0,1210);
        assertEquals(2,store.total());
        assertTrue(service.bubble.showing());
    }
    @Test public void rhythmPersistsWithoutTouchingVideoBudget() throws Exception {
        store.p.edit().putBoolean("consent",true).apply();
        connect();
        launch();
        assertEquals(120,store.bpm());
        for(int style=0;style<=5;style++) {
            bridge().rhythm(style,96,true);
            if(style==0) {
                advance(30);
                assertFalse("Tapping tempo should not open an overlay",service.island.attached());
                bridge().dance();
            }
            advance(510);
            assertTrue(service.island.attached());
            assertEquals(style,new Store(context).danceStyle());
        }
        store.rhythm(8,70);
        store.rhythm(0,400);
        assertEquals(96,new Store(context).bpm());
        assertEquals(5,store.danceStyle());
        advance(6050);
        assertFalse(service.island.attached());
        assertEquals(0,store.total());
    }
    private android.media.AudioManager playMusic() {
        store.p.edit().putBoolean("consent",true).putBoolean("music",true).apply();
        connect();
        android.media.AudioManager audio=context.getSystemService(android.media.AudioManager.class);
        shadowOf(audio).setIsMusicActive(true);
        return audio;
    }
    private void touchMusic() {
        long t=SystemClock.uptimeMillis();
        MotionEvent e=MotionEvent.obtain(t,t,MotionEvent.ACTION_OUTSIDE,0,0,0);
        assertFalse("The original player must retain the touch",service.island.dispatchTouchEvent(e));
        e.recycle();
    }
    @Test public void musicGrowsAfterTwoSecondsThenShrinksAndRearms() {
        android.media.AudioManager audio=playMusic();
        inspect("com.spotify.music","player",-1);
        Island buddy=service.island;
        assertTrue(buddy.attached());
        WindowManager.LayoutParams lp=(WindowManager.LayoutParams)buddy.getLayoutParams();
        int tiny=lp.width;
        assertTrue((lp.flags&WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE)!=0);
        assertTrue((lp.flags&WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH)!=0);
        touchMusic();
        advance(1999);
        assertFalse(buddy.centered());
        advance(2);
        assertTrue(buddy.centered());
        advance(480);
        assertTrue(lp.width>tiny);
        assertEquals(Gravity.CENTER,lp.gravity);
        advance(10000);
        assertTrue(buddy.centered());
        touchMusic();
        assertFalse(buddy.centered());
        advance(250);
        assertEquals(tiny,lp.width);
        advance(1700);
        touchMusic();
        advance(1990);
        assertFalse(buddy.centered());
        advance(80);
        assertTrue(buddy.centered());
        touchMusic(); // Reverse the transition while the bunny is still moving.
        advance(250);
        assertEquals(tiny,lp.width);
        shadowOf(audio).setIsMusicActive(false);
        advance(2100);
        assertFalse(buddy.centered());
        assertFalse(buddy.attached());
        assertEquals(0,store.total());
    }
    @Test public void musicCenterRespectsOtherAppsTheScreenAndUserChoice() {
        playMusic();
        inspect("com.apple.android.music","player",-1);
        advance(2500);
        assertTrue(service.island.centered());
        inspect("com.android.settings","settings",-1);
        advance(3500);
        assertFalse(service.island.centered());
        inspect("com.miui.home","home",-1);
        advance(2500);
        assertTrue(service.island.centered());
        launch();
        bridge().centerDance(false);
        advance(600);
        assertFalse(store.centerDance());
        assertFalse(service.island.centered());
        inspect("com.spotify.music","player",-1);
        advance(3000);
        assertFalse(service.island.centered());
        assertTrue(service.island.attached());
        bridge().centerDance(true);
        advance(2800);
        assertTrue(service.island.centered());
        context.sendBroadcast(new Intent(Intent.ACTION_SCREEN_OFF));
        advance(3200);
        assertFalse(service.island.attached());
        assertFalse(service.island.centered());
        assertEquals(0,store.total());
    }
    @Test public void androidAudioCategoryAndScrollingAlsoWork() {
        playMusic();
        android.content.pm.PackageInfo info=new android.content.pm.PackageInfo();
        info.packageName="example.audio.player";
        info.applicationInfo=new android.content.pm.ApplicationInfo();
        info.applicationInfo.packageName=info.packageName;
        info.applicationInfo.category=android.content.pm.ApplicationInfo.CATEGORY_AUDIO;
        shadowOf(context.getPackageManager()).installPackage(info);
        inspect(info.packageName,"player",-1);
        advance(2300);
        assertTrue(service.island.centered());
        sendWindow(info.packageName,"playlist",0);
        advance(1990);
        assertFalse(service.island.centered());
        advance(50);
        assertTrue(service.island.centered());
        inspect("com.instagram.android","clips_viewer_root",0);
        assertFalse(service.island.centered());
        assertEquals(1,store.total());
        assertTrue(shadowOf(service).getGlobalActionsPerformed().isEmpty());
    }
    @Test public void musicIsOptionalAndNeverCountsOrOverridesBreaks() throws Exception {
        store.p.edit().putBoolean("consent",true).apply();
        connect();
        android.media.AudioManager audio=context.getSystemService(android.media.AudioManager.class);
        shadowOf(audio).setIsMusicActive(true);
        String spotify="com.spotify.music";
        inspect(spotify,"player",-1);
        assertFalse(service.island.attached());
        store.p.edit().putBoolean("music",true).apply();
        inspect(spotify,"player",-1);
        assertTrue(service.island.attached());
        inspect(spotify,"player",-1);
        advance(305000);
        assertTrue(service.island.attached());
        service.rhythm(SystemClock.uptimeMillis());
        advance(9000);
        assertTrue(service.island.attached());
        assertEquals(0,store.total());
        shadowOf(audio).setIsMusicActive(false);
        inspect(spotify,"player",-1);
        assertFalse(service.island.attached());
        shadowOf(audio).setIsMusicActive(true);
        inspect(spotify,"player",-1);
        assertTrue(service.island.attached());
        inspect("launcher","home",-1);
        assertTrue(service.island.attached());
        shadowOf(audio).setIsMusicActive(false);
        inspect("launcher","home",-1);
        assertFalse(service.island.attached());
        shadowOf(audio).setIsMusicActive(true);
        inspect("launcher","home",-1);
        assertFalse(service.island.attached());
        store.p.edit().putInt("total",60).apply();
        inspect(spotify,"player",-1);
        assertTrue(service.island.attached());
        assertTrue(store.locked());
        inspect("com.instagram.android","clips_viewer_root",0);
        assertTrue(service.bubble.showing());
        service.previewDance();
        assertFalse(service.island.attached());
        assertEquals(java.util.Arrays.asList(AccessibilityService.GLOBAL_ACTION_BACK),
            shadowOf(service).getGlobalActionsPerformed());
        assertEquals(60,store.total());
    }
    @Test public void leavingInstagramFromShadeEndsSession() {
        store.p.edit().putBoolean("consent",true).apply();
        connect();
        inspect("com.instagram.android","clips_viewer_root",3);
        inspect("com.android.systemui","notification_shade",-1);
        inspect("launcher","home",-1);
        assertFalse(service.island.attached());
        inspect("com.instagram.android","clips_viewer_root",0);
        assertEquals(2,store.total());
    }
    @Test public void staleViewerCannotDismissInboxDuringBreak() {
        store.configure(1,420,1,4,false);
        store.p.edit().putBoolean("consent",true).putInt("bonus",1).putInt("total",2).apply();
        connect();
        java.util.List<Runnable> work=new java.util.ArrayList<>();
        service.reader=work::add;
        inspect("com.instagram.android","clips_viewer_view_pager",0);
        inspect("com.instagram.android","direct_inbox",-1);
        work.remove(0).run();
        advance(200);
        work.remove(0).run();
        advance(200);
        assertTrue(shadowOf(service).getGlobalActionsPerformed().isEmpty());
        assertEquals(2,store.total());
    }
    @Test public void delayedScanCannotCountAfterLeavingInstagram() {
        store.p.edit().putBoolean("consent",true).putInt("position",4).apply();
        assertEquals(1,store.mask());
        connect();
        java.util.List<Runnable> work=new java.util.ArrayList<>();
        service.reader=work::add;
        inspect("com.instagram.android","clips_viewer_view_pager",0);
        assertEquals(1,work.size());
        inspect("app.loopi","dashboard",-1);
        work.get(0).run();
        advance(350);
        assertEquals(0,store.total());
        assertTrue(shadowOf(service).getGlobalActionsPerformed().isEmpty());
    }
    @Test public void instagramOnlySurvivesProcessRestart() {
        store.configure(1,420,1,4,true);
        store.p.edit().putBoolean("consent",true).putInt("bonus",1).apply();
        connect();
        inspect("com.instagram.android","feed_tab",-1);
        inspect("com.google.android.youtube","reel_player_page_container",0);
        assertEquals(0,store.total());
        inspect("com.instagram.android","clips_viewer_view_pager",0);
        assertEquals(1,store.total());
        service.onDestroy();
        connect();
        inspect("com.instagram.android","clips_viewer_view_pager",1);
        assertEquals(2,store.total());
        assertTrue(store.locked());
        assertEquals(Integer.valueOf(AccessibilityService.GLOBAL_ACTION_HOME),shadowOf(service).getGlobalActionsPerformed().get(0));
        inspect("com.instagram.android","feed_tab",-1);
        assertEquals(2,shadowOf(service).getGlobalActionsPerformed().size());
        store.p.edit().putLong("until",1L).apply();
        inspect("com.instagram.android","clips_viewer_view_pager",0);
        assertEquals(1,store.total());
        assertFalse(store.locked());
    }
    @Test public void switchingToShortsDuringBreakEntryDoesNotWaitForInstagram() {
        store.configure(1,420,3,0,false);
        store.p.edit().putBoolean("consent",true).putInt("bonus",2)
                .putInt("total",2).putInt("count0",2).apply();
        connect();
        sendWindow("com.instagram.android","clips_viewer_root",0);
        advance(300);
        assertTrue(service.bubble.showing());
        assertEquals(3,store.count(0));
        assertTrue(store.locked(0));
        sendWindow("com.instagram.android","feed_tab",-1);
        advance(60);
        sendWindow("com.google.android.youtube","reel_player_page_container",0);
        advance(240);
        assertEquals(1,store.count(1));
        assertFalse(service.bubble.showing());
        assertTrue(service.island.attached());
        advance(800);
        assertEquals(1,store.count(1));
        assertEquals(java.util.Arrays.asList(AccessibilityService.GLOBAL_ACTION_BACK),
            shadowOf(service).getGlobalActionsPerformed());
    }
    @Test public void instagramLockDoesNotBlockShortsAfterUpgrade() throws Exception {
        store.configure(40,420,3,0,false);
        store.p.edit().putBoolean("consent",true).putInt("bonus",10)
                .putInt("total",50).putInt("count0",50).apply();
        connect();
        inspect("com.google.android.youtube","reel_player_page_container",0);
        assertTrue(service.island.attached());
        assertTrue(shadowOf(service).getGlobalActionsPerformed().isEmpty());
        assertEquals(1,store.count(1));
        assertEquals(51,store.total());
        assertEquals(1,new JSONObject(store.json("on")).getInt("locks"));
        inspect("com.instagram.android","clips_viewer_root",0);
        assertTrue(service.bubble.getContentDescription().toString().contains("50 Reels"));
        assertEquals(1,shadowOf(service).getGlobalActionsPerformed().size());
        inspect("com.google.android.youtube","reel_player_page_container",1);
        assertEquals(2,store.count(1));
        assertEquals(1,shadowOf(service).getGlobalActionsPerformed().size());
        assertTrue(store.locked(0));
        assertFalse(store.locked(1));
        assertEquals(50,store.count(0));
    }
    @Test public void foregroundFeedsAndEnforcement() {
        store.configure(1,420,3,4,true);
        store.p.edit().putInt("bonus",2).apply();
        connect();
        inspect("com.instagram.android","clips_viewer_root",-1);
        assertEquals(0,store.total());
        store.p.edit().putBoolean("consent",true).apply();
        service.check();
        inspect("com.instagram.android","clips_viewer_root",0);
        assertEquals(1,store.total());
        inspect("com.instagram.android","clips_viewer_root",0);
        assertEquals(1,store.total());
        inspect("com.instagram.android","clips_viewer_root",1);
        assertEquals(2,store.total());
        inspect("com.google.android.youtube","reel_player_page_container",0);
        assertFalse(store.locked());
        assertEquals(3,store.total());
        inspect("com.google.android.youtube","reel_player_page_container",1);
        inspect("com.google.android.youtube","reel_player_page_container",2);
        assertTrue(store.locked(1));
        assertFalse(store.locked(0));
        assertEquals(1,service.lastCounted);
        java.util.List<Integer> actions=shadowOf(service).getGlobalActionsPerformed();
        assertEquals(Integer.valueOf(AccessibilityService.GLOBAL_ACTION_BACK),actions.get(0));
        assertEquals(Integer.valueOf(AccessibilityService.GLOBAL_ACTION_HOME),actions.get(1));
        inspect("app.loopi","home",-1);
        assertEquals(2,shadowOf(service).getGlobalActionsPerformed().size());
        inspect("com.instagram.android","messages",-1);
        assertEquals(2,shadowOf(service).getGlobalActionsPerformed().size());
        inspect("com.google.android.youtube","feed_tab",-1);
        assertEquals(3,shadowOf(service).getGlobalActionsPerformed().size());
        store.p.edit().putLong("until",1).apply();
        inspect("com.instagram.android","clips_viewer_root",0);
        assertEquals(1,store.total());
        assertFalse(store.locked());
    }
}
