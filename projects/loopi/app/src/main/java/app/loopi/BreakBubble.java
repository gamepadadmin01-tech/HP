package app.loopi;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.*;
import android.os.Build;
import android.os.SystemClock;
import android.view.*;
import android.widget.FrameLayout;
import java.text.DateFormat;
import java.util.Date;

/** Short-lived, touch-through break message. Owns its animation independently
 * of the player window, which normally disappears when Back/Home succeeds. */
final class BreakBubble extends View {
    static final long LIFE=5600;
    private final float d;
    private final WindowManager windows;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final BunnyFace bunny=new BunnyFace();
    private final Path shape=new Path(),star=new Path();
    private final RectF rect=new RectF();
    private final Typeface bold=Typeface.create("sans-serif-medium",Typeface.BOLD);
    private final Typeface round=Typeface.create("sans-serif",Typeface.BOLD);
    private final Shader sky=new LinearGradient(0,0,335,106,
        new int[]{0xff49316c,0xff281c43,0xff191526},null,Shader.TileMode.CLAMP);
    private long start,life;
    private long lastDraw,animationTime;
    private float safe,origin;
    private boolean showing;
    private String heading="",duration="",resume="",number="";
    private final Runnable end=this::hideBubble;

    BreakBubble(Context c) {
        super(c);
        d=getResources().getDisplayMetrics().density;
        windows=c.getSystemService(WindowManager.class);
        setClickable(false);
        setFocusable(false);
        setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        star.moveTo(0,-1.22f);
        star.quadTo(.15f,-.15f,1,0);
        star.quadTo(.15f,.15f,0,1.22f);
        star.quadTo(-.15f,.15f,-1,0);
        star.quadTo(-.15f,-.15f,0,-1.22f);
        star.close();
    }
    static String timeLeft(long millis) {
        if(millis<60000) return "Under 1 min";
        long minutes=(millis+59999)/60000;
        if(minutes<60) return minutes+" min";
        long h=minutes/60,m=minutes%60;
        return m==0 ? h+(h==1?" hour":" hours") : h+"h "+m+"m";
    }
    void message(int total,boolean reels,boolean whole,long remaining,String clock) {
        number=Integer.toString(total);
        heading=number+(reels?" Reels":" videos")+"! Nap time.";
        duration=timeLeft(remaining)+" time-out";
        resume=(whole?"App unlocks at ":reels?"Reels back at ":"Videos back at ")+clock;
        setContentDescription(heading+" "+duration+". "+resume);
    }

    boolean showing() { return showing; }
    private int widthPx() {
        return Math.min(Math.round(376*d),getResources().getDisplayMetrics().widthPixels-Math.round(16*d));
    }
    private void begin(long length) {
        start=SystemClock.uptimeMillis();
        lastDraw=-1;
        animationTime=0;
        life=length;
        showing=true;
        postDelayed(end,life);
        invalidate();
    }
    boolean showBreak(Store data,int app) {
        if(showing) return true;
        long remaining=data.until()-System.currentTimeMillis();
        if(remaining<=0) return false;
        boolean reels=app==0 || app==9;
        message(data.count(app),reels,data.whole(),remaining,
            DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(data.until())));
        if(data.position()==4) return false;
        safe=40;
        origin=data.position()==1?-1:data.position()==2?1:0;
        WindowManager.LayoutParams a=new WindowManager.LayoutParams(widthPx(),0,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE|
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN |
            WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,PixelFormat.TRANSLUCENT);
        a.gravity=Gravity.TOP|Gravity.CENTER_HORIZONTAL;
        a.layoutInDisplayCutoutMode=WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        if(Build.VERSION.SDK_INT>=30) {
            a.setFitInsetsTypes(0);
            try {
                WindowInsets wi=windows.getCurrentWindowMetrics().getWindowInsets();
                int top=wi.getInsetsIgnoringVisibility(WindowInsets.Type.statusBars()|WindowInsets.Type.displayCutout()).top;
                safe=Math.max(36,top/d+6);
            } catch (IllegalStateException|SecurityException ignored) {}
        }
        a.height=Math.round((safe+130)*d);
        try {
            windows.addView(this,a);
        } catch(WindowManager.BadTokenException|WindowManager.InvalidDisplayException|SecurityException ignored) {
            return false;
        }
        begin(Math.min(LIFE,remaining));
        return true;
    }
    // In-app sample uses the same artwork without needing the service or changing a limit.
    void preview(FrameLayout host) {
        if(showing) return;
        safe=38;
        origin=0;
        message(45,true,false,3600000,DateFormat.getTimeInstance(DateFormat.SHORT)
                .format(new Date(System.currentTimeMillis()+3600000)));
        host.addView(this,new FrameLayout.LayoutParams(widthPx(),Math.round((safe+130)*d),
                Gravity.TOP|Gravity.CENTER_HORIZONTAL));
        begin(LIFE);
    }
    void hideBubble() {
        if(!showing) return;
        showing=false;
        removeCallbacks(end);
        ViewParent parent=getParent();
        if(parent instanceof FrameLayout) ((FrameLayout)parent).removeView(this);
        else if(parent!=null) windows.removeViewImmediate(this);
    }
    // Window setup and the first traversal of the previous app can miss a
    // vsync. Start from the small pill on the first delivered frame. Recover
    // lost time while the card is open, keeping its original exit deadline.
    static long frameTime(long now,long previous,long visual,long length) {
        if(now>=length-510) return now;
        if(previous<0) return 0;
        long step=Math.max(0,now-previous);
        long catchUp=visual>=1370 ? (step+3)/4 : 0;
        return Math.min(now,visual+Math.min(32,step+catchUp));
    }
    @Override protected void onDraw(Canvas c) {
        if(!showing) return;
        long t=SystemClock.uptimeMillis()-start;
        boolean motion=ValueAnimator.areAnimatorsEnabled() && life>=1600;
        c.save();
        c.scale(d,d);
        animationTime=frameTime(t,lastDraw,animationTime,life);
        lastDraw=t;
        drawFrame(c,getWidth()/d,safe,origin,animationTime,life,motion);
        c.restore();
        // Sync to the display only for the short notice. The camera buddy
        // keeps its own low-power cadence.
        if(motion && showing && t<life) postInvalidateOnAnimation();
    }
    private static float clamp(float a) { return Math.max(0,Math.min(a,1)); }
    private static float ease(float a) { a=clamp(a);return a*a*(3-2*a); }
    private void color(int argb) {
        p.setShader(null);p.setStyle(Paint.Style.FILL);p.setColor(argb);
    }
    private void sparkle(Canvas c,float x,float y,float size,int tint) {
        c.save();c.translate(x,y);c.scale(size,size);color(tint);c.drawPath(star,p);c.restore();
    }
    private void label(Canvas c,String text,float x,float y,float size,float available,int tint,Typeface type) {
        color(tint);p.setTypeface(type);p.setTextSize(size);
        float measured=p.measureText(text);
        if(measured>available) p.setTextSize(size*available/measured);
        c.drawText(text,x,y,p);
    }
    // Coordinates in dp. The same renderer is exercised by the frame tests.
    void drawFrame(Canvas c,float w,float inset,float side,long elapsed,long length,boolean motion) {
        long t=motion?elapsed:1800;
        float entry=motion?ease((t-65)/525f):1;
        float exit=motion?ease((t-length+475)/425f):0;
        float open=entry*(1-exit);
        float reveal=motion?ease((t-310)/260f)*(1-ease((t-length+510)/180f)):1;
        float lift=motion?3*(float)Math.sin(entry*Math.PI*2)*entry*(1-exit):0;
        float y=4+(inset-4)*open+lift;
        float radius=17+12*open;
        float width=104+(w-8-104)*open;
        // Leave the lens clear until the capsule has moved below the cutout.
        float offset=side==0?-32:side*(w/2-60);
        float cx=w/2+offset*(1-open);
        float h=34+78*open;
        rect.set(cx-width/2,y,cx+width/2,y+h);
        c.save();
        color(0x210d071e);
        c.translate(0,4*open);c.drawRoundRect(rect,radius,radius,p);
        c.translate(0,-4*open);
        color(0xff100e16);
        c.drawRoundRect(rect,radius,radius,p);
        if(open>0) {
            p.setShader(sky);p.setAlpha(Math.round(255*open));
            c.drawRoundRect(rect,radius,radius,p);
            color(0x45e7d5ff);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(1.2f);
            c.drawRoundRect(rect,radius,radius,p);
        }
        shape.rewind();shape.addRoundRect(rect,radius,radius,Path.Direction.CW);c.clipPath(shape);
        c.translate(rect.left,rect.top);
        float localW=rect.width();
        float portrait=Math.min(107,w*.305f);
        float x=22+(portrait*.52f-22)*open;
        float breath=(float)Math.sin(t/490.);
        float bob=motion?breath*open:0;
        if(reveal>0) {
            c.save();
            c.translate(0,(1-reveal)*12);
            if(reveal<1) c.saveLayerAlpha(0,0,localW,114,(int)(255*reveal));
            else c.save();
            color(0xff563c82);c.drawCircle(portrait*.5f,59,portrait*.397f,p);
            color(0xff60468d);c.drawOval(-15,81,80,138,p);
            color(0xff735799);c.drawOval(22,89,108,141,p);
            color(0xff9977c7);c.drawOval(-17,96,64,133,p);
            float glow=motion?.92f+.16f*(float)Math.sin(t/320.):1;
            sparkle(c,16,33,4*glow,0xffffe6a4);
            sparkle(c,portrait-10,20,3.5f*glow,0xffffd582);
            sparkle(c,portrait-6,88,3*glow,0xffffe29b);
            sparkle(c,20,84,2.8f,0xfff5d6ff);
            sparkle(c,localW-21,20,4.2f*glow,0xffedd6ff);
            sparkle(c,localW-30,13,2.2f,0xfffddca1);
            float tx=portrait+6,space=w-8-tx-15;
            label(c,heading,tx,30,14,space-12,0xffe2ccff,round);
            label(c,duration,tx,59,23,space,0xfffff9f1,bold);
            color(0xff44365f);
            p.setTextSize(13);p.setTypeface(round);
            float chip=Math.min(space,35+p.measureText(resume));
            c.drawRoundRect(tx,70,tx+chip,97,14,14,p);
            float lx=tx+14;
            color(0xffffda88);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(1.6f);
            c.drawCircle(lx,81,3.2f,p);
            color(0xffffda88);c.drawRoundRect(lx-5,81,lx+5,89,2,2,p);
            color(0xff684a5c);c.drawCircle(lx,84.7f,1.1f,p);
            label(c,resume,tx+25,88,13,chip-33,0xfff8edff,round);
            c.restore();
            c.restore();
        }
        float scale=1+(portrait/41-1)*open;
        c.save();
        c.translate(x,17+39*open+bob*1.6f);
        c.scale(scale,scale);
        c.translate(-20.5f,-17);
        float yawn=motion?ease((t-430)/310f)*(1-ease((t-1020)/350f)):0;
        bunny.drawNap(c,t,yawn);
        c.restore();
        if(open<.40f) {
            int opacity=Math.round(255*clamp(1-open/.40f));
            label(c,number,x+21*scale,22+39*open,15,28,(opacity<<24)|0xe3dfff,round);
        }
        c.restore();
    }
}
