package com.myaaptha.domain.calendar;

import com.myaaptha.domain.ai.AiPreferenceService;
import com.myaaptha.domain.privacy.UserBlockRepository;
import java.security.Principal;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/ai/companion")
public class BirthdayPilot {
    private final CalendarController calendar;
    private final AiPreferenceService preferences;
    private final UserBlockRepository blocks;

    public BirthdayPilot(CalendarController calendar, AiPreferenceService preferences, UserBlockRepository blocks) {
        this.calendar = calendar;
        this.preferences = preferences;
        this.blocks = blocks;
    }

    public record Lookup(String zone, boolean consent) {}
    public record Birthday(String name, String date, String source) {}

    @PostMapping("/birthdays")
    public ResponseEntity<List<Birthday>> lookup(Principal principal, @RequestBody Lookup input) {
        return upcoming(principal, input, "BIRTHDAY");
    }

    @PostMapping("/anniversaries")
    public ResponseEntity<List<Birthday>> anniversaries(Principal principal, @RequestBody Lookup input) {
        return upcoming(principal, input, "ANNIVERSARY");
    }

    private ResponseEntity<List<Birthday>> upcoming(Principal principal, Lookup input, String kind) {
        long user = Long.parseLong(principal.getName());
        if (!input.consent()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var policy = preferences.get(user);
        if (!policy.aiEnabled() || !policy.allowSensitiveData() || !policy.allowPersonalization())
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (input.zone() == null || !ZoneId.getAvailableZoneIds().contains(input.zone()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var today = LocalDate.now(ZoneId.of(input.zone()));
        Set<Long> excluded = new HashSet<>();
        for (var block : blocks.findByBlockerUserIdOrBlockedUserId(user, user)) {
            excluded.add(Objects.equals(block.getBlockerUserId(), user)
                ? block.getBlockedUserId() : block.getBlockerUserId());
        }
        Set<String> excludedSources = new HashSet<>();
        for (long id : excluded) {
            for (String suffix : List.of("-birth","-death","-marriage"))
                excludedSources.add("u" + id + suffix);
        }
        var results = calendar.suggestions(principal, today, today.plusDays(6)).stream()
            .filter(s -> kind.equals(s.kind()) && !excluded.contains(s.personId())
                && !excludedSources.contains(s.key()))
            .map(s -> new Birthday(s.name(), s.date(), s.key().startsWith("event-") ? "Calendar" : "People calendar"))
            .toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(results);
    }
}
