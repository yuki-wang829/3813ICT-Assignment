"""Build the final Phase 2 submission PDF from versioned Markdown and evidence images.
Requires ReportLab; set PDF_FONT_DIR to Arial.ttf and Arial Bold.ttf on other systems.
Run: python3 scripts/build-final-pdf.py
"""
from pathlib import Path
import os,re,textwrap,html
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle,PageBreak,Preformatted,Image,CondPageBreak,KeepTogether
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
root=Path(__file__).resolve().parents[1]
font=Path(os.environ.get('PDF_FONT_DIR','/System/Library/Fonts/Supplemental'))
pdfmetrics.registerFont(TTFont('Body',str(font/'Arial.ttf')))
pdfmetrics.registerFont(TTFont('BodyBold',str(font/'Arial Bold.ttf')))
pdfmetrics.registerFontFamily('Body',normal='Body',bold='BodyBold',italic='Body',boldItalic='BodyBold')
styles=getSampleStyleSheet()
for name in ['Normal','BodyText','Heading1','Heading2','Heading3','Title']:
 styles[name].fontName='BodyBold' if name.startswith('Heading') or name=='Title' else 'Body'
styles['BodyText'].fontSize=9;styles['BodyText'].leading=13;styles['BodyText'].spaceAfter=7
for heading in ['Heading1','Heading2','Heading3']: styles[heading].keepWithNext=True
styles['Heading1'].fontSize=18;styles['Heading1'].leading=23
styles['Heading2'].fontSize=13;styles['Heading2'].leading=17
styles.add(ParagraphStyle('Cell',fontName='Body',fontSize=7.2,leading=10,wordWrap='CJK'))
styles.add(ParagraphStyle('Raw',fontName='Courier',fontSize=7,leading=9))
styles.add(ParagraphStyle('TableHeading',parent=styles['Heading2'],keepWithNext=False))
story=[]
repo='https://github.com/yuki-wang829/3813ICT-Assignment/blob/phase2/mongodb/'
def fmt(text,source):
 text=text.replace('–','-').replace('—','-').replace('→',' -> ').replace('×','x')
 text=html.escape(text)
 def link(m):
  label,url=m.groups()
  if not url.startswith(('http://','https://')):
   url=repo+(source.parent/url).resolve().relative_to(root).as_posix()
  return f'<link href="{html.escape(url,quote=True)}" color="#315da8">{label}</link>'
 text=re.sub(r'\[([^\]]+)\]\(([^)]+)\)',link,text)
 text=re.sub(r'\*\*([^*]+)\*\*',r'<b>\1</b>',text)
 text=re.sub(r'`([^`]+)`',r'<font color="#315da8">\1</font>',text)
 return text

def markdown(source):
 lines=source.read_text().splitlines();i=1 if lines and lines[0].startswith('# ') else 0
 while i<len(lines):
  line=lines[i].strip()
  if not line:i+=1;continue
  if line.startswith('```'):
   language=line[3:];i+=1;block=[]
   while i<len(lines) and not lines[i].startswith('```'):block.append(lines[i]);i+=1
   # Preserve Mermaid source legibly; actual page-state diagrams are in the design section.
   if language=='mermaid':
    story.append(Paragraph('See the architecture and workflow figures in the visual design section; editable Mermaid source is preserved in Appendix E.',styles['BodyText']));i+=1;continue
   wrapped='\n'.join(piece for l in block for piece in (textwrap.wrap(l,100,replace_whitespace=False,drop_whitespace=False) or ['']))
   story.append(KeepTogether([Preformatted(wrapped,styles['Raw'])]));story.append(Spacer(1,8));i+=1;continue
  if line.startswith('|'):
   rows=[]
   while i<len(lines) and lines[i].strip().startswith('|'):
    cells=lines[i].strip().strip('|').split('|')
    if not all(re.fullmatch(r'\s*:?-+:?\s*',c) for c in cells):rows.append([Paragraph(fmt(c.strip(),source),styles['Cell']) for c in cells])
    i+=1
   n=len(rows[0]);rows=[r[:n]+['']*max(0,n-len(r)) for r in rows]
   table=Table(rows,colWidths=([125,362] if n==2 else [110,237,140] if n==3 else [95,130,120,142] if n==4 else [487/n]*n),repeatRows=1,hAlign='LEFT')
   table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#eaf0fb')),('VALIGN',(0,0),(-1,-1),'TOP'),('GRID',(0,0),(-1,-1),.3,colors.HexColor('#ccd5e3')),('LEFTPADDING',(0,0),(-1,-1),6),('RIGHTPADDING',(0,0),(-1,-1),6),('TOPPADDING',(0,0),(-1,-1),6),('BOTTOMPADDING',(0,0),(-1,-1),6)]))
   story.extend([table,Spacer(1,10)]);continue
  if line.startswith('#'):
   if line=='## Browser scenarios':story.append(PageBreak())
   level=len(line)-len(line.lstrip('#'));following=next((l.strip() for l in lines[i+1:] if l.strip()),'')
   style=styles['Heading'+str(min(level,3))]
   if following.startswith('|'):story.append(CondPageBreak(100));style=styles['TableHeading']
   story.append(Paragraph(fmt(line.lstrip('# ').strip(),source),style));i+=1;continue
  if line.startswith('**'):
   story.append(Paragraph(fmt(line,source),styles['BodyText']));i+=1;continue
  if line.startswith('- '):story.append(Paragraph('- '+fmt(line[2:],source),styles['BodyText']));i+=1;continue
  para=[line];i+=1
  while i<len(lines) and lines[i].strip() and not lines[i].startswith(('#','|','- ','```')):para.append(lines[i].strip());i+=1
  story.append(Paragraph(fmt(' '.join(para),source),styles['BodyText']))


from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.graphics.shapes import Drawing,Rect,String,Line,Polygon
from reportlab.lib.utils import ImageReader
class FinalDoc(SimpleDocTemplate):
 def beforeDocument(self):self.heading_count=0
 def afterFlowable(self,f):
  if isinstance(f,Paragraph) and f.style.name=='Heading1' and f.getPlainText() not in ['Contents','Phase 2 - Final submission documentation']:
   self.heading_count+=1
   key='section-%d'%self.heading_count
   self.canv.bookmarkPage(key)
   self.canv.addOutlineEntry(f.getPlainText(),key,0,False)
   self.notify('TOCEntry',(0,f.getPlainText(),self.page,key))

def para(t,style='BodyText'):return Paragraph(t,styles[style])
def page(title):story.extend([PageBreak(),para(title,'Heading1')])
blue=colors.HexColor('#315da8');ink=colors.HexColor('#192d4b');light=colors.HexColor('#edf2fc')
def box(d,x,y,w,h,title,lines=()):
 d.add(Rect(x,y,w,h,rx=8,ry=8,fillColor=light,strokeColor=colors.HexColor('#ccd5e3')))
 d.add(String(x+10,y+h-19,title,fontName='BodyBold',fontSize=10,fillColor=ink))
 for j,t in enumerate(lines):d.add(String(x+10,y+h-36-j*14,t,fontName='Body',fontSize=8,fillColor=ink))
def arrow(d,x,y,x2,y2,label=None):
 d.add(Line(x,y,x2,y2,strokeColor=blue,strokeWidth=1.2))
 import math
 a=math.atan2(y2-y,x2-x);sz=5
 d.add(Polygon([x2,y2,x2-sz*math.cos(a-.5),y2-sz*math.sin(a-.5),x2-sz*math.cos(a+.5),y2-sz*math.sin(a+.5)],fillColor=blue,strokeColor=blue))
 if label:d.add(String((x+x2)/2+5,(y+y2)/2+4,label,fontName='Body',fontSize=8,fillColor=ink))

story.extend([Spacer(1,70),para('3813ICT  |  SOFTWARE FRAMEWORKS','Heading2'),Spacer(1,24),para('YuxinChat','Title'),para('Phase 2 - Final submission documentation','Heading1'),Spacer(1,24),para('Yuxin Wang  |  s5415967','Heading2'),para('Workshop: Wednesday 3:00 PM'),para('Prepared: 24 September 2026'),Spacer(1,25),para('Angular + Express + MongoDB + Socket.IO','Heading2'),para('Persistent group and channel chat with independent administration workflows, image messaging and automated verification.'),Spacer(1,30),para('<b>GitHub repository</b>'),para('<link href="https://github.com/yuki-wang829/3813ICT-Assignment" color="#315da8">https://github.com/yuki-wang829/3813ICT-Assignment</link>'),para('<b>Submission branch:</b> <link href="https://github.com/yuki-wang829/3813ICT-Assignment/tree/phase2/mongodb" color="#315da8">phase2/mongodb</link>'),para('<b>Application code baseline:</b> bda1616'),Spacer(1,20),para('Includes requirements, architecture, data relationships, complete REST/Socket.IO contract, test inventory, updated responsive designs and raw Phase2.md. The private repository must be accessible to the marker.')])
page('Contents')
toc=TableOfContents();toc.levelStyles=[ParagraphStyle('TOC',fontName='Body',fontSize=10,leading=15,spaceBefore=8,leftIndent=0,firstLineIndent=0)];story.append(toc)
page('Submission requirements and evidence map')
story.append(para('The Phase 2 Canvas assignment and rubric were checked on 24 September 2026. This package follows the PDF requirement to include identity, repository link and raw Markdown, alongside the documentation maintained in the repository.'))
items=[['Required evidence','Location in this PDF'],['Specifications and assumptions','Implementation document, sections 1-2 and 9'],['Angular components, services, models and routes','Implementation document, section 3; architecture figure'],['Data structures and relationships','Implementation document, section 4; relationship figure'],['Full REST and Socket.IO documentation','Appendix A, including disabled routes and error/permission contracts'],['Testing methodology, commands and automated test table','Implementation document, section 7; Appendix B'],['Updated responsive design and storyboards','Visual design figures; Appendix C and implementation frames'],['Git strategy and development history','Implementation document, section 8; repository commit history'],['Copy of raw Phase2.md','Appendix E (line-wrapped source, including Mermaid notation)']]
t=Table([[para(c) for c in r] for r in items],colWidths=[175,312]);t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),light),('VALIGN',(0,0),(-1,-1),'TOP'),('LINEBELOW',(0,0),(-1,-1),.3,colors.HexColor('#ccd5e3')),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7)]));story.append(t)
story.extend([Spacer(1,20),para('Final verification','Heading2'),para('24 September 2026: 55 backend tests, 42 frontend tests and 19 sequential browser scenario checks passed. Angular production build passed. These are distinct test layers; browser scenarios are not separately isolated unit tests.'),para('Source: <link href="https://lms.griffith.edu.au/courses/32897/assignments/145384" color="#315da8">Canvas Phase 2 assignment and rubric</link>; Assignment-2026 (2).pdf, Phase 2 submission section. Canvas upload and private-repository marker access are separate final delivery actions.')])
page('Implementation document')
markdown(root/'Phase2.md')
page('Visual design: architecture and relationships')
story.append(para('Figure 1. Application layers and persistence. HTTP and sockets both derive identity and authorization on the server. Images use protected HTTP binary transfer.'))
d=Drawing(487,280)
box(d,0,195,225,76,'Angular pages and shared UI',['HttpClient + bearer interceptor','Protected routes, forms and MediaImage'])
box(d,262,195,225,76,'Component-scoped ChatService',['Socket.IO lifecycle and signals','History merge, retry IDs and presence'])
box(d,0,90,225,72,'Express REST routes',['Authentication / validation / group authority','Requests, profiles, uploads and audit'])
box(d,262,90,225,72,'Socket.IO commands and events',['Session and parent-group access checks','Persist, acknowledge, then broadcast'])
box(d,100,0,287,57,'MongoDB - official Node.js driver',['users / groups / channels / messages / media / requests'])
arrow(d,112,195,112,162,'HTTP');arrow(d,375,195,375,162,'Socket.IO');arrow(d,112,90,190,57);arrow(d,375,90,297,57);story.append(d)
story.extend([Spacer(1,18),para('Figure 2. Core logical relationships (application references, not SQL foreign-key constraints). Group membership grants access to all eligible child channels.')])
d=Drawing(487,270)
box(d,0,181,145,80,'users',['id: numeric','username: stable references','avatarId -> media._id'])
box(d,171,181,145,80,'groups',['id: numeric','members/admins: usernames','embedded joinRequests'])
box(d,342,181,145,80,'channels',['id: numeric','groupId -> groups.id','access inherited from group'])
arrow(d,145,220,171,220);arrow(d,316,220,342,220)
box(d,0,25,145,93,'sessions / requests',['sessions.userId -> users.id','requests: requester + scope','review metadata retained'])
box(d,171,25,145,93,'messages',['channelId -> channels.id','senderId -> users.id','imageId -> media._id'])
box(d,342,25,145,93,'media',['ownerId -> users.id','chat channelId when present','WebP bytes in MongoDB'])
arrow(d,73,181,73,118);arrow(d,400,181,280,118);arrow(d,316,72,342,72)
story.append(d)
page('Visual design: workflow and responsive storyboard')
story.append(para('Figure 3. Membership workflow. The request remains pending until a different assigned administrator approves the currently eligible applicant. Rejection preserves the reason and allows resubmission.'))
d=Drawing(487,148)
box(d,0,83,145,58,'Register / sign in',['No membership from registration'])
box(d,171,83,145,58,'Request membership',['Pending; no chat access'])
box(d,342,83,145,58,'Independent review',['Age / bans / authority checked'])
arrow(d,145,112,171,112);arrow(d,316,112,342,112)
box(d,171,0,145,58,'Approved',['All eligible group channels'])
box(d,342,0,145,58,'Rejected',['Reason and history retained'])
arrow(d,392,83,282,58);arrow(d,432,83,432,58);story.append(d)
story.append(para('Figure 4. Revised chat storyboard (documented after implementation, September 2026). Desktop keeps conversations and messages side by side; narrow screens alternate panes.','BodyText'))
d=Drawing(487,300)
# Structural wireframe, labels rather than simulated functionality
box(d,0,22,312,260,'Desktop',[''])
for x,y,w,h,label in [(10,42,86,206,'Channels'),(105,215,197,35,'Channel / online roster'),(105,82,197,126,'Scrollable message bubbles'),(105,42,197,33,'Attachment + composer')]:
 d.add(Rect(x,y,w,h,fillColor=colors.white,strokeColor=colors.HexColor('#aabbd7')));d.add(String(x+5,y+h-15,label,fontName='Body',fontSize=8,fillColor=ink))
box(d,337,22,150,260,'Narrow screen',[''])
for y,h,label in [(215,35,'Back / channel / status'),(90,118,'Messages (one pane)'),(42,41,'Composer / send')]:
 d.add(Rect(347,y,130,h,fillColor=colors.white,strokeColor=colors.HexColor('#aabbd7')));d.add(String(352,y+h-15,label,fontName='Body',fontSize=8,fillColor=ink))
story.append(d)
story.append(para('Labels, inline feedback, visible connection state and wrapping controls support clear interaction. Invalid uploads leave useful errors; failed sends retain drafts. These design choices and viewport checks do not constitute formal accessibility certification.'))
for title,name in [('Appendix A - REST and Socket.IO contract','docs/Phase2-API.md'),('Appendix B - Automated test inventory','docs/Phase2-Test-Inventory.md'),('Appendix C - Revised responsive storyboards','docs/design/phase2-revised-storyboards.md')]:
 page(title);markdown(root/name)
page('Appendix D - Implementation evidence')
story.append(para('Captured in the successful 24 September browser acceptance run using synthetic accounts and an isolated database. The green rectangle is a generated upload fixture. These images show implemented screens, not pre-development wireframes.'))
for name,width in [('desktop-chat.png',487),('mobile-chat.png',260)]:
 if name.startswith('mobile'):story.append(PageBreak())
 story.append(para('Desktop chat' if name.startswith('desktop') else 'Narrow-screen chat (390-pixel viewport)','Heading2'))
 im=Image(str(root/'docs/verification'/name));im.drawHeight=im.imageHeight*width/im.imageWidth;im.drawWidth=width;story.append(im)
page('Appendix E - Raw Phase2.md')
story.append(para('The complete Markdown source follows. Long lines wrap visually; the editable file is Phase2.md in the submission branch. No sections are omitted.'))
for line in (root/'Phase2.md').read_text().splitlines():
 for part in textwrap.wrap(line,108,replace_whitespace=False,drop_whitespace=False) or ['']:
  story.append(Preformatted(part,styles['Raw']))
def footer(canvas,doc):
 canvas.saveState();canvas.setFont('Body',8);canvas.setFillColor(colors.HexColor('#52637b'))
 canvas.drawString(54,28,'YuxinChat | 3813ICT Phase 2 | Yuxin Wang | 24 September 2026')
 canvas.drawRightString(541,28,str(doc.page));canvas.restoreState()
output=root/'output/pdf/3813ICT_Phase2_Yuxin_Wang_s5415967.pdf';output.parent.mkdir(parents=True,exist_ok=True)
FinalDoc(str(output),pagesize=(595,842),leftMargin=54,rightMargin=54,topMargin=45,bottomMargin=48,title='YuxinChat - 3813ICT Phase 2 Final Documentation',author='Yuxin Wang').multiBuild(story,onFirstPage=footer,onLaterPages=footer)
print(output)
