package com.myaaptha.domain.profile;
import com.fasterxml.jackson.databind.*;
import java.io.IOException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.bind.annotation.*;
@RestController public class ProfileFormOptions {
 private final JsonNode options;
 public ProfileFormOptions(ObjectMapper mapper)throws IOException{try(var input=new ClassPathResource("form-options.json").getInputStream()){options=mapper.readTree(input);}}
 @GetMapping("/api/profile/form-options") public JsonNode get(){return options.deepCopy();}
}
