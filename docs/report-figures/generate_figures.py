from pathlib import Path
from html import escape

OUT = Path(__file__).resolve().parent
NAVY = '#15324B'
INK = '#20384B'
MUTED = '#5E7180'
BLUE = '#2878B5'
TEAL = '#158A88'
GOLD = '#D39A32'
RED = '#C35D60'
BG = '#F4F7FA'
LINE = '#B9C8D3'
PALE_BLUE = '#E8F2FA'
PALE_TEAL = '#E7F4F2'
PALE_GOLD = '#FBF3E2'
PALE_RED = '#FAEDEF'
WHITE = '#FFFFFF'

def esc(s): return escape(str(s))

class Figure:
    def __init__(self, w, h, title, subtitle, number):
        self.w, self.h = w, h
        self.e = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
                  '<defs><filter id="shadow" x="-15%" y="-15%" width="130%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="8" flood-color="#17364b" flood-opacity=".10"/></filter>',
                  '<marker id="arrowBlue" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M1 1 L11 6 L1 11 Z" fill="#2878B5"/></marker>',
                  '<marker id="arrowTeal" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M1 1 L11 6 L1 11 Z" fill="#158A88"/></marker>',
                  '<marker id="arrowGold" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M1 1 L11 6 L1 11 Z" fill="#D39A32"/></marker>',
                  '<marker id="arrowRed" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M1 1 L11 6 L1 11 Z" fill="#C35D60"/></marker></defs>',
                  f'<rect width="{w}" height="{h}" fill="{BG}"/>']
        self.text(92, 91, title, 42, NAVY, 700)
        self.text(94, 132, subtitle, 20, MUTED, 400)
        self.line(92, 162, w-92, 162, '#D8E1E8', 2)
        self.text(94, h-34, number, 16, MUTED, 500)
    def rect(self, x,y,w,h,fill=WHITE,stroke='#D7E1E8',r=20,shadow=False,sw=2):
        f = ' filter="url(#shadow)"' if shadow else ''
        self.e.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{f}/>')
    def text(self,x,y,s,size=20,color=INK,weight=400,anchor='start',letter=0):
        self.e.append(f'<text x="{x}" y="{y}" fill="{color}" font-family="Aptos,Segoe UI,Arial,sans-serif" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}" letter-spacing="{letter}">{esc(s)}</text>')
    def line(self,x1,y1,x2,y2,color=BLUE,width=4,dash=None,marker=True):
        d = f' stroke-dasharray="{dash}"' if dash else ''
        m = f' marker-end="url(#arrow{color_names[color]})"' if marker and color in color_names else ''
        self.e.append(f'<path d="M{x1} {y1} L{x2} {y2}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round"{d}{m}/>')
    def path(self,d,color=BLUE,width=4,dash=None,marker=True):
        ds = f' stroke-dasharray="{dash}"' if dash else ''
        m = f' marker-end="url(#arrow{color_names[color]})"' if marker and color in color_names else ''
        self.e.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"{ds}{m}/>')
    def pill(self,x,y,label,fill,color):
        width=max(90, 18+len(label)*10)
        self.rect(x,y,width,34,fill,fill,17,False,1)
        self.text(x+width/2,y+23,label,14,color,700,'middle',.5)
    def card(self,x,y,w,h,title,lines,accent=BLUE,fill=WHITE,fontsize=18,linegap=31):
        self.rect(x,y,w,h,fill,'#D7E1E8',18,True)
        self.rect(x,y,9,h,accent,accent,4,False,0)
        self.text(x+28,y+39,title,22,NAVY,700)
        for i,line in enumerate(lines): self.text(x+28,y+77+i*linegap,line,fontsize,MUTED,400)
    def save(self,name):
        self.e.append('</svg>')
        (OUT/f'{name}.svg').write_text('\n'.join(self.e),encoding='utf-8')

color_names={BLUE:'Blue',TEAL:'Teal',GOLD:'Gold',RED:'Red'}

# 1. Implementation architecture
f=Figure(2400,1260,'QueueEase — System Architecture','Implemented application components and the data / event paths between them','Figure 8.1  |  System architecture')
f.text(95,213,'CLIENTS',15,BLUE,700,letter=2)
f.text(705,213,'APPLICATION SERVER',15,TEAL,700,letter=2)
f.text(1724,213,'PERSISTENCE & DELIVERY',15,GOLD,700,letter=2)
# client group
f.rect(82,242,505,850,'#EDF4F9','#D5E1EA',26)
f.card(112,285,445,134,'Visitor portal',['Find an organization and service','Join queue • track token • notifications'],BLUE)
f.card(112,450,445,134,'Staff workspace',['Assigned-service queue actions','Availability • serve • complete / skip'],TEAL)
f.card(112,615,445,134,'Organization admin',['Manage organization staff and services','Configure operating schedules'],GOLD)
f.card(112,780,445,134,'Platform admin',['Provision organization administrators','View platform-wide metrics'],RED)
f.card(112,945,445,105,'React + Vite UI',['Role-aware pages • responsive interface'],BLUE,fontsize=17)
# center app group
f.rect(635,242,965,850,'#EAF5F3','#CAE2DE',26)
f.card(674,285,875,148,'Express REST API',['JSON routes for auth, organizations, tokens, staff, notifications','Platform admin • organization admin • health • inquiry'],TEAL,fontsize=18)
f.card(674,466,875,142,'Middleware & access control',['Cookie-session authentication • role checks • tenant scoping','CORS • request limits • security headers • rate limits'],BLUE,fontsize=18)
f.card(674,642,415,182,'Queue and schedule services',['Queue order and state transitions','Schedule / timezone validation','Adaptive wait-time estimation'],GOLD,fontsize=18)
f.card(1129,642,420,182,'Realtime & messaging',['Server-sent events (SSE)','Visitor notifications','PostgreSQL event relay'],TEAL,fontsize=18)
f.card(674,856,875,156,'Prisma data access layer',['Typed persistence operations and transactions','Queue actions and event records committed together'],NAVY,fontsize=18)
# right persistence group
f.rect(1650,242,665,850,'#FBF5E8','#E7D7B1',26)
f.card(1690,285,585,225,'PostgreSQL database',['Organizations • users • roles','Services • counters • staff assignments','Queue sessions • tokens • queue events','Notifications • audit • auth sessions'],GOLD,fontsize=18,linegap=32)
f.card(1690,553,585,168,'Realtime relay tables',['RealtimeMessage for cross-process SSE delivery','Shared rate-limit buckets','Short-lived relay cleanup'],TEAL,fontsize=18)
f.card(1690,764,585,135,'SMTP provider',['Password recovery email','Organization inquiry delivery'],BLUE,fontsize=18)
# connectors: all client apps use API; API internal layers
f.path('M587 355 H630 V350 H668',BLUE,4)
f.path('M587 520 H618 V365 H668',TEAL,4)
f.path('M587 685 H610 V380 H668',GOLD,4)
f.path('M587 850 H602 V395 H668',RED,4)
f.path('M1110 433 V460',TEAL,4)
f.path('M1110 608 V635 H880 V636',BLUE,4)
f.path('M1110 608 V635 H1335 V636',TEAL,4)
f.path('M880 828 V846',GOLD,4)
f.path('M1337 828 V838 H1325 V846',TEAL,4)
f.path('M1550 910 H1630 V400 H1684',GOLD,4)
f.path('M1550 916 H1610 V620 H1684',TEAL,4)
f.path('M1550 500 H1620 V830 H1684',BLUE,3,dash='10 9')
# SSE return path
f.path('M1700 705 H1628 V1130 H400 V1098',TEAL,3,dash='10 9')
f.pill(1015,1142,'Live queue events to connected clients',PALE_TEAL,TEAL)
f.save('01-system-architecture')

# 2. Queue workflow
f=Figure(2400,1520,'QueueEase — Queue Workflow','Visitor self-service, staff processing, and live updates follow the implemented queue lifecycle','Figure 8.2  |  Queue workflow and token lifecycle')
# lane backgrounds and labels
f.rect(82,205,2235,510,'#EDF5FA','#D7E4ED',24)
f.rect(82,756,2235,515,'#EEF7F5','#D5E8E3',24)
f.pill(112,225,'VISITOR',PALE_BLUE,BLUE)
f.pill(112,776,'STAFF',PALE_TEAL,TEAL)
# visitor sequence top row
xs=[150,555,960,1365,1770]
titles=['Choose','Validate','Join queue','Track live','Receive updates']
lines=[['Organization, service','and optional counter'],['Role and active service','Operating schedule','Local date / timezone'],['Create today’s session','Issue next token number','Save event transactionally'],['Token status and queue','position • wait estimate'],['SSE queue updates','In-app notification','Updated ETA / next turn']]
acc=[BLUE,GOLD,TEAL,BLUE,TEAL]
for i,x in enumerate(xs):
    f.card(x,295,330,235,titles[i],lines[i],acc[i],fontsize=17,linegap=34)
    if i<len(xs)-1: f.line(x+337,405,xs[i+1]-14,405,BLUE,4)
# visitor valid/reject hint
f.text(630,576,'If closed, inactive, or invalid: request is rejected with a clear response',16,RED,600)
f.line(720,540,720,562,RED,3,marker=False)
f.text(145,649,'Estimate adapts to completed handling times (recent history); falls back to the service estimate when no history exists.',16,MUTED,500)
# staff lane, state transitions horizontal
f.card(150,884,350,205,'Assigned queue',['One active service per staff','Counter-scoped where assigned','Staff must be Online'],TEAL,fontsize=17,linegap=33)
f.line(510,980,610,980,TEAL,4)
# lifecycle status nodes
states=[('WAITING',BLUE,PALE_BLUE),('CALLED',GOLD,PALE_GOLD),('SERVING',TEAL,PALE_TEAL),('COMPLETED',NAVY,'#E8EDF2')]
sx=[630,980,1330,1680]
for (name,col,fill),x in zip(states,sx):
    f.rect(x,914,270,135,fill,col,22,True,3)
    f.text(x+135,972,name,23,col,700,'middle',1)
    sub={'WAITING':'issued in order','CALLED':'accepted by staff','SERVING':'service in progress','COMPLETED':'terminal state'}[name]
    f.text(x+135,1011,sub,16,MUTED,500,'middle')
    if x != sx[-1]: f.line(x+277,980,x+337,980,TEAL,4)
f.text(1042,1090,'staff accepts next token',15,MUTED,500,'middle')
f.text(1380,1090,'staff starts service',15,MUTED,500,'middle')
# exception terminal states
f.path('M765 1058 V1150 H725',RED,3)
f.path('M1115 1058 V1150 H1135',RED,3)
f.rect(545,1110,330,78,PALE_RED,'#E6C6C9',18,False,2)
f.text(710,1158,'CANCELLED • visitor request',16,RED,700,'middle')
f.rect(990,1110,340,78,PALE_RED,'#E6C6C9',18,False,2)
f.text(1160,1158,'SKIPPED • staff action',16,RED,700,'middle')
# persistent updates/realtime feedback
f.path('M1820 980 H1960 V1080 H2110',GOLD,4)
f.rect(1960,1081,320,133,PALE_GOLD,'#E7D7B1',20,False,2)
f.text(2120,1123,'Commit state + event',18,NAVY,700,'middle')
f.text(2120,1155,'Notify queue visitors',16,MUTED,500,'middle')
f.text(2120,1183,'Recalculate position / ETA',16,MUTED,500,'middle')
f.path('M2120 1075 V680 H2040 V535',TEAL,3,dash='10 8')
f.pill(1850,647,'Realtime refresh',PALE_TEAL,TEAL)
f.text(1120,1322,'Queue changes are stored in PostgreSQL and broadcast to connected visitors through server-sent events.',17,MUTED,500,'middle')
f.save('02-queue-workflow')

# 3. Core ER / relational model
f=Figure(2400,1620,'QueueEase — Core Data Model','Entity relationships abstracted from the Prisma schema; optional foreign keys and tenant scope follow implementation','Figure 8.3  |  Core entity-relationship model')
def entity(x,y,w,h,name,fields,accent=BLUE):
    f.rect(x,y,w,h,WHITE,'#C9D6DF',16,True)
    f.rect(x,y,w,48,accent,accent,14,False,0)
    f.rect(x,y+34,w,14,accent,accent,0,False,0)
    f.text(x+18,y+32,name,19,WHITE,700)
    for i,item in enumerate(fields): f.text(x+18,y+78+i*28,item,15,MUTED,500)
# connectors first, behind entities
def rel(d,label,tx,ty,color=BLUE,dash=None):
    f.path(d,color,3,dash=dash)
    f.pill(tx,ty,label,WHITE,color)
# core domain relations (orthogonal paths keep the model readable)
rel('M405 404 H530','1 : many',420,365,BLUE)                               # Organization -> Service
rel('M795 404 H915','1 : many',805,365,BLUE)                               # Service -> Counter
rel('M250 515 V550 H1550 V515','1 : many',850,534,BLUE)                   # Organization -> QueueSession
rel('M665 515 V585 H1500 V515','1 : many',990,570,TEAL)                   # Service -> QueueSession
rel('M1050 515 V650 H1460 V720','1 : 0..many',1130,625,GOLD)              # Counter -> Token; token counter optional
rel('M1550 515 V720','1 : many',1565,565,TEAL)                            # QueueSession -> Token
rel('M1770 815 H1635','1 : many',1650,780,GOLD)                            # User -> Token; token user optional
rel('M1465 925 V1010','1 : many',1480,945,TEAL)                            # Token -> QueueEvent
rel('M1910 915 V1000','1 : many',1925,940,BLUE)                            # User -> Notification
rel('M1635 850 H1700 V1080 H1770','1 : 0..many',1644,1042,GOLD)          # Token -> Notification; notification token optional
rel('M2055 815 H2110','1 : many',2055,780,BLUE)                            # User -> Session
# entities
entity(125,320,280,195,'Organization',['PK id','mainOrganizationId?','name • sector • timezone'],BLUE)
entity(530,320,265,195,'Service',['PK id','FK organizationId','name • status • wait fallback'],BLUE)
entity(915,320,265,195,'Counter',['PK id','FK organizationId','FK serviceId • label'],BLUE)
entity(1390,320,320,195,'QueueSession',['PK id','FK organizationId • serviceId','sessionDate • status • sequence'],TEAL)
entity(1300,720,335,205,'Token',['PK id','FK sessionId • userId?','FK counterId? • tokenNumber','status • issuedAt • timestamps'],TEAL)
entity(1770,615,285,205,'User',['PK id','FK organizationId?','role • status • availability'],BLUE)
entity(1300,1010,335,175,'QueueEvent',['PK id','FK tokenId • actorUserId?','eventType • eventTime • note'],TEAL)
entity(1770,1000,300,175,'Notification',['PK id','FK userId • tokenId?','type • message • readAt'],BLUE)
entity(2110,720,200,195,'Session',['PK id','FK userId','tokenHash • expiresAt','revokedAt'],BLUE)
# Auditing deliberately sits outside the FK diagram: its actor / tenant identifiers
# are nullable scalar fields and are not Prisma relations in the implementation.
entity(125,875,510,190,'AuditLog*',['actor / organization identifiers are stored as fields','action • entity type and id • details JSON','*no Prisma relation is declared for these identifiers'],GOLD)
# legend
f.rect(82,1430,2235,100,'#EFF3F6','#D7E1E8',16,False,1)
f.text(115,1471,'KEY',15,NAVY,700,letter=1.5)
f.text(235,1471,'PK  Primary key',16,MUTED,500)
f.text(475,1471,'FK  Foreign key',16,MUTED,500)
f.text(715,1471,'?  Nullable / optional reference',16,MUTED,500)
f.text(1100,1471,'1 : many  One parent can relate to multiple child records',16,MUTED,500)
f.text(115,1506,'QueueSession is unique by service and date. StaffService uniquely assigns a user to one service and an optional counter. AuditLog IDs are scalar fields, not Prisma relations.',15,MUTED,500)
f.save('03-core-data-model')

print('Created:', ', '.join(sorted(p.name for p in OUT.glob('*.svg'))))
