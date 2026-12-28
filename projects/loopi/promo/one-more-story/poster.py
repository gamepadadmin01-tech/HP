from story import *
im=source(1265)
# Keep headline, expression and brand together inside the 4:5 feed preview.
paste(im,art('one'),521,309,842,2)
paste(im,art('reel'),532,506,492,3)
for x,y,w in [(184,623,78),(862,584,68),(908,523,29),(148,696,32)]:
    paste(im,art('shine'),x,y,w)
paste(im,art('logo'),532,1810,302)
cv.imwrite('Loopi-cover.jpg',im,[1,98])
cv.imwrite('cover-small.jpg',cv.resize(im,(360,640),interpolation=3),[1,96])
