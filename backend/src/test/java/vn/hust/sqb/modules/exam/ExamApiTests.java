package vn.hust.sqb.modules.exam;

import java.awt.image.BufferedImage;
import java.io.*;
import java.net.*;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import javax.imageio.ImageIO;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.hust.sqb.common.security.JwtService;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:exams;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE",
        "spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=none",
        "spring.sql.init.schema-locations=classpath:pre-notifications-h2.sql,classpath:db/migration/V3__notifications_and_activity_feed.sql,classpath:pre-submission-questions-h2.sql,classpath:db/migration/V4__subject_topics.sql,classpath:db/migration/V5__course_classes.sql,classpath:db/migration/V6__submission_sessions.sql,classpath:db/migration/V7__question_review.sql,classpath:db/migration/V8__question_interactions.sql,classpath:db/migration/V9__exams.sql"
})
@AutoConfigureMockMvc
class ExamApiTests {
    private static final String EXAMS="/lecturer/exams", MINE=EXAMS+"/my-exams", EXPORT="/lecturer/questions/export";
    private static final String BANK=EXAMS+"/question-bank/10/summary";
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired JwtService jwt;
    private static HttpServer storage;
    private static String base;
    private static final Map<String,byte[]> objects=new ConcurrentHashMap<>();

    @DynamicPropertySource
    static void config(DynamicPropertyRegistry properties) throws IOException {
        storage=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        storage.createContext("/", request -> {
            try (request) {
                String path=request.getRequestURI().getPath();
                if (request.getRequestMethod().equals("PUT")) {
                    objects.put(path,request.getRequestBody().readAllBytes());
                    request.getResponseHeaders().add("ETag","\"0123456789abcdef0123456789abcdef\"");
                    request.sendResponseHeaders(200,-1);
                } else if (objects.containsKey(path)) {
                    byte[] bytes=objects.get(path);
                    request.sendResponseHeaders(200,bytes.length);
                    request.getResponseBody().write(bytes);
                } else request.sendResponseHeaders(404,-1);
            }
        });
        storage.start();
        base="http://127.0.0.1:"+storage.getAddress().getPort();
        properties.add("app.r2.endpoint",()->base);
        properties.add("app.r2.public-base-url",()->base+"/media");
        properties.add("app.r2.access-key",()->"test-access");
        properties.add("app.r2.secret-key",()->"test-secret");
    }
    @AfterAll static void stop() { if(storage!=null) storage.stop(0); }

    @BeforeEach void seed() throws Exception {
        for (String table : List.of("exams","questions","submission_sessions","course_classes","active_semester","semesters",
                "subject_lecturers","subject_topics","subjects","users")) db.update("DELETE FROM "+table);
        objects.clear();
        var png=new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(8,4,BufferedImage.TYPE_INT_RGB),"png",png);
        objects.put("/media/image.png",png.toByteArray());
        db.update("INSERT INTO users(id,role,email) VALUES(1,'LECTURER','a@s'),(2,'STUDENT','b@s'),(3,'LECTURER','c@s'),(4,'ADMIN','d@s'),(5,'LECTURER','e@s')");
        db.update("INSERT INTO subjects(id,code,name) VALUES(10,'OS','Hệ điều hành'),(11,'DB','Dữ liệu'),(12,'N','Trống')");
        db.update("INSERT INTO semesters(id,name) VALUES(20,'20261'),(21,'20252')");
        db.update("INSERT INTO active_semester(semester_id) VALUES(20)");
        db.update("INSERT INTO course_classes(id,class_code,subject_id,semester_id,lecturer_id) VALUES(30,'OS-A',10,20,1),(31,'OS-B',10,20,3),(32,'OLD',10,21,5),(33,'DB-A',11,20,1),(34,'OS-C',10,20,1)");
        db.update("INSERT INTO subject_topics(id,subject_id,name,name_key,active) VALUES(100,10,'CPU','cpu',true),(101,10,'Disk','disk',true),(102,10,'Old','old',false),(103,10,'Empty','empty',true),(200,11,'SQL','sql',true)");
        db.update("INSERT INTO submission_sessions(id,session_code,author_id,course_class_id,title,status) VALUES(1,'A',2,30,'A','RESOLVED'),(2,'B',2,30,'B','REVIEWING'),(3,'C',2,32,'C','RESOLVED'),(4,'D',2,33,'D','RESOLVED')");
        question(51,1,100,"EASY","APPROVED"); question(52,1,101,"EASY","APPROVED");
        question(53,1,100,"MEDIUM","APPROVED"); question(54,1,null,"HARD","APPROVED");
        question(55,1,null,"UNCLASSIFIED","APPROVED"); question(56,3,102,"HARD","APPROVED");
        question(57,1,null,"EASY","REJECTED"); question(58,2,null,"EASY","APPROVED");
        question(59,null,null,"EASY","APPROVED"); question(60,4,200,"EASY","APPROVED");
        db.update("UPDATE questions SET image_urls=? FORMAT JSON WHERE id=52",json.writeValueAsString(List.of(base+"/media/image.png")));
    }
    private void question(int id,Integer session,Integer topic,String level,String status) {
        db.update("""
                INSERT INTO questions(id,session_id,subject_id,topic_id,content,options,correct_answer,explanation,difficulty,status)
                VALUES(?,?,?,?,?,? FORMAT JSON,'A,C',?,?,?)
                """,id,session,id==60?11:10,topic,"Câu nguồn "+id,
                "[{\"key\":\"A\",\"text\":\"Đúng\"},{\"key\":\"B\",\"text\":\"Sai\"},{\"key\":\"C\",\"text\":\"Cũng đúng\"}]",
                "Lời giải riêng "+id,level,status);
    }
    private ResultActions call(int viewer,MockHttpServletRequestBuilder request) throws Exception {
        String role=viewer==2?"STUDENT":viewer==4?"ADMIN":"LECTURER";
        return mvc.perform(request.header("Authorization","Bearer "+jwt.generate("user"+viewer,(long)viewer,role)));
    }
    private JsonNode ok(int viewer,MockHttpServletRequestBuilder request) throws Exception {
        var response=call(viewer,request).andExpect(status().isOk()).andExpect(jsonPath("$.code").value("1000")).andReturn();
        return json.readTree(response.getResponse().getContentAsByteArray()).required("data");
    }
    private MockHttpServletRequestBuilder generate(Map<String,?> overrides) throws Exception {
        var request=new HashMap<String,Object>(Map.of("subject_id",10,"class_ids",List.of(30)));
        request.putAll(overrides);
        return post(EXAMS+"/generate").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(request));
    }
    private byte[] download(JsonNode metadata,int count) throws Exception {
        var uri=URI.create(metadata.required("download_url").asText());
        assertTrue(uri.getPath().startsWith("/sqb-exports/exports/"));
        assertTrue(uri.getQuery().contains("X-Amz-Signature="));
        assertTrue(uri.getQuery().contains("X-Amz-Expires=900"));
        assertTrue(OffsetDateTime.parse(metadata.required("expires_at").asText()).isAfter(OffsetDateTime.now()));
        assertEquals(count,metadata.required("questions_count").intValue());
        try(var stream=uri.toURL().openStream()) {
            byte[] bytes=stream.readAllBytes();
            assertEquals(bytes.length/(1024d*1024),metadata.required("file_size_mb").doubleValue(),1e-12);
            return bytes;
        }
    }
    @Test void stockAndSimultaneousQuotasUseOnlyApprovedFinalizedQuestionsAndFreezeTheExam() throws Exception {
        var stock=ok(1,get(BANK));
        assertEquals(6,stock.required("total_questions").intValue());
        assertEquals(2,stock.at("/statistic/hard_count").intValue());
        assertEquals(4,stock.required("topics").size());
        assertEquals(2,stock.at("/topics/0/total_questions").intValue());
        assertEquals(0,stock.at("/topics/2/total_questions").intValue());
        assertTrue(stock.at("/topics/3/topic_id").isNull());
        var created=ok(1,generate(Map.of("question_count",2,"class_ids",List.of(30,34,30),"title","Bài kiểm tra",
                "difficulty_distribution",Map.of("easy",0.5,"medium",0.5),"topic_weights",Map.of("100",0.5,"101",0.5),
                "shuffle_options",true,"include_answer_key",true)));
        long id=created.required("exam_id").longValue();
        assertEquals(2,db.queryForObject("SELECT COUNT(*) FROM exam_course_classes WHERE exam_id=?",Integer.class,id));
        var ids=new HashSet<Integer>();
        for (var q : created.required("questions")) {
            ids.add(q.get("question_id").asInt());
            for (var o : q.required("options")) assertEquals(!o.get("text").asText().equals("Sai"),o.required("is_correct").booleanValue());
        }
        assertEquals(Set.of(52,53),ids);
        assertEquals(1,created.at("/difficulty_matrix/actual/medium_count").intValue());
        assertEquals(0.5,created.at("/difficulty_matrix/requested/easy").doubleValue());
        assertFalse(created.at("/difficulty_matrix/requested").has("hard"));
        for (var row : created.at("/topic_matrix/rows")) {
            assertEquals(1,row.required("requested_count").intValue());
            assertEquals(1,row.required("actual_count").intValue());
        }
        db.update("UPDATE questions SET content='Changed' WHERE id=52");
        db.update("UPDATE subject_topics SET name='Renamed',name_key='renamed',active=false WHERE id=100");
        assertEquals(created,ok(1,get(EXAMS+"/"+id)));
        assertEquals(created,ok(4,get(EXAMS+"/"+id)));
    }
    @Test void roundedQuotasKeepTheExamSizeAndUntypedDrawsUseAvailableStock() throws Exception {
        var exam = ok(1,generate(Map.of("question_count",3,
                "difficulty_distribution",Map.of("easy",0.5,"medium",0.2,"hard",0.3),
                "topic_weights",Map.of("100",0.34,"101",0.33,"untagged",0.33))));
        assertEquals(3,exam.required("question_count").intValue());
        for (String level : List.of("easy","medium","hard")) {
            assertEquals(1,exam.at("/statistic/"+level+"_count").intValue());
        }
        for (var row : exam.at("/topic_matrix/rows")) {
            assertEquals(1,row.required("requested_count").intValue());
            assertEquals(1,row.required("actual_count").intValue());
        }
        for (int i=70; i<76; i++) question(i,1,null,"EASY","APPROVED");
        var automatic = ok(1,generate(Map.of("title","  ")));
        assertEquals("Đề thi Hệ điều hành",automatic.required("title").textValue());
        assertEquals(10,automatic.required("questions").size());
        var ids = new HashSet<Long>();
        automatic.get("questions").forEach(q -> assertTrue(ids.add(q.required("question_id").longValue())));
    }
    @Test void invalidOrUnattainableMatricesAreAtomicAndAccessIsScoped() throws Exception {
        for (var invalid : List.<Map<String,?>>of(Map.of("question_count",7),Map.of("question_count",1.5),Map.of("class_ids",List.of()),
                Map.of("class_ids",List.of(32)),Map.of("class_ids",List.of(33)),Map.of("topic_weights",Map.of("102",1)),
                Map.of("topic_weights",Map.of("200",1)),Map.of("topic_weights",Map.of("100",-0.2,"101",1.2)),Map.of("topic_weights",Map.of()),
                Map.of("difficulty_distribution",Map.of("easy",0.4)),Map.of("question_count",2,"topic_weights",Map.of("untagged",1),"difficulty_distribution",Map.of("easy",1)))) {
            call(1,generate(invalid)).andExpect(status().isBadRequest());
        }
        call(1,generate(Map.of("class_ids",List.of(30,31)))).andExpect(status().isForbidden());
        assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM exams",Integer.class));
        mvc.perform(get(BANK)).andExpect(status().isUnauthorized());
        for (var request : List.of(get(BANK),generate(Map.of()),get(MINE),get(EXAMS+"/1"),get(EXAMS+"/1/export"),get(EXPORT).param("subject_id","10")))
            call(2,request).andExpect(status().isForbidden());
        call(5,get(BANK)).andExpect(status().isForbidden());
        db.update("INSERT INTO subject_lecturers(subject_id,lecturer_id) VALUES(10,5)");
        ok(5,get(BANK));
        call(5,get(EXPORT).param("subject_id","10")).andExpect(status().isForbidden());
        call(4,get(EXPORT).param("subject_id","12")).andExpect(status().isBadRequest());
        var exam=ok(1,generate(Map.of()));
        assertEquals(6,exam.required("question_count").intValue());
        assertFalse(exam.at("/questions/0/options/0").has("is_correct"));
        String path=EXAMS+"/"+exam.get("exam_id").asText();
        call(3,get(path)).andExpect(status().isForbidden());
        call(3,get(path+"/export")).andExpect(status().isForbidden());
        call(4,get(EXAMS+"/999999")).andExpect(status().isBadRequest());
        call(1,get(path+"/export").param("format","docx")).andExpect(status().isBadRequest());
    }
    @Test void ownListUsesSubjectAndBidirectionalCursors() throws Exception {
        var a=ok(1,generate(Map.of()));
        ok(1,generate(Map.of("subject_id",11,"class_ids",List.of(33))));
        ok(3,generate(Map.of("class_ids",List.of(31))));
        var b=ok(1,generate(Map.of()));
        var c=ok(1,generate(Map.of()));
        var first=ok(1,get(MINE).param("subject_id","10").param("limit","1"));
        assertEquals(c.get("exam_id"),first.at("/items/0/exam_id"));
        var second=ok(1,get(MINE).param("subject_id","10").param("limit","1").param("after",first.at("/pagination/after").asText()));
        assertEquals(b.get("exam_id"),second.at("/items/0/exam_id"));
        var last=ok(1,get(MINE).param("subject_id","10").param("limit","1").param("after",second.at("/pagination/after").asText()));
        assertEquals(a.get("exam_id"),last.at("/items/0/exam_id"));
        assertEquals(second,ok(1,get(MINE).param("subject_id","10").param("limit","1").param("before",last.at("/pagination/before").asText())));
        assertTrue(ok(4,get(MINE)).required("items").isEmpty());
        call(1,get(MINE).param("limit","21")).andExpect(status().isBadRequest());
        call(1,get(MINE).param("before","1").param("after","2")).andExpect(status().isBadRequest());
    }
    @Test void realPdfAndExcelRespectSeparateAnswerFlagsAndExportScopes() throws Exception {
        var exam=ok(1,generate(Map.of("title","Đề tiếng Việt","question_count",1,"topic_weights",Map.of("101",1),"shuffle_options",true)));
        String path=EXAMS+"/"+exam.get("exam_id").asText()+"/export";
        try (var pdf=Loader.loadPDF(download(ok(1,get(path)),1))) {
            String text=new PDFTextStripper().getText(pdf);
            assertTrue(text.contains("Đề tiếng Việt")); assertTrue(text.contains("Câu nguồn 52"));
            assertFalse(text.contains("Đáp án")); assertFalse(text.contains("Lời giải riêng"));
            assertTrue(pdf.getPage(0).getResources().getXObjectNames().iterator().hasNext());
        }
        try (var pdf=Loader.loadPDF(download(ok(4,get(path).param("include_answer_key","true")),1))) {
            assertTrue(new PDFTextStripper().getText(pdf).contains("Đáp án"));
        }
        db.update("UPDATE questions SET options='null' FORMAT JSON,image_urls='null' FORMAT JSON,correct_answer='D' WHERE id=59");
        try (var book=new XSSFWorkbook(new ByteArrayInputStream(download(ok(4,get(EXPORT).param("subject_id","10").param("format","excel")),9)))) {
            var values=new ArrayList<String>();
            book.getSheetAt(0).forEach(row -> row.forEach(cell -> values.add(cell.getStringCellValue())));
            assertTrue(values.containsAll(List.of("Đáp án","Lời giải riêng 59","Câu nguồn 57","Câu nguồn 58","Câu nguồn 56","A, C","D")));
            assertFalse(values.contains("Câu nguồn 60")); assertEquals(1,book.getAllPictures().size());
        }
        try (var book=new XSSFWorkbook(new ByteArrayInputStream(download(ok(1,get(EXPORT).param("subject_id","10").param("format","xlsx").param("include_answer","false")),9)))) {
            book.getSheetAt(0).forEach(row -> row.forEach(cell -> {
                assertNotEquals("Đáp án",cell.getStringCellValue()); assertNotEquals("D",cell.getStringCellValue());
                assertFalse(cell.getStringCellValue().contains("Lời giải riêng"));
            }));
        }
    }
}
