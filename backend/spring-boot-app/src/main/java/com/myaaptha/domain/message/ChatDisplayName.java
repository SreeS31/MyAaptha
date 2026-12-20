package com.myaaptha.domain.message;

import com.myaaptha.domain.user.model.UserEntity;
import java.util.Objects;

/** Never fall back to a login identifier in a new conversation. */
final class ChatDisplayName {
  private ChatDisplayName(){}
  static String of(UserEntity user){
    String name=(Objects.toString(user.getFirstName(),"")+" "+Objects.toString(user.getSurname(),"")).strip();
    return name.isEmpty()||name.contains("@")||name.replaceAll("[^0-9]","").length()>=7
        ?"MyAaptha member":name;
  }
}
