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


def para(t,style='BodyText'):return Paragraph(t,styles[style])
def page(title):story.extend([PageBreak(),para(title,'Heading1')])
story.append(para('3813ICT Phase 2 - YuxinChat','Heading1'))
markdown(root/'Phase2.md')
for title,name in [('Server API and Socket.IO','docs/Phase2-API.md'),('Automated tests','docs/Phase2-Test-Inventory.md'),('Updated storyboards','docs/design/phase2-revised-storyboards.md')]:
 if title=='Server API and Socket.IO':story.extend([Spacer(1,14),para(title,'Heading1')])
 else:page(title)
 markdown(root/name)
page('Desktop and mobile screenshots')
story.append(para('Screenshots from the browser test on 24 September 2026. The green image is an upload test image.'))
for name,width in [('desktop-chat.png',400),('mobile-chat.png',150)]:
 story.append(para('Desktop' if name.startswith('desktop') else 'Mobile','Heading2'))
 im=Image(str(root/'docs/verification'/name));im.drawHeight=im.imageHeight*width/im.imageWidth;im.drawWidth=width;story.append(im)
page('Raw Phase2.md')
story.append(para('The original Markdown is included below as required. Long lines wrap to fit the page.'))
for line in (root/'Phase2.md').read_text().splitlines():
 for part in textwrap.wrap(line,108,replace_whitespace=False,drop_whitespace=False) or ['']:
  story.append(Preformatted(part,styles['Raw']))
def footer(canvas,doc):
 canvas.setFont('Body',8);canvas.drawString(54,28,'Yuxin Wang | s5415967 | 3813ICT Phase 2');canvas.drawRightString(541,28,str(doc.page))
output=root/'output/pdf/3813ICT_Phase2_Yuxin_Wang_s5415967.pdf'
SimpleDocTemplate(str(output),pagesize=(595,842),leftMargin=54,rightMargin=54,topMargin=45,bottomMargin=48,title='3813ICT Phase 2 - YuxinChat',author='Yuxin Wang').build(story,onFirstPage=footer,onLaterPages=footer)
print(output)
