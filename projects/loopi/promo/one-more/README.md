# Loopi • One More Reel

The finished 16-second vertical animation is Loopi-One-More.mp4. Use Loopi-One-More-Cover.png for the cover. Both are 1080 × 1920.

The phone and feed are animated illustrations. The dialogue is part of the cartoon. The story uses an example of 12 Reels followed by a one-hour break.

## Suggested caption

I told Loopi “one more Reel.” I forgot the bunny can count. 🐰💤

How many is “one more” for you?

#Loopi #DigitalWellbeing #Android

## Making another cut

- Edit the bunny poses, timing and titles in reel.cjs. The character follows the design in the app’s art.js. The 12 original feed cartoons live in feed.cjs.
- Run npm ci with Node 24. With FFmpeg available, run python render.py to make the picture and cover, then python mix.py to add the soundtrack. The latter uses numpy, scipy and soundfile.
- The instrumental soundtrack and cartoon effects were generated with Sound. The mix uses the two WAVs with cuts, changes in pitch and level, and stereo placement. The private continuation files stay with the sources.

