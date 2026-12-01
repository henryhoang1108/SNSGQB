package vn.hust.sqb.modules.user;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import vn.hust.sqb.common.config.SecurityConfig;
import vn.hust.sqb.common.security.JwtService;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(ProfileController.class)
@Import({SecurityConfig.class, JwtService.class, ProfileService.class})
class ProfileApiTests {
    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;
    @MockBean UserRepository users;
    private User owner;
    private String bearer;

    private User user(long id) {
        User user = new User();
        user.setId(id);
        user.setVerified(true);
        user.setRole(Role.STUDENT);
        user.setEmail("student" + id + "@example.org");
        user.setGender(Gender.PREFER_NOT_TO_SAY);
        user.setDateOfBirth(LocalDate.of(2004, 2, 29));
        user.setHiddenChatPinConfigured(true);
        return user;
    }

    @BeforeEach
    void prepare() {
        owner = user(7);
        bearer = "Bearer " + jwt.generate(owner.getEmail(), 7L, "STUDENT");
        when(users.findById(7L)).thenReturn(Optional.of(owner));
        when(users.findLockedById(7L)).thenReturn(Optional.of(owner));
        when(users.profileStats(7, 7)).thenReturn(mock(UserRepository.ProfileStats.class));
    }

    @Test
    void ownProfileRequiresAuthenticationAndIncludesPrivateFields() throws Exception {
        mvc.perform(get("/users/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/users/me").header("Authorization", bearer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.email").value(owner.getEmail()))
                .andExpect(jsonPath("$.data.gender").value("PREFER_NOT_TO_SAY"))
                .andExpect(jsonPath("$.data.date_of_birth").value("2004-02-29"))
                .andExpect(jsonPath("$.data.hidden_chat_pin_configured").value(true))
                .andExpect(jsonPath("$.data.password_hash").doesNotExist());
    }

    @Test
    void publicViewRedactsPrivateFieldsAndReturnsDirectionalRelationships() throws Exception {
        User target = user(8);
        when(users.findById(8L)).thenReturn(Optional.of(target));
        var stats = mock(UserRepository.ProfileStats.class);
        when(users.profileStats(7, 8)).thenReturn(stats);
        when(stats.getFriendStatus()).thenReturn("PENDING");
        when(stats.getTargetFollowsViewer()).thenReturn(true);
        when(stats.getFollowersCount()).thenReturn(3);
        mvc.perform(get("/users/8").header("Authorization", bearer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.user_id").value(8))
                .andExpect(jsonPath("$.data.email").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.data.date_of_birth").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.data.gender").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.data.hidden_chat_pin_configured").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.data.followers_count").value(3))
                .andExpect(jsonPath("$.data.relationships.is_friend").value(false))
                .andExpect(jsonPath("$.data.relationships.is_followed").value(false))
                .andExpect(jsonPath("$.data.relationships.is_following").value(true))
                .andExpect(jsonPath("$.data.relationships.friend_request_status").value("PENDING"));
        target.setGender(Gender.OTHER);
        mvc.perform(get("/users/8").header("Authorization", bearer))
                .andExpect(jsonPath("$.data.gender").value("OTHER"));
        when(stats.getBlocked()).thenReturn(true);
        mvc.perform(get("/users/8").header("Authorization", bearer)).andExpect(status().isForbidden());
    }

    @Test
    void partialEditPreservesOmittedFieldsAndCannotEditAnotherAccount() throws Exception {
        mvc.perform(put("/users/me").header("Authorization", bearer).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"user_id":8,"role":"ADMIN","bio":"new bio","timezone":"Asia/Ho_Chi_Minh","gender":"OTHER"}
                        """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.user_id").value(7))
                .andExpect(jsonPath("$.data.role").value("STUDENT"))
                .andExpect(jsonPath("$.data.date_of_birth").value("2004-02-29"))
                .andExpect(jsonPath("$.data.gender").value("OTHER"))
                .andExpect(jsonPath("$.data.timezone").value("Asia/Ho_Chi_Minh"));
        assertEquals("new bio", owner.getBio());
        verify(users, never()).findLockedById(8L);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"timezone\":\"Invalid/Zone\",\"bio\":\"invalid edit\"}", "{\"gender\":\"INVALID\"}",
            "{\"date_of_birth\":\"2025-02-29\"}", "{\"avatar_url\":\"not a URL\"}"})
    void invalidEditReturnsBadRequest(String body) throws Exception {
        mvc.perform(put("/users/me").header("Authorization", bearer)
                .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").isString());
        assertNull(owner.getBio());
    }

    @Test
    void missingAndInactiveProfilesAreUnavailable() throws Exception {
        mvc.perform(get("/users/42").header("Authorization", bearer)).andExpect(status().isNotFound());
        User target = user(8);
        target.setActive(false);
        when(users.findById(8L)).thenReturn(Optional.of(target));
        mvc.perform(get("/users/8").header("Authorization", bearer)).andExpect(status().isForbidden());
        owner.setActive(false);
        mvc.perform(get("/users/me").header("Authorization", bearer)).andExpect(status().isForbidden());
        mvc.perform(get("/users/42").header("Authorization", bearer)).andExpect(status().isForbidden());
    }

    @Test
    void anExistingScheduleCanBeReadAndCancelledIdempotently() throws Exception {
        Instant deadline = Instant.now().plus(1, ChronoUnit.DAYS);
        owner.setDeletionScheduledFor(deadline);
        mvc.perform(get("/users/me/deletion").header("Authorization", bearer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.scheduled_for").value(deadline.toString()))
                .andExpect(jsonPath("$.data.can_cancel").value(true));
        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(delete("/users/me/deletion").header("Authorization", bearer)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.can_cancel").value(false));
            assertNull(owner.getDeletionScheduledFor());
        }
        mvc.perform(delete("/users/me").header("Authorization", bearer)).andExpect(status().isMethodNotAllowed());
    }

    @Test
    void expiredScheduleIsPreserved() throws Exception {
        Instant deadline = Instant.now().minusSeconds(1);
        owner.setDeletionScheduledFor(deadline);
        mvc.perform(get("/users/me/deletion").header("Authorization", bearer))
                .andExpect(jsonPath("$.data.can_cancel").value(false));
        mvc.perform(delete("/users/me/deletion").header("Authorization", bearer)).andExpect(status().isConflict());
        assertEquals(deadline, owner.getDeletionScheduledFor());
    }
}
