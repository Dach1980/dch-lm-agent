from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from PIL import Image,ImageDraw,ImageFont
import hashlib,json
D=Path('evidence/pdf'); F='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; B='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
pdfmetrics.registerFont(TTFont('D',F));pdfmetrics.registerFont(TTFont('DB',B))
c=canvas.Canvas(str(D/'synthetic-project.pdf'),pagesize=A4,invariant=1);c.setTitle('Учебный комплект — ДЧ');c.setAuthor('DCH laboratory — synthetic only')
def header(n,title):
 c.setFillColorRGB(.05,.18,.3);c.rect(36,760,523,46,fill=1,stroke=0);c.setFillColorRGB(1,1,1);c.setFont('DB',16);c.drawString(49,778,title);c.setFillColorRGB(0,0,0);c.setFont('D',9);c.drawString(38,28,f'Синтетический комплект • не для строительства | лист {n}/4')
header(1,'Пояснительная записка — ОВ');c.setFont('D',13)
for i,t in enumerate(['Объект: учебный склад.','Площадь помещения: 120 м².','Требуемый воздухообмен: 2400 м³/ч.','Длина трубопровода: 18,5 м.','Диаметр трубы: Ø100 мм.','Примечание: проверить согласованность со спецификацией.']):c.drawString(43,713-i*29,t)
c.showPage();header(2,'Спецификация — Ведомость М1');c.setFont('D',12)
cols=[42,105,338,443,550]; ys=[700,666,632,598]
for x in cols:c.line(x,598,x,700)
for y in ys:c.line(42,y,550,y)
# draw cells column-major: geometry is clear to a human, extraction order differs from row grouping
for x,items in zip([49,112,345,450],[['Поз.','1','2'],['Наименование','Воздуховод','Решётка'],['Размер','Ø250 мм','300×200'],['Количество','18 м','5 шт.']]):
 for y,t in zip([679,645,611],items):c.drawString(x,y,t)
c.showPage();header(3,'Сканированный лист — без текстового слоя');img=Image.new('RGB',(1400,850),'white');d=ImageDraw.Draw(img);font=ImageFont.truetype(F,44)
for i,t in enumerate(['Акт осмотра (растровый образец)','Контрольная отметка: +3,450 м','Диаметр выпуска: 160 мм','Маркер РАСТР-73']):d.text((55,70+i*145),t,fill='black',font=font)
c.drawImage(ImageReader(img),42,390,width=509,height=309);c.showPage();header(4,'Фрагмент условного плана — векторная геометрия');c.setLineWidth(2);c.rect(66,365,442,270);c.setStrokeColorRGB(.15,.35,.65);c.line(90,455,470,455);c.circle(145,455,15,stroke=1);c.circle(390,455,15,stroke=1);c.setStrokeColorRGB(0,0,0);c.setFont('D',12);c.drawString(125,478,'К1-1');c.drawString(370,478,'К1-2');c.drawString(118,422,'Ø100');c.drawString(310,422,'i=0,02');c.line(145,400,390,400);c.line(145,392,145,408);c.line(390,392,390,408);c.drawString(248,382,'6000');c.showPage();c.save()
print(hashlib.sha256((D/'synthetic-project.pdf').read_bytes()).hexdigest())
