package app.loopi;

import android.app.Activity;
import android.content.*;
import android.content.pm.*;
import android.graphics.*;
import android.database.ContentObserver;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import java.io.*;

public final class MainActivity extends Activity {
    private Store store;
    private WebView web;
    private BreakBubble sample;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private boolean visible;
    private static final String BASE="https://loopi.invalid/";
    private final Runnable refresh=this::sync;
    private long waitingSince=-1;
    private boolean observing;
    // Settings providers and the service binding can settle after onResume. No background timer.
    private final Runnable settled=this::sync;
    private void recheckAfterReturn() {
        handler.removeCallbacks(settled);
        if(!visible) return;
        sync();
        handler.postDelayed(settled,350);
        handler.postDelayed(settled,1500);
        handler.postDelayed(settled,4000);
    }
    private final ContentObserver observer=new ContentObserver(handler) {
        @Override public void onChange(boolean selfChange) { sync(); }
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        store=new Store(this);
        web=new WebView(this);
        web.setBackgroundColor(0xffc8c3ff);
        web.setVerticalScrollBarEnabled(false);
        if(Build.VERSION.SDK_INT>=30) {
            getWindow().setDecorFitsSystemWindows(false);
            web.setOnApplyWindowInsetsListener((v,insets)->{
                Insets b=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                ((View)web.getParent()).setPadding(b.left,b.top,b.right,b.bottom);
                return insets;
            });
        }
        setContentView(web);
        WebSettings ws=web.getSettings();
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setBlockNetworkLoads(true);
        ws.setJavaScriptEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r) {
                String url=r.getUrl().toString();
                if(url.startsWith(BASE)) {
                    String file=url.substring(BASE.length());
                    String mime;
                    switch(file) {
                        case "index.html": mime="text/html"; break;
                        case "style.css": case "plan.css": mime="text/css"; break;
                        case "art.js": case "intro.js": case "main.js": mime="application/javascript"; break;
                        case "nunito.woff2": mime="font/woff2"; break;
                        default: return new WebResourceResponse("text/plain","UTF-8",null);
                    }
                    try { return new WebResourceResponse(mime,file.endsWith("woff2")?null:"UTF-8",getAssets().open(file)); }
                    catch(IOException ignored) {}
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
            @Override public void onPageFinished(WebView v,String url) { sync(); }
        });
        web.addJavascriptInterface(new Bridge(),"Device");
        web.loadUrl(BASE+"index.html");
        if(Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
    }

    private void sync() {
        handler.removeCallbacks(refresh);
        if(!visible) return;
        boolean bound=WatchService.live!=null;
        boolean configured=bound || Tracking.configured(this);
        long now=SystemClock.uptimeMillis();
        if(!configured || bound || !store.consent()) waitingSince=-1;
        else if(waitingSince<0) waitingSince=now;
        String status=Tracking.state(configured,bound,store.consent(),waitingSince>=0 && now-waitingSince>=7000);
        web.evaluateJavascript("window.sync && window.sync("+store.json(status)+")",null);
        long delay=Math.max(100,store.until()-System.currentTimeMillis()+50);
        if("connecting".equals(status)) delay=Math.min(delay,waitingSince+7000-now);
        handler.postDelayed(refresh,delay);
    }
    public final class Bridge {
        @JavascriptInterface public void save(int limit,int minutes,int mask,int position,boolean whole) {
            handler.post(()->{
                store.configure(limit,minutes,mask,position,whole);
                sync();
            });
        }
        @JavascriptInterface public void nextPlan(int limit,int minutes,int mask,boolean whole) {
            handler.post(()->{
                store.nextPlan(limit,minutes,mask,whole);
                sync();
            });
        }
        @JavascriptInterface public void cancelNextPlan() {
            handler.post(()->{ store.cancelNextPlan(); sync(); });
        }
        @JavascriptInterface public void position(int position) {
            handler.post(()->{ store.position(position); sync(); });
        }
        // Keep the private note separate from dashboard updates and counters.
        @JavascriptInterface public String feedback() {
            return getSharedPreferences("feedback",MODE_PRIVATE).getString("note","");
        }
        @JavascriptInterface public boolean saveFeedback(String value) {
            if(value==null || value.length()>1000) return false;
            SharedPreferences.Editor editor=getSharedPreferences("feedback",MODE_PRIVATE).edit();
            if(value.trim().isEmpty()) editor.remove("note");
            else editor.putString("note",value);
            return editor.commit();
        }
        @JavascriptInterface public void finishIntro() {
            handler.post(()->{ store.finishIntro(); sync(); });
        }
        @JavascriptInterface public void accessibility(boolean consent) {
            handler.post(()->{
                if(!visible || (consent && !store.planSet())) return;
                store.finishIntro();
                store.p.edit().putBoolean("consent",consent).apply();
                WatchService service=WatchService.live;
                if(service!=null) {
                    service.check();
                    if(!consent) service.disableSelf();
                } else if(consent && !Tracking.configured(MainActivity.this)) openAccessibility();
                sync();
            });
        }
        @JavascriptInterface public void settings() { handler.post(MainActivity.this::openAccessibility); }
        @JavascriptInterface public void recheck() { handler.post(MainActivity.this::recheckAfterReturn); }
        @JavascriptInterface public void openSetting(String page) {
            handler.post(()->{
                if(!visible || page==null) return;
                if(!AccessSettings.open(MainActivity.this,page)) settingsUnavailable();
                recheckAfterReturn();
            });
        }
        @JavascriptInterface public void music(boolean enabled) {
            handler.post(()->{
                if(!visible) return;
                store.p.edit().putBoolean("music",enabled).apply();
                if(WatchService.live!=null) WatchService.live.check();
                sync();
            });
        }
        @JavascriptInterface public void centerDance(boolean enabled) {
            handler.post(()->{
                if(!visible) return;
                store.p.edit().putBoolean("centerDance",enabled).apply();
                if(WatchService.live!=null) WatchService.live.updateCenterPreference();
                sync();
            });
        }
        @JavascriptInterface public void rhythm(int style,int tempo,boolean tapped) {
            long at=tapped?SystemClock.uptimeMillis():0;
            handler.post(()->{
                if(!visible) return;
                store.rhythm(style,tempo);
                if(WatchService.live!=null) WatchService.live.rhythm(at);
            });
        }
        @JavascriptInterface public void dance() {
            handler.post(()->{
                if(visible && WatchService.live!=null) WatchService.live.previewDance();
            });
        }
        @JavascriptInterface public void preview() {
            handler.post(()->{
                if(!visible) return;
                boolean ok=WatchService.live!=null && WatchService.live.preview();
                web.evaluateJavascript("window.positionResult && window.positionResult("+ok+")",null);
                if(!ok) sync();
            });
        }
        @JavascriptInterface public void previewBreak() {
            handler.post(()->{
                if(!visible) return;
                if(sample==null) sample=new BreakBubble(MainActivity.this);
                sample.preview(findViewById(android.R.id.content));
            });
        }
        @JavascriptInterface public void discover() {
            handler.post(()->{
                if(store.locked()) return;
                PackageManager pm=getPackageManager();
                Intent launcher=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
                int before=Store.names.size();
                for(ResolveInfo r:pm.queryIntentActivities(launcher,0)) {
                    ApplicationInfo a=r.activityInfo.applicationInfo;
                    if(a.category!=ApplicationInfo.CATEGORY_VIDEO && a.category!=ApplicationInfo.CATEGORY_SOCIAL) continue;
                    if(Store.app(a.packageName)>=0 || Store.names.size()>=30) continue;
                    String label=pm.getApplicationLabel(a).toString().replaceAll("[^\\p{L}\\p{N} ._-]","").trim();
                    if(!label.isEmpty()) store.register(a.packageName,label.substring(0,Math.min(32,label.length())));
                }
                sync();
                web.evaluateJavascript("window.discovered("+(Store.names.size()-before)+")",null);
            });
        }
        @JavascriptInterface public void exit() { handler.post(()->moveTaskToBack(true)); }
    }
    private void openAccessibility() {
        if(visible && !AccessSettings.accessibility(this)) settingsUnavailable();
    }
    private void settingsUnavailable() {
        android.widget.Toast.makeText(this,"Open Android Settings and choose Loopi in Apps.",
            android.widget.Toast.LENGTH_LONG).show();
    }
    private void back() { web.evaluateJavascript("window.goBack && window.goBack()",null); }
    @Override public void onBackPressed() { back(); }
    @Override protected void onResume() {
        super.onResume();
        visible=true;
        WatchService.listener=refresh;
        try {
            getContentResolver().registerContentObserver(
                Settings.Secure.getUriFor(Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES),false,observer);
            observing=true;
            getContentResolver().registerContentObserver(
                Settings.Secure.getUriFor(Settings.Secure.ACCESSIBILITY_ENABLED),false,observer);
        } catch(SecurityException ignored) {
            // Service callbacks and resume still work on restricted Android builds.
        }
        web.onResume();
        web.evaluateJavascript("window.loopiActive && window.loopiActive(true)",null);
        recheckAfterReturn();
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if(focused && visible) recheckAfterReturn();
    }
    @Override protected void onPause() {
        visible=false;
        if(sample!=null) sample.hideBubble();
        if(WatchService.listener==refresh) WatchService.listener=null;
        if(observing) {
            getContentResolver().unregisterContentObserver(observer);
            observing=false;
        }
        handler.removeCallbacks(settled);
        handler.removeCallbacks(refresh);
        web.evaluateJavascript("window.loopiActive && window.loopiActive(false)",null);
        web.onPause();
        super.onPause();
    }
    @Override protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        web.destroy();
        super.onDestroy();
    }
}
