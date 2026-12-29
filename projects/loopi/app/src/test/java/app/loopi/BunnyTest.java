package app.loopi;
import android.graphics.*;
import java.io.*;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.*;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class BunnyTest {
    @Test public void danceFrames() throws Exception {
        BunnyFace bunny=new BunnyFace();
        Bitmap frame=Bitmap.createBitmap(504,176,Bitmap.Config.ARGB_8888);
        Canvas c=new Canvas(frame);
        c.scale(4,4);
        File dir=new File("build/dance");
        dir.mkdirs();
        int n=System.getenv("LOOPI_FRAMES")==null?50:600;
        for(int i=0;i<n;i++) {
            c.drawColor(0xff1b112c);
            int center=n==50 && i%2==0?61:70;
            bunny.dance(c,center,i*40.0/n,1+i*5/n);
            assertNotEquals(0xff1b112c,frame.getPixel(center*4,88));
            assertNotEquals(0xff1b112c,frame.getPixel(108,104));
            assertEquals(0xff1b112c,frame.getPixel(424,88));
            try(FileOutputStream file=new FileOutputStream(new File(dir,"dance"+i+".png"))) {
                assertTrue(frame.compress(Bitmap.CompressFormat.PNG,100,file));
            }
        }
    }
    @Test public void centerStageFrames() throws Exception {
        Island island=new Island(org.robolectric.RuntimeEnvironment.getApplication());
        island.show(Island.MUSIC,0,0);
        try {
            assertTrue(island.attached());
            island.expand(true);
            org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(550));
            int side=((android.view.WindowManager.LayoutParams)island.getLayoutParams()).width;
            assertTrue(side>0);
            island.layout(0,0,side,side);
            File dir=new File("build/dance");
            dir.mkdirs();
            Bitmap stage=Bitmap.createBitmap(420,420,Bitmap.Config.ARGB_8888);
            Canvas canvas=new Canvas(stage);
            canvas.scale(420f/side,420f/side);
            for(int style=1;style<=5;style++) {
                stage.eraseColor(0x00000000);
                island.rhythm(style,120,android.os.SystemClock.uptimeMillis()-style*135);
                island.draw(canvas);
                assertEquals("The music app must remain visible around the bunny",0,stage.getPixel(0,0));
                assertNotEquals(0,stage.getPixel(210,210));
                try(FileOutputStream file=new FileOutputStream(new File(dir,"center"+style+".png"))) {
                    assertTrue(stage.compress(Bitmap.CompressFormat.PNG,100,file));
                }
            }
        } finally { island.hide(); }
    }
    @Test public void noticeFrames() throws Exception {
        BreakBubble bubble=new BreakBubble(org.robolectric.RuntimeEnvironment.getApplication());
        bubble.message(45,true,false,3600000,"7:00 AM");
        File dir=new File("build/notice");
        dir.mkdirs();
        Bitmap image=Bitmap.createBitmap(800,400,Bitmap.Config.ARGB_8888);
        Canvas c=new Canvas(image);
        Paint bg=new Paint(Paint.ANTI_ALIAS_FLAG);
        c.scale(2,2);
        int n=System.getenv("LOOPI_FRAMES")==null?4:336;
        for(int i=0;i<n;i++) {
            c.drawColor(0xffddd7ff);
            bg.setColor(0xffc8c2fd);c.drawCircle(387,194,114,bg);
            bg.setColor(0xffece6ff);c.drawCircle(39,208,96,bg);
            long t=n>4?i*1000L/60:new long[]{0,315,1900,5580}[i];
            c.save();c.translate(12,0);
            bubble.drawFrame(c,376,43,0,t,BreakBubble.LIFE,true);
            c.restore();
            bg.setColor(0xff0d0c16);c.drawCircle(200,19,11,bg);
            bg.setColor(0xff2e2a43);c.drawCircle(200,19,6,bg);
            bg.setColor(0xff49425e);c.drawCircle(198,17,2,bg);
            if(t==0)assertEquals(0xffddd7ff,image.getPixel(400,180));
            if(t==1900)assertNotEquals(0xffddd7ff,image.getPixel(400,180));
            try(FileOutputStream file=new FileOutputStream(new File(dir,"bubble"+i+".png"))) {
                assertTrue(image.compress(Bitmap.CompressFormat.PNG,100,file));
            }
        }
        c.drawColor(0xffdddddd);
        bubble.message(1009,false,true,71940000,"11:59 PM");
        bubble.drawFrame(c,284,43,0,0,BreakBubble.LIFE,false);
        try(FileOutputStream file=new FileOutputStream(new File(dir,"compact.png"))) {
            assertTrue(image.compress(Bitmap.CompressFormat.PNG,100,file));
        }
    }
    @Test public void animateFaces() throws Exception {
        BunnyFace bunny=new BunnyFace();
        Bitmap b=Bitmap.createBitmap(900,396,Bitmap.Config.ARGB_8888);
        Canvas c=new Canvas(b);
        Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0xff100e16);
        File out=new File("build/buddy-frames");
        out.mkdirs();
        c.scale(3,3);
        for(int frame=0;frame<36;frame++) {
            c.drawColor(0xffded8ff);
            c.drawRoundRect(2,2,298,130,13,13,p);
            for(int m=0;m<18;m++) {
                c.save();
                c.translate(10+(m%6)*48,9+(m/6)*40);
                bunny.draw(c,m,frame*125L+m*370);
                c.restore();
            }
            try(FileOutputStream file=new FileOutputStream(new File(out,"frame"+frame+".png"))) {
                assertTrue(b.compress(Bitmap.CompressFormat.PNG,100,file));
            }
        }
    }
    @Test public void renderAllFaces() throws Exception {
        BunnyFace bunny=new BunnyFace();
        Bitmap b=Bitmap.createBitmap(240*4,102*4,Bitmap.Config.ARGB_8888);
        Canvas c=new Canvas(b);
        c.drawColor(0xff100e16);
        c.scale(4,4);
        for(int m=0;m<18;m++) {
            int x=m%6*40,y=m/6*34;
            c.save(); c.translate(x,y); c.clipRect(0,0,40,34);
            bunny.draw(c,m,200);
            c.restore();
            assertNotEquals(0xff100e16,b.getPixel((x+20)*4,(y+17)*4));
        }
        File out=new File("build/bunnies.png");
        try(FileOutputStream file=new FileOutputStream(out)) {
            assertTrue(b.compress(Bitmap.CompressFormat.PNG,100,file));
        }
    }
}
