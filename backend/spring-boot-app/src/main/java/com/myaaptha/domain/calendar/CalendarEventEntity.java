package com.myaaptha.domain.calendar;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name="calendar_events")
public class CalendarEventEntity {
 @Id String id;
 @Column(name="owner_user_id",nullable=false) Long ownerUserId;
 @Version long version;
 @Convert(converter=com.myaaptha.platform.security.EncryptedTextConverter.class)
 @Column(nullable=false,columnDefinition="TEXT") String payload;
 @Column(name="updated_at",nullable=false) Instant updatedAt;
}
