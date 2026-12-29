package app.loopi;

import android.animation.ValueAnimator;
import android.graphics.*;
import android.os.*;
import android.view.*;
import android.view.WindowManager.LayoutParams;

/** Moves the same touch-through music window. Only the short trip needs the full display. */
final class DanceStage {
    private final Island view;
    private final WindowManager wm;
    private final Paint ink=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int[] origin=new int[2];
    private final Runnable finish=this::settle;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final float density;
    private int width,height,x,y,gravity,side;
    private float start;
    private long began,duration;
    private boolean large,moving;
    private Runnable activity;
    private LayoutParams params;

    DanceStage(Island view,WindowManager wm,float density) {
        this.view=view;
        this.wm=wm;
        this.density=density;
        ink.setStrokeCap(Paint.Cap.ROUND);
    }
    void bind(LayoutParams p) {
        params=p;
        width=p.width; height=p.height; x=p.x; y=p.y; gravity=p.gravity;
        if(activity!=null) p.flags|=LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH;
    }
    void clear() {
        main.removeCallbacks(finish);
        large=moving=false;
        params=null;
        activity=null;
    }
    boolean centered() { return large; }
    boolean travelling() { return moving; }
    boolean drawing() { return large || moving; }
    void watch(Runnable next) {
        activity=next;
        if(params==null) return;
        if(activity!=null) params.flags|=LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH;
        else params.flags&=~LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH;
        update();
    }
    void outside() {
        if(activity!=null) activity.run();
    }
    private void update() {
        if(params==null || view.getParent()==null) return;
        try { wm.updateViewLayout(view,params); view.invalidate(); }
        catch(IllegalArgumentException | SecurityException | WindowManager.BadTokenException
                | WindowManager.InvalidDisplayException unavailable) { view.hide(); }
    }
    private float progress(long now) {
        if(!moving) return large?1:0;
        float f=Math.min(1f,Math.max(0f,(now-began)/(float)duration));
        float eased=1-(1-f)*(1-f)*(1-f);
        return start+((large?1:0)-start)*eased;
    }
    void expand(boolean target) {
        if(large==target || params==null || view.getParent()==null) return;
        long now=SystemClock.uptimeMillis();
        if(!drawing()) {
            view.getLocationOnScreen(origin);
            android.util.DisplayMetrics screen=view.getResources().getDisplayMetrics();
            side=Math.max(1,Math.round(Math.min(326*density,Math.min(.86f*screen.widthPixels,.78f*screen.heightPixels))));
        }
        start=progress(now);
        began=now; large=target;
        main.removeCallbacks(finish);
        if(!ValueAnimator.areAnimatorsEnabled()) { settle(); return; }
        duration=large?430:185;
        moving=true;
        params.width=params.height=LayoutParams.MATCH_PARENT;
        params.gravity=Gravity.TOP|Gravity.LEFT;
        params.x=params.y=0;
        update();
        if(params!=null) main.postDelayed(finish,duration);
    }
    private void settle() {
        moving=false;
        if(params==null) return;
        params.width=large?side:width;
        params.height=large?side:height;
        params.gravity=large?Gravity.CENTER:gravity;
        params.x=large?0:x; params.y=large?0:y;
        update();
    }

    // Native vectors and reusable paint. The dance clock and style continue through the trip.
    void draw(Canvas c,BunnyFace bunny,double beats,int move,long now) {
        float f=progress(now);
        float fromX=origin[0]+27*density, fromY=origin[1]+22*density;
        float dx=fromX+(view.getWidth()*.5f-fromX)*f;
        float dy=fromY+(view.getHeight()*.5f-fromY)*f;
        float size=density+(side/68f-density)*f;
        if(moving && large) {
            float travel=(now-began)/(float)duration;
            size*=1+.055f*(float)Math.sin(Math.PI*travel);
            dx+=density*15*(float)Math.sin(Math.PI*f);
        }
        c.save();
        c.translate(dx,dy);
        c.scale(size,size);
        double t=beats*Math.PI;
        float pulse=(float)Math.cos(2*t),swing=(float)Math.sin(t);
        int tint=move==4?0xffffcf61:move==5?0xffff9dc3:move==2?0xff77efd6:move==3?0xff9bdcff:0xffc3a3ff;
        // A floating record with an inset ring, two miniature notes and pulsing footlights.
        ink.setStyle(Paint.Style.FILL);
        ink.setColor(0xdd201832);
        c.drawCircle(0,0,28.4f+.42f*pulse,ink);
        ink.setColor(tint);
        ink.setAlpha(185);
        ink.setStrokeWidth(.72f);
        ink.setStyle(Paint.Style.STROKE);
        c.drawCircle(0,0,28+.42f*pulse,ink);
        ink.setStyle(Paint.Style.FILL);
        for(int i=-1;i<=1;i+=2) {
            c.save();
            c.translate(i*(26.5f+1.1f*swing),5+i*2.7f*swing);
            c.rotate(14*i+7*swing);
            ink.setColor(i>0?0xfff8b5d9:tint);
            c.drawOval(-1.8f,0,1.1f,2.3f,ink);
            ink.setStrokeWidth(1);
            c.drawLine(.7f,1,.7f,-3.2f,ink);
            c.drawLine(.7f,-3.2f,2.9f,-2.3f,ink);
            c.restore();
        }
        for(int i=-4;i<=4;i++) {
            float bx=i*2.8f;
            float h=1.1f+(float)(1+Math.cos(t*2+i*.96))*1.45f;
            ink.setColor(Math.abs(i)%2==0?tint:0xffffaecf);
            c.drawRoundRect(bx-.86f,21.5f-h,bx+.86f,21.5f+h,.86f,.86f,ink);
        }
        c.translate(-27,-22);
        bunny.dance(c,-1,beats,move);
        c.restore();
    }
}
