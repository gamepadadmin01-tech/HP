package app.loopi;

import android.view.accessibility.AccessibilityNodeInfo;

public class DetectorTest {
    private static AccessibilityNodeInfo node(String id,String label) {
        return new AccessibilityNodeInfo(id,null,label);
    }
    private static Snapshot scene(int app,AccessibilityNodeInfo... elements) {
        Snapshot s=new Snapshot(app);
        s.visit(new AccessibilityNodeInfo("root",null,null,elements));
        return s;
    }
    public static void main(String[] args) {
        AccessibilityNodeInfo like=node("","Like"), share=node("","Share"), comments=node("","Comments");
        AccessibilityNodeInfo reel=node("clips_viewer_root",""), yt=node("reel_player_page_container","");
        assert !scene(0,like,share,comments).isFeed();
        assert !scene(1,like,share,node("","Shorts")).isFeed();
        assert !scene(0,reel,node("comments_recycler",""),like,share).isFeed();
        assert scene(0,reel,like,share).isFeed();
        assert scene(0,reel,like,share).canDismiss();
        assert !scene(0,reel,node("direct_inbox","")).canDismiss();
        assert !scene(0,node("","Reels"),like,share).canDismiss();
        assert !scene(0,node("","Reels"),like,share).isFeed();
        assert !scene(0,node("reel_like","Like"),share).isFeed();
        assert scene(0,node("clips_tab","").selected(),like,share).canDismiss();
        assert !scene(0,reel,node("comment_sheet","")).canDismiss();
        assert !scene(0,reel,node("direct_thread",""),like,share).isFeed();
        AccessibilityNodeInfo password=new AccessibilityNodeInfo("clips_viewer","",null){
            public boolean isPassword(){return true;}
            public CharSequence getText(){throw new AssertionError("password read");}
            public CharSequence getContentDescription(){throw new AssertionError("password description read");}
        };
        assert !scene(0,password).isFeed();
        assert !scene(1,new AccessibilityNodeInfo("message_body","",null){
            public CharSequence getText(){throw new AssertionError("unrelated text read");}
        }).isFeed();
        assert scene(1,node("","Shorts").selected(),like,comments).isFeed();
        AccessibilityNodeInfo tab=node("","Shorts").selected(), time=node("reel_time_bar","");
        assert scene(1,yt,tab,time,like,share,comments).anonymousShort();
        assert !scene(1,yt,tab,time,like,share,comments,node("toolbar","")).anonymousShort();
        assert !scene(1,yt,tab,time,like,share,comments,node("","@someone")).anonymousShort();
        assert scene(2,like,share).isFeed();
        assert !scene(2,node("profile","Profile")).isFeed();
        assert scene(3,node("reels_viewer","")).isFeed();
        assert scene(4,node("spotlight_feed","")).isFeed();
        assert scene(15,like,share,node("seekbar","").progress(15)).isFeed();
        assert !scene(15,like,share).isFeed();
        Snapshot a=scene(1,yt,new AccessibilityNodeInfo("channel_name","@author",null),node("","0:19 / 0:20"));
        Snapshot b=scene(1,yt,new AccessibilityNodeInfo("channel_name","@author",null),node("progress","").progress(3));
        assert a.isFeed() && a.progress==95 && b.progress==3;
        assert a.identity()!=0 && a.identity()==b.identity();
        Feed feed=new Feed();
        assert feed.observe(2000,a.identity(),0,false,a.progress);
        assert !feed.observe(3900,b.identity(),0,false,b.progress) && feed.passes==2;
        System.out.println("PASS: synthetic feed recognition, non-feed exclusions, stable author and replay");
    }
}
