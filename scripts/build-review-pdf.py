"""Build the dated review package; needs ReportLab and an Arial-compatible TTF family.
Run from repository root. Set PDF_FONT_DIR outside macOS to a directory containing Arial.ttf
and Arial Bold.ttf. PDF is a review draft, not a submission or completeness assertion.
"""
from pathlib import Path
import os,re,textwrap,html
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle,PageBreak,Preformatted,Image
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
styles.add(ParagraphStyle('Raw',fontName='Courier',fontSize=6.3,leading=8))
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
 lines=source.read_text().splitlines();i=0
 while i<len(lines):
  line=lines[i].strip()
  if not line:i+=1;continue
  if line.startswith('```'):
   language=line[3:];i+=1;block=[]
   while i<len(lines) and not lines[i].startswith('```'):block.append(lines[i]);i+=1
   # Preserve Mermaid source legibly; actual page-state diagrams are in the design section.
   if language=='mermaid':story.append(Paragraph('Architecture / flow notation (source form)',styles['Heading3']))
   wrapped='\n'.join(piece for l in block for piece in (textwrap.wrap(l,100,replace_whitespace=False,drop_whitespace=False) or ['']))
   story.append(Preformatted(wrapped,styles['Raw']));story.append(Spacer(1,8));i+=1;continue
  if line.startswith('|'):
   rows=[]
   while i<len(lines) and lines[i].strip().startswith('|'):
    cells=lines[i].strip().strip('|').split('|')
    if not all(re.fullmatch(r'\s*:?-+:?\s*',c) for c in cells):rows.append([Paragraph(fmt(c.strip(),source),styles['Cell']) for c in cells])
    i+=1
   n=len(rows[0]);rows=[r[:n]+['']*max(0,n-len(r)) for r in rows]
   table=Table(rows,colWidths=[487/n]*n,repeatRows=1,hAlign='LEFT')
   table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#eaf0fb')),('VALIGN',(0,0),(-1,-1),'TOP'),('GRID',(0,0),(-1,-1),.3,colors.HexColor('#ccd5e3')),('LEFTPADDING',(0,0),(-1,-1),6),('RIGHTPADDING',(0,0),(-1,-1),6),('TOPPADDING',(0,0),(-1,-1),6),('BOTTOMPADDING',(0,0),(-1,-1),6)]))
   story.extend([table,Spacer(1,10)]);continue
  if line.startswith('#'):
   level=len(line)-len(line.lstrip('#'));story.append(Paragraph(fmt(line.lstrip('# ').strip(),source),styles['Heading'+str(min(level,3))]));i+=1;continue
  if line.startswith('- '):story.append(Paragraph('- '+fmt(line[2:],source),styles['BodyText']));i+=1;continue
  para=[line];i+=1
  while i<len(lines) and lines[i].strip() and not lines[i].startswith(('#','|','- ','```')):para.append(lines[i].strip());i+=1
  story.append(Paragraph(fmt(' '.join(para),source),styles['BodyText']))

story.extend([Paragraph('YuxinChat',styles['Title']),Paragraph('3813ICT - Phase 2 review package',styles['Heading1']),Spacer(1,12),Paragraph('REVIEW DRAFT | 21 September 2026',styles['Heading2']),Paragraph('Yuxin Wang | s5415967 | Wednesday 3:00 PM',styles['BodyText']),Paragraph('Branch: phase2/mongodb. Identity and workshop details must be confirmed before submission.',styles['BodyText']),Paragraph('This package describes implemented behavior and recorded verification. Remaining specification, accessibility and delivery checks are explicitly listed. It is not a Canvas submission receipt.',styles['BodyText']),Spacer(1,16)])
files=['Phase2.md','docs/Phase2-API.md','docs/Phase2-Test-Inventory.md','docs/design/phase2-revised-storyboards.md','docs/Phase2-Demo-and-Submission.md']
for i,name in enumerate(files,1):story.append(Paragraph(f'{i}. {name}',styles['BodyText']))
for name in files:story.append(PageBreak());markdown(root/name)
story.extend([PageBreak(),Paragraph('Implementation frames: desktop and mobile',styles['Heading1']),Paragraph('Captured during browser acceptance. The green rectangle is the synthetic uploaded test image. These are implementation screenshots, not pre-code storyboards.',styles['BodyText'])])
for name,width in [('desktop-chat.png',487),('mobile-chat.png',250)]:
 if name.startswith('mobile'):story.append(PageBreak())
 image=Image(str(root/'docs/verification'/name));image.drawHeight=image.imageHeight*width/image.imageWidth;image.drawWidth=width
 story.append(Paragraph(name,styles['Heading2']));story.append(image)
story.extend([PageBreak(),Paragraph('Appendix: raw Phase2.md',styles['Heading1']),Paragraph('Exact characters are preserved except for visual line wrapping. The repository Markdown remains the editable source.',styles['BodyText'])])
raw=(root/'Phase2.md').read_text()
for line in raw.splitlines():
 for part in textwrap.wrap(line,108,replace_whitespace=False,drop_whitespace=False) or ['']:
  story.append(Preformatted(part,styles['Raw']))
def footer(canvas,doc):
 canvas.setFont('Body',8);canvas.setFillColor(colors.HexColor('#52637b'))
 canvas.drawString(54,28,'YuxinChat | Phase 2 | REVIEW DRAFT - 21 September 2026')
 canvas.drawRightString(541,28,str(doc.page))
output=root/'output/pdf/Phase2-review-draft.pdf'
SimpleDocTemplate(str(output),pagesize=(595,842),leftMargin=54,rightMargin=54,topMargin=45,bottomMargin=48,title='YuxinChat Phase 2 review draft',author='Yuxin Wang').build(story,onFirstPage=footer,onLaterPages=footer)
print(output)
