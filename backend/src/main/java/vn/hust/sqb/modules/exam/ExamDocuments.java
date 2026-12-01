package vn.hust.sqb.modules.exam;

import java.io.*;
import java.text.Normalizer;
import java.util.*;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;
import lombok.RequiredArgsConstructor;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.exam.ExamModels.*;

@Component
@RequiredArgsConstructor
class ExamDocuments {
    enum Format {
        PDF("pdf","application/pdf"), XLSX("xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        final String extension, mime;
        Format(String extension, String mime) { this.extension = extension; this.mime = mime; }
        static Format parse(String value) {
            return switch (value.toLowerCase(Locale.ROOT)) {
                case "pdf" -> PDF; case "excel","xlsx" -> XLSX;
                default -> throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE,"Chọn định dạng PDF hoặc Excel.");
            };
        }
    }
    private record Line(String label, String text, boolean image) {}
    private final ExamImages images;

    byte[] render(DocumentData doc, Format format, boolean withAnswers) throws IOException {
        var lines = new ArrayList<Line>();
        for (var item : doc.questions()) {
            var q = item.question();
            lines.add(new Line("Câu " + q.order(),q.content(),false));
            for (String uri : q.imageUrls()) lines.add(new Line("Ảnh câu " + q.order(),uri,true));
            for (var option : q.options()) {
                lines.add(new Line(option.key(),Objects.toString(option.text(),""),false));
                if (option.mediaUrl() != null && !option.mediaUrl().isBlank()) lines.add(new Line("Ảnh " + option.key(),option.mediaUrl(),true));
            }
        }
        if (withAnswers) {
            lines.add(new Line("Đáp án","",false));
            for (var item : doc.questions()) {
                var q = item.question();
                lines.add(new Line("Câu " + q.order(),item.answerKey(),false));
                if (item.explanation() != null && !item.explanation().isBlank()) lines.add(new Line("Lời giải",item.explanation(),false));
            }
        }
        var pictures = new HashMap<String,Optional<ExamImages.Picture>>();
        for (var line : lines) if (line.image()) pictures.computeIfAbsent(line.text(),images::read);
        try (var bytes = new ByteArrayOutputStream()) {
            if (format == Format.PDF) pdf(doc.title(),lines,pictures,bytes);
            else spreadsheet(doc.title(),lines,pictures,bytes);
            return bytes.toByteArray();
        }
    }

    private void pdf(String title, List<Line> lines, Map<String,Optional<ExamImages.Picture>> pictures, OutputStream out) throws IOException {
        try (var document = new PDDocument();
             var font = Objects.requireNonNull(PDDocument.class.getResourceAsStream("/org/apache/pdfbox/resources/ttf/LiberationSans-Regular.ttf"));
             var page = new PdfPage(document,PDType0Font.load(document,font))) {
            document.getDocumentInformation().setTitle(title);
            page.paragraph(title,17);
            for (var line : lines) {
                var picture = line.image() ? pictures.get(line.text()) : Optional.<ExamImages.Picture>empty();
                if (picture.isPresent()) {
                    page.paragraph(line.label(),10);
                    page.picture(picture.get());
                } else page.paragraph(line.label() + (line.text().isEmpty() ? "" : ". " + line.text()),11);
            }
            page.close();
            document.save(out);
        }
    }

    private static final class PdfPage implements AutoCloseable {
        private static final float MARGIN = 44, WIDTH = PDRectangle.A4.getWidth() - 2*MARGIN;
        private final PDDocument doc;
        private final PDType0Font font;
        private final Map<Integer,Float> widths = new HashMap<>();
        private PDPageContentStream stream;
        private float y;
        PdfPage(PDDocument doc, PDType0Font font) { this.doc=doc; this.font=font; }
        void space(float height) throws IOException {
            if (stream != null && y-height >= MARGIN) return;
            close();
            var page = new PDPage(PDRectangle.A4);
            doc.addPage(page);
            stream = new PDPageContentStream(doc,page);
            y = PDRectangle.A4.getHeight() - MARGIN;
        }
        void paragraph(String text, float size) throws IOException {
            String normalized = Normalizer.normalize(text,Normalizer.Form.NFC).replace("\r\n","\n").replace('\r','\n');
            var line = new StringBuilder();
            float width=0;
            for (int offset=0; offset<normalized.length();) {
                int ch=normalized.codePointAt(offset);
                offset+=Character.charCount(ch);
                if (ch=='\n') { write(line.toString(),size); line.setLength(0); width=0; continue; }
                if (Character.isISOControl(ch)) ch=' ';
                if (!widths.containsKey(ch)) {
                    try { widths.put(ch,font.getStringWidth(Character.toString(ch))); }
                    catch (IllegalArgumentException unavailable) { widths.put(ch,-1f); }
                }
                float unit=widths.get(ch);
                if (unit<0) { ch='?'; unit=font.getStringWidth("?"); }
                if (width+unit*size/1000>WIDTH && !line.isEmpty()) {
                    int split=line.lastIndexOf(" ");
                    String rest=split>0 ? line.substring(split+1) : "";
                    write(split>0 ? line.substring(0,split) : line.toString(),size);
                    line.setLength(0); line.append(rest); width=font.getStringWidth(rest)*size/1000;
                }
                line.appendCodePoint(ch); width+=unit*size/1000;
            }
            write(line.toString(),size); y-=3;
        }
        void write(String text,float size) throws IOException {
            space(size+4); stream.beginText(); stream.setFont(font,size); stream.newLineAtOffset(MARGIN,y-size);
            stream.showText(text); stream.endText(); y-=size+4;
        }
        void picture(ExamImages.Picture picture) throws IOException {
            float scale=Math.min(1,Math.min(WIDTH/picture.width(),190f/picture.height()));
            float height=scale*picture.height();
            space(height+5);
            var image=PDImageXObject.createFromByteArray(doc,picture.bytes(),"question");
            stream.drawImage(image,MARGIN,y-height,scale*picture.width(),height); y-=height+5;
        }
        public void close() throws IOException { if (stream!=null) { stream.close(); stream=null; } }
    }

    private void spreadsheet(String title, List<Line> lines, Map<String,Optional<ExamImages.Picture>> pictures, OutputStream out) throws IOException {
        try (var book = new XSSFWorkbook()) {
            var sheet = book.createSheet("Câu hỏi");
            sheet.setColumnWidth(0,21*256); sheet.setColumnWidth(1,86*256);
            sheet.createFreezePane(0,1);
            sheet.getPrintSetup().setPaperSize(PrintSetup.A4_PAPERSIZE);
            sheet.setFitToPage(true); sheet.getPrintSetup().setFitWidth((short)1); sheet.getPrintSetup().setFitHeight((short)0);
            var style=book.createCellStyle();
            style.setWrapText(true); style.setVerticalAlignment(VerticalAlignment.TOP);
            var heading=book.createCellStyle(); heading.cloneStyleFrom(style);
            var bold=book.createFont(); bold.setBold(true); heading.setFont(bold);
            var all=new ArrayList<Line>(); all.add(new Line("Tài liệu",title,false)); all.addAll(lines);
            int index=0;
            for (var line : all) {
                String text=line.text();
                // Split long cells so that Excel's row height and text limits do not hide the remainder.
                int offset=0;
                do {
                    int end=Math.min(text.length(),offset+1200);
                    if (end<text.length() && Character.isLowSurrogate(text.charAt(end))) end--;
                    var row=sheet.createRow(index++);
                    var label=row.createCell(0); label.setCellValue(offset==0 ? line.label() : ""); label.setCellStyle(heading);
                    var cell=row.createCell(1); cell.setCellValue(text.substring(offset,end)); cell.setCellStyle(style);
                    offset=end;
                } while (offset<text.length());
                if (line.image() && pictures.get(text).isPresent()) {
                    var pic=pictures.get(text).get();
                    var row=sheet.createRow(index++);
                    float scale=Math.min(1,Math.min(480f/pic.width(),190f/pic.height()));
                    row.setHeightInPoints(pic.height()*scale*0.75f+4);
                    var anchor=book.getCreationHelper().createClientAnchor();
                    anchor.setCol1(1); anchor.setCol2(1); anchor.setRow1(row.getRowNum()); anchor.setRow2(row.getRowNum());
                    anchor.setDx2(org.apache.poi.util.Units.pixelToEMU(Math.max(1,Math.round(pic.width()*scale))));
                    anchor.setDy2(org.apache.poi.util.Units.pixelToEMU(Math.max(1,Math.round(pic.height()*scale))));
                    int id=book.addPicture(pic.bytes(),pic.png()? Workbook.PICTURE_TYPE_PNG : Workbook.PICTURE_TYPE_JPEG);
                    sheet.createDrawingPatriarch().createPicture(anchor,id);
                }
            }
            book.write(out);
        }
    }
}
