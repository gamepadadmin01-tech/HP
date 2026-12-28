package app.loopi;

import android.view.accessibility.AccessibilityNodeInfo;
import java.util.*;
import java.util.regex.*;

/** Bounded traversal. Only ephemeral integer fingerprints leave this class. */
final class Snapshot {
    private static final Pattern TIMES=Pattern.compile("(\\d{1,2}):(\\d{2})\\s*(?:/|of)\\s*(\\d{1,2}):(\\d{2})");
    private static final Pattern HANDLE=Pattern.compile("^@[\\w.]{2,50}$");
    private final int app;
    private int budget=150, creator, caption;
    private boolean viewer, selectedFeed;
    private boolean player, like, share, comment, tab, menu, toolbar, reelTime;
    boolean anonymousShort() {
        // This version of Shorts omits the creator and toolbar on certain pages.
        // Require the actual player and action rail, not just a selected tab.
        return app==1 && player && tab && reelTime && !toolbar && like && comment && share && identity()==0;
    }
    int progress=-1;

    Snapshot(int app) { this.app=app; }
    int identity() { return caption!=0 ? caption : creator; }
    boolean menuOpen() { return menu; }
    // A like button or a "Reels" heading in a regular post isn't enough to
    // justify sending Back. Require a viewer or a selected short-video feed.
    boolean canDismiss() {
        if(!isFeed()) return false;
        if(app==0 || app==9 || app==1 || app==11 || app==3 || app==4)
            return viewer || (selectedFeed && ((like && (comment || share)) || (comment && share)));
        return true;
    }
    boolean isFeed() {
        boolean actions=(like && (share||comment)) || (comment && share);
        if(app==0 || app==9) return !menu && (viewer || (selectedFeed && actions));
        boolean shortOnly=app==2 || app==5 || app==6 || app==7 || app==10 || app==12;
        boolean other=app>=Store.APPS.length && actions && (progress>=0 || caption!=0 || creator!=0);
        return !menu && (player || (tab && actions) || (shortOnly && actions) || other);
    }
    private static boolean contains(String s,String... terms) {
        for(String t:terms) if(s.contains(t)) return true;
        return false;
    }
    private static String lower(CharSequence s) {
        return s==null ? "" : s.subSequence(0,Math.min(240,s.length())).toString().trim().toLowerCase(Locale.ROOT);
    }
    void visit(AccessibilityNodeInfo n) {
        if(--budget<0 || (!n.isVisibleToUser() && budget!=149)) return;
        if(n.isPassword() || n.isEditable()) {
            if(n.isFocused()) menu=true;
            return;
        }
        String id=lower(n.getViewIdResourceName());
        if(id.contains("/")) id=id.substring(id.indexOf('/')+1);
        if(contains(id,"direct_thread","direct_inbox","direct_message","message_list","conversation_list","chat_list","comment_sheet","comments_recycler","comment_composer","comments_list","comment_input","live_chat")) {
            menu=true;
            return;
        }
        toolbar |= id.equals("toolbar") || id.equals("toolbar_container");
        reelTime |= id.equals("reel_time_bar");
        // Avoid reading arbitrary post text, including direct messages. Read only
        // player labels, short-video metadata, tab titles and progress indicators.
        boolean title=contains(id,"caption_text","video_caption","video_description","reel_title","reel_description","shorts_title","video_title","clips_caption","desc_text");
        boolean author=contains(id,"username","user_name","channel_name","author_name","channel_handle","reel_channel","clips_author");
        String label=lower(n.getContentDescription());
        String value=title || author || n.isSelected() || contains(id,"tab_title","time_bar","progress","reels_title","toolbar_title","shorts_header") ? lower(n.getText()) : "";
        String text=label.isEmpty()?value:label;
        if(contains(id,"clips_viewer","clips_swipe","clips_video","clips_media","reel_player","reel_watch","reel_pager","reel_recycler","reel_video","shorts_recycler","shorts_pager","shorts_watch","clips_view_pager","clips_pager","clips_feed_video","reel_like","reel_comment","reel_action","shorts_player","shorts_video","shorts_like","shorts_comment","spotlight_video","spotlight_feed","reels_viewer","reels_video","shorts_container")
            || text.equals("shorts player") || text.equals("reels viewer")) player=true;

        viewer |= contains(id,"clips_viewer","clips_swipe","clips_view_pager","clips_pager",
            "reels_viewer","reel_player","reel_watch","reel_pager","reel_recycler","shorts_player",
            "shorts_pager","shorts_watch","shorts_recycler","spotlight_feed","spotlight_video")
            || text.equals("shorts player") || text.equals("reels viewer");
        selectedFeed |= n.isSelected() && (contains(text,"reels","shorts","spotlight","for you","samples")
                || id.equals("clips_tab") || id.equals("shorts_tab"));
        if(selectedFeed
            || (text.equals("reels") || text.equals("spotlight")) && !n.isClickable()) tab=true;
        like |= !text.startsWith("dislike") && (text.startsWith("like") || text.startsWith("unlike") || id.endsWith("like_button"));
        share |= text.startsWith("share") || contains(id,"share_button","share_icon");
        comment |= contains(text,"comment") || contains(id,"comment_button","comment_icon");
        if(!value.isEmpty() && caption==0 && title) caption=value.hashCode();
        if(creator==0 && author && !text.isEmpty()) creator=(value.isEmpty()?label:value).hashCode();
        if(creator==0 && HANDLE.matcher(label).matches()) creator=label.hashCode();
        AccessibilityNodeInfo.RangeInfo range=n.getRangeInfo();
        if(range!=null && (contains(id,"progress","seek","time_bar","scrubber") || lower(n.getClassName()).contains("seekbar"))) {
            float span=range.getMax()-range.getMin();
            if(span>0) progress=Math.round(100*(range.getCurrent()-range.getMin())/span);
        } else if(progress<0 && text.contains(":")) {
            Matcher m=TIMES.matcher(text);
            if(m.find()) {
                int t=Integer.parseInt(m.group(1))*60+Integer.parseInt(m.group(2));
                int end=Integer.parseInt(m.group(3))*60+Integer.parseInt(m.group(4));
                if(end>0 && t<=end) progress=t*100/end;
            }
        }
        int children=Math.min(60,n.getChildCount());
        for(int i=0;i<children && budget>0;i++) {
            AccessibilityNodeInfo child=n.getChild(i);
            if(child!=null) { visit(child); child.recycle(); }
        }
    }
}
