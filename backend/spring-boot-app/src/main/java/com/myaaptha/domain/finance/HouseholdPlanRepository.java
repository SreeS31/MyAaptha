package com.myaaptha.domain.finance;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
public interface HouseholdPlanRepository extends JpaRepository<HouseholdPlanEntity,Long> {
 List<HouseholdPlanEntity> findByUserIdOrderByUpdatedAtDesc(Long userId);
 Optional<HouseholdPlanEntity> findByIdAndUserId(Long id,Long userId);
 Optional<HouseholdPlanEntity> findByUserIdAndClientRequestId(Long userId,java.util.UUID clientRequestId);
 @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
 @org.springframework.data.jpa.repository.Query("select p from HouseholdPlanEntity p where p.id=:id and p.userId=:user")
 Optional<HouseholdPlanEntity> lockOwned(@org.springframework.data.repository.query.Param("id") Long id,@org.springframework.data.repository.query.Param("user") Long user);
}
