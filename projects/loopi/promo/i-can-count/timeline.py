from pathlib import Path
import csv
from os import chdir
chdir(Path(__file__).resolve().parent)
decisions=[s.split('|') for s in Path('decisions.txt').read_text('utf-8-sig').splitlines() if s.strip()]
ref=list(csv.DictReader(open('../reference-analysis/4XMvg2jHYEs/editorial-cues.csv',encoding='utf-8-sig')))
with open('Loopi-cut-map.csv','w',newline='',encoding='utf-8-sig') as out:
    w=csv.writer(out)
    w.writerow('start_frame end_frame_inclusive length_frames start_seconds end_seconds_exclusive cue_type cue_name visual_analysis reference_name reference_observation'.split())
    for i,(s,t,title,shot) in enumerate(decisions):
        a,b=int(s),int(decisions[i+1][0]) if i+1<len(decisions) else 1680
        record=next(row for row in ref if int(row['start_frame'])==a)
        w.writerow([a,b-1,b-a,round(a/60,5),round(b/60,5),t,title,shot,record['cue_name'],record['visual_analysis']])
