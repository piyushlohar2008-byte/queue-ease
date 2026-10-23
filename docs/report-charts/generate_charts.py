from pathlib import Path
from html import escape
import subprocess

OUT = Path(__file__).resolve().parent
W, H = 2200, 1320
INK = '#18334A'
TEXT = '#293F50'
MUTED = '#647786'
GRID = '#DCE5EB'
BG = '#FFFFFF'
WHITE = '#FFFFFF'
BLUE = '#327FB5'
TEAL = '#168B89'
GOLD = '#D59B32'
CORAL = '#C95F68'
PURPLE = '#7566AE'
PALETTE = [BLUE, TEAL, GOLD, CORAL, PURPLE]

def esc(v): return escape(str(v))

class SVG:
    def __init__(self, title, subtitle, source, figure):
        self.a = ['<svg xmlns="http://www.w3.org/2000/svg" width="2200" height="1320" viewBox="0 0 2200 1320">',
                  '<defs><filter id="shadow" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#18334a" flood-opacity=".09"/></filter></defs>',
                  f'<rect width="{W}" height="{H}" fill="{BG}"/>']
        self.t(100, 95, title, 42, INK, 700)
        self.t(102, 140, subtitle, 21, MUTED, 400)
        self.line(100, 174, 2100, 174, GRID, 2)
        self.t(102, 1288, source, 16, MUTED, 400)
        self.t(2100, 1288, figure, 16, MUTED, 600, 'end')
    def t(self,x,y,s,size=20,color=TEXT,weight=400,anchor='start'):
        self.a.append(f'<text x="{x}" y="{y}" fill="{color}" font-family="Aptos,Segoe UI,Arial,sans-serif" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}">{esc(s)}</text>')
    def line(self,x1,y1,x2,y2,color=GRID,width=2,dash=None):
        d = f' stroke-dasharray="{dash}"' if dash else ''
        self.a.append(f'<path d="M{x1} {y1} L{x2} {y2}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round"{d}/>')
    def path(self,d,color=BLUE,width=5):
        self.a.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>')
    def rect(self,x,y,w,h,fill,rx=7):
        self.a.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"/>')
    def circle(self,x,y,r,fill,stroke=BG,sw=4):
        self.a.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
    def save(self,name):
        self.a.append('</svg>')
        (OUT/f'{name}.svg').write_text('\n'.join(self.a),encoding='utf-8')

def bar_chart():
    data=[('Doctor Consultation',25),('Examination Section',20),('Document Services',20),('Admissions',15),('Customer Support',15),('Patient Registration',12),('Accounts Section',10),('General Help Desk',10),('Cash Counter',8)]
    g=SVG('Configured Initial Wait Estimate by Service','Seeded demonstration configuration • minutes • values are initial estimates, not observed queue waits','Source: backend/prisma/seed.js • 9 configured sample services','Chart 8.4  |  Bar chart')
    x0,x1=650,1950; y0=270; scale=(x1-x0)/25
    for tick in range(0,26,5):
        x=x0+tick*scale
        g.line(x,245,x,1055,GRID,2)
        g.t(x,1090,str(tick),16,MUTED,500,'middle')
    g.t((x0+x1)/2,1140,'Configured initial estimate (minutes)',18,MUTED,600,'middle')
    for i,(label,val) in enumerate(data):
        y=y0+i*86
        g.t(610,y+33,label,20,TEXT,500,'end')
        width=val*scale
        g.rect(x0,y,width,46,BLUE,8)
        g.t(x0+width+15,y+32,str(val),19,INK,700)
    g.line(x0,1055,x1,1055,'#AEBCC7',2)
    g.save('01-initial-wait-by-service')

def pie_chart():
    sectors=[('Colleges',3),('Hospitals',2),('Banks',2),('Government Offices',1),('Other Services',1)]
    total=sum(n for _,n in sectors)
    g=SVG('Seeded Sample Services by Sector','Share of the 9 example services provided in the project seed data','Source: backend/prisma/seed.js • counts describe seeded examples, not live platform usage','Chart 8.5  |  Pie chart')
    cx,cy,r=770,720,420
    angle=-90
    for i,(label,n) in enumerate(sectors):
        sweep=360*n/total
        end=angle+sweep
        rad1,rad2=map(lambda a:a*3.141592653589793/180,(angle,end))
        x1,y1=cx+r*__import__('math').cos(rad1),cy+r*__import__('math').sin(rad1)
        x2,y2=cx+r*__import__('math').cos(rad2),cy+r*__import__('math').sin(rad2)
        large=1 if sweep>180 else 0
        g.a.append(f'<path d="M {cx:.2f} {cy:.2f} L {x1:.2f} {y1:.2f} A {r} {r} 0 {large} 1 {x2:.2f} {y2:.2f} Z" fill="{PALETTE[i]}" stroke="white" stroke-width="5"/>')
        mid=(angle+end)/2*3.141592653589793/180
        tx,ty=cx+r*.66*__import__('math').cos(mid),cy+r*.66*__import__('math').sin(mid)
        g.t(tx,ty+8,f'{n/total*100:.1f}%',20,'#FFFFFF',700,'middle')
        angle=end
    g.circle(cx,cy,177,'#FFFFFF','white',0)
    g.t(cx,cy-8,str(total),62,INK,700,'middle')
    g.t(cx,cy+33,'sample services',19,MUTED,500,'middle')
    g.t(1390,330,'SECTOR',15,MUTED,700)
    g.t(2020,330,'COUNT',15,MUTED,700,'end')
    for i,(label,n) in enumerate(sectors):
        y=405+i*132
        g.circle(1400,y-7,12,PALETTE[i],PALETTE[i],0)
        g.t(1440,y,label,23,TEXT,600)
        g.t(2020,y,str(n),23,INK,700,'end')
        g.t(1440,y+35,f'{n/total*100:.1f}% of seeded services',16,MUTED,400)
        if i<4:g.line(1390,y+62,2020,y+62,GRID,1)
    g.save('02-sample-services-pie')

def column_chart():
    groups=[('Colleges',15),('Hospitals',18.5),('Banks',11.5),('Govt. Offices',20),('Other Services',10)]
    g=SVG('Average Configured Initial Wait by Sector','Mean of the seeded service-level initial estimates • minutes','Source: backend/prisma/seed.js • sector averages are calculated from the included sample services','Chart 8.6  |  Column chart')
    left,right,top,bottom=300,2020,270,1000
    maxval=25; scale=(bottom-top)/maxval
    for tick in range(0,26,5):
        y=bottom-tick*scale
        g.line(left,y,right,y,GRID,2)
        g.t(left-22,y+6,str(tick),16,MUTED,500,'end')
    g.t(130,630,'Minutes',17,MUTED,600,'middle')
    centers=[470,790,1110,1430,1750]
    for i,(label,value) in enumerate(groups):
        height=value*scale; x=centers[i]-83; y=bottom-height
        g.rect(x,y,166,height,PALETTE[i],10)
        g.t(centers[i],y-16,f'{value:g}',20,INK,700,'middle')
        g.t(centers[i],1050,label,18,TEXT,500,'middle')
    g.line(left,bottom,right,bottom,'#AEBCC7',2)
    g.t((left+right)/2,1140,'Organization sector',18,MUTED,600,'middle')
    g.save('03-average-initial-wait-column')

def line_chart():
    dates=['18 Oct','19 Oct','20 Oct','21 Oct','22 Oct']
    values=[3,1,0,3,3]
    g=SVG('Repository Commit Activity','Daily commits recorded in the visible Git history • 18–22 October 2026','Source: current repository Git history • excludes uncommitted work and any work not recorded as a commit','Chart 8.7  |  Line chart')
    left,right,top,bottom=300,2020,280,990
    maxval=4; scale=(bottom-top)/maxval
    for tick in range(0,5):
        y=bottom-tick*scale
        g.line(left,y,right,y,GRID,2)
        g.t(left-22,y+6,str(tick),16,MUTED,500,'end')
    g.t(130,640,'Commits',17,MUTED,600,'middle')
    xs=[400,800,1200,1600,2000]
    coords=[(x,bottom-v*scale) for x,v in zip(xs,values)]
    g.path('M '+' L '.join(f'{x} {y}' for x,y in coords),BLUE,7)
    for (x,y),v,d in zip(coords,values,dates):
        g.circle(x,y,12,BLUE,WHITE,4)
        g.t(x,y-26,str(v),19,INK,700,'middle')
        g.t(x,1045,d,18,TEXT,500,'middle')
    g.line(left,bottom,right,bottom,'#AEBCC7',2)
    g.t((left+right)/2,1140,'Commit date in October 2026',18,MUTED,600,'middle')
    g.save('04-repository-commit-line')

for make in (bar_chart,pie_chart,column_chart,line_chart): make()
print('Created',len(list(OUT.glob('*.svg'))),'chart SVG files')
