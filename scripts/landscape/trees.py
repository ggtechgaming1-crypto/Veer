"""Generate cutout atlas of branching dry woodland trees and seed grasses."""
from PIL import Image, ImageDraw
import random, math
rng=random.Random(4301)
r=rng.uniform
atlas=Image.new('RGBA',(1024,1024))
for i in range(4):
    tile=Image.new('RGBA',(512,512),(86,79,42,0))
    draw=ImageDraw.Draw(tile)
    def branch(x,y,a,length,width,depth):
        for j in range(4):
            a+=r(-.2,.2)
            u=x+math.sin(a)*length/4
            v=y-math.cos(a)*length/4
            draw.line((x,y,u,v),(67,48,33),max(1,int(width)))
            draw.line((x-width*.28,y,u-width*.28,v),(104,81,53),max(1,int(width*.23)))
            x,y=u,v
            width*=.96
        if depth:
            for sign in [-1,1]:
                branch(x,y,.73*a+sign*r(.22,.87),length*r(.51,.78),width*.69,depth-1)
        else:
            crowns.append((x,y))
    crowns=[]
    if i<3:
        for j in range(7):
            branch(256,514,r(-.22,.22),r(89,137),r(11,19),4)
        for x,y in crowns:
            x=256+(x-256)*(.74 if i==1 else .99)
            y=122+(y-122)*(.65 if i==0 else .86)
            x=max(48,min(x,464))
            y=max(52,y)
            radius=r(21,52)
            for j in range(390):
                a=r(0,math.tau)
                d=radius*math.sqrt(r(0,1))
                u=x+d*math.sin(a)
                v=y+d*math.cos(a)*(.54 if i==0 else .79)
                shade=r(.55,1.15)-.33*(v-y)/radius+.001*(175-y)
                col=[(93,98,46),(77,91,47),(129,117,57)][i]
                s=r(1,5)
                draw.ellipse((u-s,v-s*.75,u+s,v+s*.75),tuple(int(c*shade) for c in col))
    else:
        for j in range(90):
            x=r(65,447)
            y=r(390,501)
            for k in range(12):
                dx=r(-48,48)
                h=r(36,154)
                col=rng.choice([(151,136,66),(189,158,81),(108,109,53),(191,172,108)])
                draw.polygon([(x-3,y+15),(x+3,y+15),(x+dx*.54,y-h*.7),(x+dx,y-h),(x+dx*.44,y-h*.7)],col)
        tile=tile.crop((0,215,512,512)).resize((512,512))
    atlas.paste(tile,(i%2*512,i//2*512))
atlas.save('www/assets/landscape/grove.png')
