package com.myaaptha.domain.calendar;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
public interface CalendarEventRepository extends JpaRepository<CalendarEventEntity,String> {
 @Query(value="SELECT e.* FROM calendar_events e WHERE e.owner_user_id=:user OR EXISTS(SELECT 1 FROM calendar_invitations i WHERE i.event_id=e.id AND i.user_id=:user) ORDER BY e.updated_at DESC",nativeQuery=true)
 List<CalendarEventEntity> visible(@Param("user") long user);
 @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
 @Query("select e from CalendarEventEntity e where e.id=:id and e.ownerUserId=:user")
 Optional<CalendarEventEntity> lockOwned(@Param("id") String id,@Param("user") long user);
}
