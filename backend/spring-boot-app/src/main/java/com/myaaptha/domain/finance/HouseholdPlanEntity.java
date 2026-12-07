package com.myaaptha.domain.finance;

import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name="household_financial_plans")
public class HouseholdPlanEntity {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) Long id;
 @Column(name="user_id",nullable=false) Long userId;
 @Version @Column(nullable=false) long version;
 @Column(name="client_request_id") java.util.UUID clientRequestId;
 @Convert(converter=com.myaaptha.platform.security.EncryptedTextConverter.class)
 @Column(nullable=false,columnDefinition="TEXT") String payload;
 @Column(name="updated_at",nullable=false) Instant updatedAt;
}
