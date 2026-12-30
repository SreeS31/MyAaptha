package com.myaaptha.domain.circle;

import com.myaaptha.domain.circle.model.CircleEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

@Repository
public interface CircleRepository extends JpaRepository<CircleEntity, Long> {
  @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from CircleEntity c where c.id=:id")
  java.util.Optional<CircleEntity> findForUpdate(@Param("id") Long id);

  @Query("select c.ownerUserId from CircleEntity c where c.id=:circle and :person member of c.memberUserIds")
  java.util.Optional<Long> invitationOwner(@Param("circle") Long circle, @Param("person") Long person);

  @org.springframework.data.jpa.repository.Modifying(flushAutomatically=true)
  @Query(value="update circle_members set added_by_user_id=:actor where circle_id=:circle and user_id=:person and added_by_user_id is null",nativeQuery=true)
  int recordInviter(@Param("circle") Long circle,@Param("person") Long person,@Param("actor") Long actor);

  List<CircleEntity> findByOwnerUserId(Long ownerUserId);

  @Query(value = "SELECT c.* FROM circles c WHERE c.owner_user_id = :userId UNION SELECT c.* FROM circles c JOIN circle_members cm ON cm.circle_id = c.id "
      + "WHERE cm.user_id = :userId", nativeQuery = true)
  List<CircleEntity> findVisibleToUser(@Param("userId") Long userId);
}
