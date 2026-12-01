package vn.hust.sqb.modules.user;

import java.sql.ResultSet;
import java.sql.SQLException;

public record PublicActor(long userId, String fullName, String avatarUrl, String frameUrl) {
    public static PublicActor fromRow(ResultSet row) throws SQLException {
        Long actor = row.getObject("actor_id", Long.class);
        return actor == null ? null : new PublicActor(actor, row.getString("full_name"),
                row.getString("avatar_url"), row.getString("frame_url"));
    }
}
