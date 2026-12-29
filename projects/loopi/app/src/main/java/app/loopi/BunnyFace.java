package app.loopi;

import android.graphics.*;

/** A 40 x 34 dp sprite, drawn in-place. All reusable drawing objects live here. */
final class BunnyFace {
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path=new Path();
    private static final int INK=0xff40283d, ROSE=0xffffa3b5, WHITE=0xfffffbf6,
        PLUM=0xff67415c, HONEY=0xffffdc69, RED=0xffef507c, LILAC=0xffcebaff;

    BunnyFace() {
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
    }
    private void fill(int color) {
        p.setColor(color);p.setStyle(Paint.Style.FILL);
    }
    private void oval(Canvas c,int color,float x,float y,float w,float h) {
        fill(color);
        c.drawOval(x-w,y-h,x+w,y+h,p);
    }
    private void arc(Canvas c,int color,float x,float y,float cx,float cy,float ex,float ey,float width) {
        p.setColor(color);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(width);
        path.rewind();path.moveTo(x,y);path.quadTo(cx,cy,ex,ey);c.drawPath(path,p);
    }
    private void heart(Canvas c,float x,float y,float scale) {
        c.save();c.translate(x,y);c.scale(scale,scale);
        fill(RED);path.rewind();path.moveTo(0,3.3f);
        path.cubicTo(-7,-1,-2,-5.5f,0,-2);path.cubicTo(2,-5.5f,7,-1,0,3.3f);
        c.drawPath(path,p);oval(c,WHITE,-1.7f,-1.6f,.7f,.5f);c.restore();
    }
    private void sparkle(Canvas c,float x,float y,float size) {
        c.save();c.translate(x,y);c.scale(size,size);
        fill(HONEY);path.rewind();path.moveTo(0,-3.5f);
        path.quadTo(.4f,-.4f,3,0);path.quadTo(.4f,.4f,0,3.5f);
        path.quadTo(-.4f,.4f,-3,0);path.quadTo(-.4f,-.4f,0,-3.5f);
        c.drawPath(path,p);c.restore();
    }
    private void eye(Canvas c,int m,int side,boolean blink,float gaze,float breath) {
        float x=side*6.1f;
        if(m==12) { heart(c,x,.2f,1);return; }
        if(m==16) {
            arc(c,INK,x-1.8f,-1.7f,x,0,x+1.8f,1.7f,1.5f);
            arc(c,INK,x+1.8f,-1.7f,x,0,x-1.8f,1.7f,1.5f);return;
        }
        if(blink || m==9 || m==8 || m==1 || m==13 || m==15 || (m==17||m==7) && side<0) {
            boolean smile=m==1||m==13||m==15||m==17;
            arc(c,INK,x-2.3f,.3f,x,smile?-3.8f:2.8f,x+2.3f,.3f,1.7f);
        } else if(m==11 || m==6 || m==7) {
            oval(c,INK,x+gaze,.7f,1.7f,m==11?1:1.65f);
            arc(c,INK,x-2.6f,-.6f,x,-.7f,x+2.6f,-.6f,1.5f);
        } else {
            float w=m==10?3.65f:m==2||m==3?3.2f:2.65f;
            oval(c,INK,x+gaze,-.35f,w,w*1.12f);
            if(m==10) sparkle(c,x+gaze,-.5f,.78f+breath*.15f);
            else {
                oval(c,PLUM,x+gaze,1.1f,1.6f,.8f);
                oval(c,Color.WHITE,x+gaze-.85f,-1.4f,w*.4f,w*.39f);
                oval(c,Color.WHITE,x+gaze+.9f,.9f,.45f,.45f);
            }
        }
        if(m==5 || m==4 || m==2 || m==11) {
            float a=m==4?-1:m==11?0:1;
            arc(c,INK,x-1.7f,-5-side*a*.6f,x,-5.4f,x+1.7f,-5+side*a*.6f,1.05f);
        }
    }

    // Time-based pose, independent of display refresh. Beat zero is a downbeat.
    void dance(Canvas c,float center,double beats,int style) {
        double t=beats*Math.PI;
        float side=(float)Math.sin(t-.65),beat=.5f+.5f*(float)Math.cos(2*t);
        float lift=1-beat,soft=(float)Math.sin(t*.5);
        boolean nap=style==3,party=style==4,love=style==5,hop=style==2;
        int accent=nap?0xff9bdcff:love?0xffff92c0:party?0xffffcd59:hop?0xff69ebd3:0xffc3a3ff;
        float tilt=nap?soft*11:love?side*13:party?side*19:hop?side*7:side*15;
        float drop=nap?soft*1.5f:hop?3.7f*beat:party?2.9f*beat:2.2f*beat;
        float swing=nap?1:party?3.6f:love?2.5f:hop?3:2;
        // Headphones, feet and ears have separate pivots.
        c.save();
        c.translate(27+side*swing,25+drop);
        c.rotate(tilt);
        float squash=nap?0:.085f*beat;
        c.scale(1+squash*.55f,1-squash);
        for(int s=-1;s<=1;s+=2) {
            c.save();c.translate(s*6,-8);
            float ear=nap?55+soft*7:hop?19+38*beat:party?32+26*(float)Math.sin(2*t-.8+s*.5):25+15*beat;
            c.rotate(s*ear+side*10);
            oval(c,WHITE,0,-5,4.3f,9.6f);
            oval(c,0xffff9fb3,0,-5.9f,2.25f,6.6f);
            c.restore();
        }
        arc(c,accent,-16,-1,0,-27,16,-1,3);
        oval(c,0xffffd9e1,0,0,16,11.8f);
        oval(c,WHITE,0,-.85f,15.9f,11.3f);
        for(int s=-1;s<=1;s+=2) {
            float x=s*6.4f;
            oval(c,0xffffb0c3,s*10,2.3f,3.8f,2.4f);
            oval(c,0xffffecf0,s*10-.7f,1.65f,1,.57f);
            if(nap) arc(c,INK,x-2.5f,-1,x,2.5f,x+2.5f,-1,1.8f);
            else if(love) heart(c,x,-1,.9f+beat*.2f);
            else if(party || (hop && beat>.7f)) arc(c,INK,x-2.5f,0,x,-5.2f,x+2.5f,0,2);
            else {
                oval(c,INK,x,-1,3.2f,3.65f);
                oval(c,PLUM,x,-.1f,2.1f,1.7f);
                oval(c,WHITE,x-1,-2.45f,1.28f,1.26f);
                oval(c,WHITE,x+1.2f,.12f,.63f,.63f);
            }
            oval(c,INK,s*16,0,4.35f,6.45f);
            oval(c,accent,s*16,0,3.45f,5.7f);
            oval(c,0xff795397,s*16.4f,.3f,1.85f,3.7f);
            oval(c,WHITE,s*16.4f,-1.2f,.65f,1.25f);
        }
        if(nap) oval(c,INK,0,3.1f,1.65f,1.5f+beat);
        else if(party || hop) {
            oval(c,INK,0,3,2.95f,2.1f+beat);
            oval(c,ROSE,0,4,1.8f,.95f+beat*.4f);
        } else {
            arc(c,INK,-3,2,-1.5f,5.6f,0,2,1.3f);
            arc(c,INK,0,2,1.5f,5.6f,3,2,1.3f);
        }
        for(int s=-1;s<=1;s+=2) {
            float x=s*(love?5.1f:9.5f);
            float y=nap?9:love?8-beat*2:8.7f-(party?8:4)*Math.max(0,s*side);
            oval(c,0xffffdae4,x,y,4.4f,4.2f);
            oval(c,WHITE,x,y-.6f,4.1f,3.75f);
            oval(c,ROSE,x,y,1.95f,1.5f);
            oval(c,ROSE,x-1.4f,y-2,.6f,.63f);oval(c,ROSE,x+1.4f,y-2,.6f,.63f);
        }
        c.restore();
        if(nap) {
            fill(accent);p.setTextSize(9.5f);p.setTypeface(Typeface.DEFAULT_BOLD);
            c.drawText("z",47,12+2*soft,p);
        } else if(love) {
            heart(c,49,10+side*2,.92f+beat*.32f);
            heart(c,7,13-side*2,.65f+lift*.31f);
        } else {
            sparkle(c,49,10+side,1+beat*.55f);
            sparkle(c,7,14-side*2,.63f+lift*.47f);
        }
        if(center<0) return; // The big dance has its own stage lights.
        int bars=center<65?1:2;
        for(int i=-bars;i<=bars;i++) {
            float phase=.5f+.5f*(float)Math.cos(2*t-i*(hop?1.15:.72));
            float h=2.2f+(nap?5:12-Math.abs(i)*2)*phase;
            float x=center+i*5.6f;
            fill(i==0?HONEY:Math.abs(i)==1?ROSE:accent);
            c.drawRoundRect(x-2,22-h,x+2,22+h,2,2,p);
        }
    }

    void draw(Canvas c,int m,long tick) {
        draw(c,m,tick,m==8?1:0);
    }
    void drawNap(Canvas c,long tick,float yawn) {
        draw(c,tick<430?7:9,tick,yawn);
    }
    private void draw(Canvas c,int m,long tick,float yawn) {
        c.save();
        float wave=(float)Math.sin(tick/340.);
        float bob=(float)Math.sin(tick/(m>=6&&m<=9?760.:420.));
        float twitch=(float)Math.max(0,Math.sin(tick/220.)-.65)*2.85f;
        boolean sleepy=m>=6 && m<=9;
        float excited=(m==1||m==13||m==14)?(float)Math.abs(Math.sin(tick/164.)):0;
        float gaze=(float)Math.sin(tick/980.)*(m==11?1.2f:.45f);
        c.translate(20.5f+(m==16?1.4f*wave:0),20.1f+bob*.54f-excited*1.7f);
        c.rotate(m==10?-9:m==11?8:m==7?9*bob:m==2?wave*7:m==16?wave*13:wave*2.5f);
        for(int side=-1;side<=1;side+=2) {
            c.save();c.translate(side*5,-5);
            c.rotate(side*((sleepy?46:m==11?55:21)+side*5*wave+(side==1?14*twitch:0)));
            oval(c,WHITE,0,-4.5f,3.6f,8.55f);
            oval(c,ROSE,0,-5.5f,1.72f,4.8f);c.restore();
        }
        c.save();c.translate(0,-8);c.rotate(wave*8);
        c.rotate(28);oval(c,0xffa7df80,.65f,-2.8f,1.55f,3.3f);
        c.rotate(-74);oval(c,0xffc5ee95,-.25f,-2.45f,1.45f,2.8f);c.restore();
        oval(c,0xffffe2df,0,0,14.85f,10.6f);
        oval(c,WHITE,0,-.65f,14.7f,10);
        boolean blink=tick%4000>3810;
        for(int side=-1;side<=1;side+=2) {
            oval(c,ROSE,side*10,2.8f,m==15?4.1f:3.15f,m==15?2.4f:1.8f);
            oval(c,0xffffe6ec,side*10-.8f,2.55f,.6f,.55f);
            eye(c,m,side,blink,gaze,bob);
        }
        if(m==3 || m==5 || yawn>0 || m==10 || m==1 || m==13) {
            float h=yawn>0?.55f+(2.25f+bob*1.25f)*yawn:m==13?2.25f+excited:1.8f;
            float w=yawn>0?2.15f-.25f*yawn:m==13||m==1?2.9f:1.9f;
            oval(c,INK,0,3.4f,w,h);
            oval(c,ROSE,0,3.4f+h*.42f,w*.6f,h*.35f*(sleepy?yawn:1));
        } else if(sleepy || m==11 || m==4) arc(c,INK,-1.8f,3,0,m==11?3:4,1.8f,3,1.15f);
        else {
            arc(c,INK,-2.85f,2.35f,-1.35f,4.8f,0,2.35f,1.18f);
            arc(c,INK,0,2.35f,1.35f,4.8f,2.85f,2.35f,1.18f);
        }
        for(int s=-1;s<=1;s+=2) {
            c.save();c.translate(s*7,8.3f);
            if(m==14 && s==1){c.translate(4,-4);c.rotate(35*wave);}
            if(m==15 || m==13)c.translate(-s*2,-2+excited);
            oval(c,0xffdfa9b8,0,0,3.8f,2.9f);
            oval(c,WHITE,0,.45f,3.5f,2.65f);
            oval(c,ROSE,0,.65f,1.6f,.95f);
            c.restore();
        }
        if(m==9 || m==8 || m==7 || m==11) {
            fill(LILAC);p.setTextSize(8.5f);p.setTypeface(Typeface.DEFAULT_BOLD);
            c.drawText(m==11?"…":"z",11,-9+bob,p);
        } else if(m==5) oval(c,0xff85dafa,12,-5+bob,1.5f,2.25f);
        else if(m==12 || m==15 || m==17) heart(c,13,-10+wave,.77f);
        else if(m==1 || m==10 || m==14 || m==16) sparkle(c,14,-7+wave,.9f+.2f*wave);
        c.restore();
    }
}

