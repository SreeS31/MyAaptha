package com.myaaptha.domain.calendar;

import com.myaaptha.domain.ai.AiPreferenceService;
import com.myaaptha.domain.privacy.*;
import java.security.Principal;
import java.time.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BirthdayPilotTest {
    final CalendarController calendar = mock(CalendarController.class);
    final AiPreferenceService prefs = mock(AiPreferenceService.class);
    final UserBlockRepository blocks = mock(UserBlockRepository.class);
    final BirthdayPilot pilot = new BirthdayPilot(calendar, prefs, blocks);
    final Principal member = () -> "42";
    final BirthdayPilot.Lookup request = new BirthdayPilot.Lookup("Asia/Kolkata",true);

    void policy(boolean enabled, boolean sensitive, boolean personal) {
        when(prefs.get(42L)).thenReturn(new AiPreferenceService.AiPreferenceDto(42L,enabled,sensitive,personal,90,null));
    }

    @Test void deniesBeforeCalendarAccess() {
        assertThrows(ResponseStatusException.class, () -> pilot.lookup(member,new BirthdayPilot.Lookup("UTC",false)));
        for (int i=0;i<3;i++) {
            policy(i!=0,i!=1,i!=2);
            assertThrows(ResponseStatusException.class, () -> pilot.lookup(member,request));
        }
        policy(true,true,true);
        assertThrows(ResponseStatusException.class, () -> pilot.lookup(member,new BirthdayPilot.Lookup("fake",true)));
        verifyNoInteractions(calendar,blocks);
    }

    @Test void scopesWeekAndDropsBlockedAndUnrelatedFields() {
        policy(true,true,true);
        var day = LocalDate.now(ZoneId.of(request.zone()));
        var a = new UserBlockEntity();
        a.setBlockerUserId(42L); a.setBlockedUserId(2L);
        var b = new UserBlockEntity();
        b.setBlockerUserId(3L); b.setBlockedUserId(42L);
        when(blocks.findByBlockerUserIdOrBlockedUserId(42L,42L)).thenReturn(List.of(a,b));
        when(calendar.suggestions(member,day,day.plusDays(6))).thenReturn(List.of(
            new CalendarController.Suggestion("u1","BIRTHDAY","Sam",day.toString(),1L,"private","private"),
            new CalendarController.Suggestion("u2","BIRTHDAY","Sam","",2L,"",""),
            new CalendarController.Suggestion("u3","BIRTHDAY","Sam","",3L,"",""),
            new CalendarController.Suggestion("u3-birth","BIRTHDAY","Custom","",null,"",""),
            new CalendarController.Suggestion("u3-marriage","ANNIVERSARY","Blocked","",null,"",""),
            new CalendarController.Suggestion("event-5","ANNIVERSARY","Blocked","",2L,"",""),
            new CalendarController.Suggestion("u1-death","REMEMBRANCE","Sam","",null,"",""),
            new CalendarController.Suggestion("event-4","ANNIVERSARY","Other",day.toString(),null,"private","private")));
        var response = pilot.lookup(member,request);
        assertEquals("no-store",response.getHeaders().getCacheControl());
        assertEquals(List.of(new BirthdayPilot.Birthday("Sam",day.toString(),"People calendar")),response.getBody());
        var anniversaries = pilot.anniversaries(member, request);
        assertEquals("no-store", anniversaries.getHeaders().getCacheControl());
        assertEquals(List.of(new BirthdayPilot.Birthday("Other",day.toString(),"Calendar")),anniversaries.getBody());
        policy(true,true,false);
        assertThrows(ResponseStatusException.class, () -> pilot.anniversaries(member,request));
        assertThrows(ResponseStatusException.class, () -> pilot.lookup(member,request));
        verify(calendar,times(2)).suggestions(member,day,day.plusDays(6));
    }
}
