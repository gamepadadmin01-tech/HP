package app.loopi;

import android.content.Context;
import android.graphics.*;
import android.os.*;
import android.view.*;
import android.view.WindowManager.LayoutParams;

/** Tiny touch-through window. No bitmaps, sensors, network or playback polling. */
final class Island extends View {
    static final int MUSIC=18;
    private int bpm=120,style,shuffle=1;
    private long downbeat,phrase=-1;
    void rhythm(int next,int tempo,long tap) {
        if(style!=next) phrase=-1;
        style=next;
        bpm=tempo;
        downbeat=tap;
        if(shown && mood==MUSIC) invalidate();
    }
    private final WindowManager wm;
    private final float d;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final BunnyFace bunny=new BunnyFace();
    private final DanceStage stage;
    void watchTouches(Runnable onActivity) { stage.watch(onActivity); }
    boolean centered() { return stage.centered(); }
    void expand(boolean big) { if(shown && mood==MUSIC) stage.expand(big); }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        // Only an outside-down notification. Never consume the player's controls.
        if(shown && mood==MUSIC && event.getActionMasked()==MotionEvent.ACTION_OUTSIDE) stage.outside();
        return false;
    }
    private int mood, position=-1;
    private float countX=92;
    private String count="";
    private boolean shown;
    private int reaction=-1, number=-1;
    private long until,attachedAt;
    private final Runnable tick=this::invalidate;
    private final Runnable settle=()->{reaction=-1; invalidate();};
    void react(int index) {
        if(!shown || !android.animation.ValueAnimator.areAnimatorsEnabled()) return;
        reaction=index;
        until=SystemClock.uptimeMillis()+1700;
        removeCallbacks(settle);
        postDelayed(settle,1700);
        invalidate();
    }
    Island(Context c) {
        super(c);
        wm=c.getSystemService(WindowManager.class);
        d=getResources().getDisplayMetrics().density;
        stage=new DanceStage(this,wm,d);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        paint.setTypeface(Typeface.DEFAULT_BOLD);
        paint.setStrokeCap(Paint.Cap.ROUND);
    }
    void show(int next,int total,int pos) {
        if(pos==4) { hide(); return; }
        boolean dance=next==MUSIC;
        if(pos!=position || dance!=(mood==MUSIC)) hide();
        if(shown && getParent()==null) hide();
        if(shown && number==total && mood==next) return;
        removeCallbacks(settle);
        reaction=-1;
        mood=next; number=total; count=Integer.toString(total); position=pos;
        if(shown) { invalidate(); return; }
        countX=dance?106:92;
        LayoutParams p=new LayoutParams(Math.round((dance?134:112)*d),Math.round((dance?44:34)*d),
            LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,LayoutParams.FLAG_NOT_FOCUSABLE |
            LayoutParams.FLAG_NOT_TOUCHABLE | LayoutParams.FLAG_LAYOUT_IN_SCREEN,PixelFormat.TRANSLUCENT);
        p.flags|=LayoutParams.FLAG_HARDWARE_ACCELERATED;
        if(dance) p.flags|=LayoutParams.FLAG_NOT_TOUCH_MODAL;
        p.layoutInDisplayCutoutMode=LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        p.gravity=Gravity.TOP | (pos==1?Gravity.LEFT:pos==2?Gravity.RIGHT:Gravity.CENTER_HORIZONTAL);
        p.x=pos==1||pos==2 ? Math.round(14*d):0;
        p.y=Math.round(d*(pos==3?38:3));
        if(Build.VERSION.SDK_INT>=30) {
            p.setFitInsetsTypes(0);
            try {
            DisplayCutout cut=wm.getCurrentWindowMetrics().getWindowInsets().getDisplayCutout();
            if(cut!=null && pos==0) {
                Rect r=cut.getBoundingRectTop();
                int mid=wm.getCurrentWindowMetrics().getBounds().centerX();
                if(!r.isEmpty() && r.left<mid+56*d && r.right>mid-56*d) {
                    if(r.width()<=34*d && Math.abs(mid-r.centerX())<25*d) {
                        // Put both the face and number to the left of the lens.
                        // The right side of a centered punch hole often carries network icons.
                        // HyperOS shows its own Now Playing capsule over the lens.
                        // Keep the dance beside it, clear of the clock and playback controls.
                        boolean side=dance && ("POCO".equalsIgnoreCase(Build.BRAND)
                            || "Xiaomi".equalsIgnoreCase(Build.MANUFACTURER));
                        float lens=side?134:dance?106:number>=100?89:84;
                        p.width=Math.round((side?75:lens+20)*d);
                        p.x=r.centerX()-mid+p.width/2-Math.round(lens*d);
                        p.y=Math.max(0,r.centerY()-p.height/2);
                        if(side && r.centerX()-134*d<67*d) {
                            p.x=0;
                            p.y=r.bottom+Math.round(2*d);
                        }
                        countX=side?61:dance?70:number>=100?55:53;
                    } else p.y=r.bottom+Math.round(2*d);
                }
            }
            } catch(IllegalStateException | SecurityException ignored) { /* use centered placement */ }
        }
        if(dance) stage.bind(p);
        attachedAt=SystemClock.uptimeMillis();
        phrase=-1;
        try { wm.addView(this,p); shown=true; invalidate(); } catch(WindowManager.BadTokenException | WindowManager.InvalidDisplayException | SecurityException ignored) { shown=false; }
    }
    boolean attached() { return shown; }
    void hide() {
        stage.clear();
        reaction=-1;
        removeCallbacks(tick);
        removeCallbacks(settle);
        if(shown) { shown=false; if(getParent()!=null) wm.removeViewImmediate(this); }
    }
    @Override protected void onDetachedFromWindow() {
        stage.clear();
        removeCallbacks(tick);
        removeCallbacks(settle);
        shown=false;
        reaction=-1;
        super.onDetachedFromWindow();
    }
    @Override protected void onDraw(Canvas c) {
        if(!shown) return;
        c.save();
        c.scale(d,d);
        float h=getHeight()/d;
        paint.setColor(mood==MUSIC?0xff1b112c:0xff100e16);
        if(!stage.drawing()) c.drawRoundRect(0,0,getWidth()/d,h,h/2,h/2,paint);
        paint.setColor(0xffe3dfff);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTextSize(count.length()>2?12:15);
        long now=SystemClock.uptimeMillis();
        boolean animate=android.animation.ValueAnimator.areAnimatorsEnabled();
        if(mood==MUSIC) {
            double beats=animate?(now-(downbeat>0?downbeat:attachedAt))*bpm/60000.0:0;
            long group=(long)(beats/8);
            if(style==0 && group!=phrase) {
                phrase=group;
                shuffle=1+(shuffle+java.util.concurrent.ThreadLocalRandom.current().nextInt(4))%5;
            }
            int move=style==0?shuffle:style;
            if(stage.drawing()) {
                c.restore();
                stage.draw(c,bunny,beats,move,now);
            } else {
                bunny.dance(c,countX,beats,move);
                c.restore();
            }
            // A song can last several minutes. Avoid redrawing a tiny
            // animation at the maximum rate on high-refresh displays.
            removeCallbacks(tick);
            if(shown && animate) {
                if(stage.travelling()) postOnAnimation(tick);
                else postOnAnimationDelayed(tick,move==3?44:stage.centered()?23:30);
            }
            return;
        }
        c.drawText(count,countX,22,paint);
        int face=reaction>=0 && now<until?reaction:mood;
        bunny.draw(c,face,animate?now-attachedAt:0);
        c.restore();
        removeCallbacks(tick);
        // Smooth the short wave on arrival, then return to the idle cadence.
        if(shown && animate) postDelayed(tick,reaction>=0?60:face>=6 && face<=9?200:125);
    }
}
