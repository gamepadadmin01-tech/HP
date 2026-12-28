package app.loopi;

import java.time.*;
import java.util.Random;

public class CoreTest {
    static void deadline(String start,String zone,int hour,int minute,String expect) {
        assert Budget.next(Instant.parse(start).toEpochMilli(),hour*60+minute,ZoneId.of(zone))==
            Instant.parse(expect).toEpochMilli() : start;
    }
    public static void main(String[] args) {
        Random rng=new Random(78);
        int seen=0;
        for(int i=0;i<500;i++) {
            int b=Budget.draw(rng);
            assert b>=1 && b<=10;
            seen|=1<<(b-1);
            assert !Budget.locked(40+b-1,40,b);
            assert Budget.locked(40+b,40,b);
            assert Budget.locked(60,40,b);
            assert Budget.mood(40+b,40,b,3)==9;
        }
        assert seen==1023;
        for(int i=0;i<9;i++) assert Budget.mood(10*i,90,3,1)==i;
        assert Budget.mood(90,90,3,1)==8;
        assert Budget.mood(90,90,3,2)==10;
        assert Budget.mood(90,90,3,3)==11;
        deadline("2026-12-25T01:29:59Z","Asia/Kolkata",7,0,"2026-12-25T01:30:00Z");
        deadline("2026-12-25T01:30:00Z","Asia/Kolkata",7,0,"2026-12-26T01:30:00Z");
        deadline("2026-12-31T23:59:59Z","UTC",0,0,"2027-01-01T00:00:00Z");
        deadline("2026-03-07T20:00:00Z","America/New_York",7,0,"2026-03-08T11:00:00Z");
        deadline("2026-11-01T05:31:00Z","America/New_York",1,30,"2026-11-02T06:30:00Z");

        Feed f=new Feed();
        assert f.observe(100,33,-1,false,0);
        assert !f.observe(240,33,0,true,1);
        assert !f.observe(1600,33,0,true,21);
        assert !f.observe(4500,33,-1,false,95);
        assert !f.observe(4800,33,-1,false,2) && f.passes==2;
        assert !f.observe(8150,33,-1,false,88);
        assert !f.observe(8850,33,-1,false,1) && f.passes==3;
        assert f.observe(9450,33,1,true,2) && f.passes==1;
        assert !f.observe(9510,99,1,true,2);
        assert !f.observe(10300,99,-1,false,90);
        assert f.observe(11200,100,-1,false,3) && f.passes==1;
        assert !f.observe(16300,100,-1,false,91);
        assert !f.observe(26000,100,-1,false,2);
        f.clear();
        assert f.observe(30000,0,-1,false,-1);
        assert !f.observe(31000,0,-1,false,-1);
        assert f.observe(32000,0,-1,true,-1);
        f.clear();
        assert f.observeReel(100,1,-1,false,0);
        assert !f.observeReel(430,1,0,true,0);
        assert !f.observeReel(3800,2,0,true,0);
        assert f.observeReel(4250,2,1,true,1);
        assert !f.observeReel(6000,3,-1,false,90);
        assert !f.observeReel(6100,3,1,true,1);
        assert f.observeReel(6250,3,2,true,0);
        assert f.observeReel(6600,0,3,true,-1);
        assert !f.observeReel(7400,0,3,true,87);
        assert !f.observeReel(8100,0,-1,false,0) && f.passes==2;
        assert f.observeReel(8300,3,2,true,12) && f.passes==1;
        // Five plays of a single Reel, with/without an initial page index.
        // Alternate the detected label to mimic a caption loading in stages.
        for(int initial:new int[]{-1,0}) {
            f.clear();
            int count=0;
            for(int play=0;play<5;play++) {
                for(int tick=0;tick<12;tick++) {
                    boolean entry=play==0 && tick==0;
                    if(f.observeReel(1000+play*6000+tick*500,tick<6?11:22,
                            entry?initial:-1,entry && initial>=0,tick*9)) count++;
                }
                assert count==1 && f.passes==play+1;
            }
            assert f.observeReel(31000,33,1,true,0) && f.passes==1;
            assert !f.observeReel(31900,33,1,true,2);
            assert f.observeReel(32800,44,2,true,1);
        }
        System.out.println("PASS: bonus range, thresholds, 12 moods, reset deadlines, DST, page deduplication, loop signals");
    }
}
