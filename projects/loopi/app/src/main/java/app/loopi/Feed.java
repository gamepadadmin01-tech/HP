package app.loopi;

/** Converts bursts of UI events into clip starts. State lives only in memory. */
final class Feed {
    int passes;
    private int key, index=-1, progress=-1;
    private long last, lastHigh, switched;
    void clear() {
        passes=key=0;
        index=progress=-1;
        last=lastHigh=switched=0;
    }
    // Both entry points return true only for a new clip. A progress wrap
    // changes passes (the bunny's expression), never the daily allowance.
    boolean observeReel(long now,int identity,int page,boolean paged,int percent) {
        boolean first=passes==0;
        boolean changed=false;
        if(!first && paged) {
            // Instagram can update both the username and caption during playback.
            // Never use changing labels alone, even before the first pager event.
            boolean different=key!=0 && identity!=0 && key!=identity;
            if(page>=0 && index>=0) changed=page!=index;
            else if(page>=0) changed=now-switched>480 && (page>0 || different);
            else changed=index<0 && different && now-switched>480;
        }
        if(first || changed) start(now,identity,page);
        else {
            if(paged && page>=0) index=page;
            if(identity!=0) key=identity;
            if(paged) progress=-1;
        }
        playback(now,percent);
        return first || changed;
    }
    boolean observe(long now,int identity,int page,boolean paged,int percent) {
        boolean pageChanged=page>=0 && index>=0 && page!=index;
        boolean newLabel=identity!=0 && key!=0 && key!=identity;
        boolean fresh=passes==0 || (now-switched>=380 && (pageChanged ||
            (paged && (page<0 || index<0 || newLabel)) || (newLabel && now-switched>850)));
        if(fresh) start(now,identity,page);
        else {
            if(page>=0) index=page;
            if(identity!=0 && (key==0 || now-switched<=850)) key=identity;
        }
        playback(now,percent);
        return fresh;
    }
    private void start(long now,int identity,int page) {
        passes=1;
        key=identity;
        index=page;
        last=switched=now;
        progress=-1;
    }
    private void playback(long now,int percent) {
        if(percent<0 || percent>100) return;
        if(progress>=80 && percent<=15 && now-lastHigh<6000 && now-last>1200) {
            passes++;
            last=now;
        }
        if(percent>=80) lastHigh=now;
        progress=percent;
    }
}
