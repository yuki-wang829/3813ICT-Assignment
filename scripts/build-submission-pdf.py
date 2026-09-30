"""Build the Canvas hand-in: identity/links, raw Phase2.md, then referenced screenshots.
Run with Python, ReportLab and pypdf installed. PDF_FONT_DIR can override the Arial folder.
The full documentation package is separate; no application code is changed.
"""
from pathlib import Path
import os, textwrap, hashlib
from io import BytesIO
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Preformatted, Image
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader, PdfWriter

root=Path(__file__).resolve().parents[1]
fonts=Path(os.getenv('PDF_FONT_DIR','/System/Library/Fonts/Supplemental'))
pdfmetrics.registerFont(TTFont('ArialDoc',str(fonts/'Arial.ttf')))
pdfmetrics.registerFont(TTFont('ArialDocBold',str(fonts/'Arial Bold.ttf')))
body=ParagraphStyle('Body',fontName='ArialDoc',fontSize=11,leading=16,spaceAfter=10)
heading=ParagraphStyle('Heading',fontName='ArialDocBold',fontSize=17,leading=22,spaceAfter=18)
small=ParagraphStyle('Small',parent=body,fontSize=9,leading=13)
rawstyle=ParagraphStyle('Raw',fontName='Courier',fontSize=8,leading=10.5)
story=[]
def p(t,style=body):story.append(Paragraph(t,style))
def link(label,url):return '<link href="'+url+'" color="#245688">'+label+'</link>'
base='https://github.com/yuki-wang829/3813ICT-Assignment'
branch=base+'/tree/phase2/mongodb'
blob=base+'/blob/phase2/mongodb/'
p('3813ICT Phase 2 - YuxinChat',heading)
p('Yuxin Wang')
p('Student number: s5415967')
p('Workshop: Wednesday 3:00 PM')
p('Prepared: 30 September 2026')
p('Submission branch: phase2/mongodb')
story.append(Spacer(1,15))
p('Repository',heading)
p(link(base,base),small)
p(link(branch,branch),small)
p(link('Phase2.md',blob+'Phase2.md'),small)
story.append(Spacer(1,15))
p('Submission contents',heading)
p('1. Complete raw Phase2.md, with Markdown syntax preserved.')
p('2. Desktop and mobile application screenshots.')
p('The exact Phase2.md file is also attached inside this PDF. Long source lines wrap to fit the page.',small)
p('Supporting documents in GitHub:',small)
for label,path in [('REST and Socket.IO API','docs/Phase2-API.md'),('Automated test inventory','docs/Phase2-Test-Inventory.md'),('Updated storyboards','docs/design/phase2-revised-storyboards.md')]:p(link(label,blob+path),small)
p('The recorded test results and screenshots are dated 24 September 2026.',small)
raw=(root/'Phase2.md').read_bytes()
story.append(PageBreak())
for line in raw.decode('utf-8').splitlines():
 for part in textwrap.wrap(line,105,expand_tabs=False,replace_whitespace=False,drop_whitespace=False,break_on_hyphens=False) or ['']:
  story.append(Preformatted(part,rawstyle))
for label,name,width in [('Desktop chat','desktop-chat.png',487),('Mobile chat','mobile-chat.png',270)]:
 story.append(PageBreak());p(label,heading)
 p('Screenshot from the browser test on 24 September 2026. The green image is a synthetic upload fixture.',small)
 im=Image(str(root/'docs/verification'/name));im.drawHeight=im.imageHeight*width/im.imageWidth;im.drawWidth=width;story.append(im)
def footer(c,d):
 c.setFont('ArialDoc',8);c.drawString(54,28,'Yuxin Wang | s5415967 | Wednesday 3:00 PM');c.drawRightString(541,28,str(d.page))
buffer=BytesIO()
SimpleDocTemplate(buffer,pagesize=(595,842),leftMargin=54,rightMargin=54,topMargin=48,bottomMargin=48,title='3813ICT Phase 2 Submission - Yuxin Wang',author='Yuxin Wang').build(story,onFirstPage=footer,onLaterPages=footer)
writer=PdfWriter();writer.clone_document_from_reader(PdfReader(buffer));writer.add_attachment('Phase2.md',raw)
out=root/'output/pdf/Phase2_Submission_s5415967.pdf';out.parent.mkdir(parents=True,exist_ok=True)
with out.open('wb') as f:writer.write(f)
print(out)
reader=PdfReader(out)
assert reader.attachments['Phase2.md'][0]==raw
print('Pages:',len(reader.pages),'| Attached Markdown SHA-256:',hashlib.sha256(raw).hexdigest())
