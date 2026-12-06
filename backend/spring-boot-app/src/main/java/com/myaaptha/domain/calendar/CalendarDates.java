package com.myaaptha.domain.calendar;
import java.time.*;
import java.util.*;
public final class CalendarDates {
 private CalendarDates(){}
 public static List<LocalDate> occurrences(LocalDate original,boolean yearly,LocalDate from,LocalDate to){
  if(to.isBefore(from)||java.time.temporal.ChronoUnit.DAYS.between(from,to)>370)throw new IllegalArgumentException("Choose a date range of at most 370 days");
  if(!yearly)return original.isBefore(from)||original.isAfter(to)?List.of():List.of(original);
  List<LocalDate> result=new ArrayList<>();
  for(int year=Math.max(original.getYear(),from.getYear());year<=to.getYear();year++){
   // February 29 is observed on February 28 in non-leap years; the source stays unchanged.
   var date=original.withYear(year);if(!date.isBefore(from)&&!date.isAfter(to))result.add(date);
  }
  return result;
 }
 public static String greeting(String kind,String name){return switch(kind){
  case "BIRTHDAY"->"Happy birthday, "+name+"! Wishing you good health, happiness and a wonderful year ahead.";
  case "ANNIVERSARY"->"Happy anniversary, "+name+"! Wishing you many more happy years together.";
  case "REMEMBRANCE"->"Remembering "+name+" today with love and gratitude. Thinking of everyone whose lives they touched.";
  default->"Thinking of you, "+name+", on this special day. Warm wishes!";
 };}
 public static String foldCalendar(String value){
  StringBuilder out=new StringBuilder();for(String line:value.split("\r\n")){int bytes=0;for(int offset=0;offset<line.length();){int code=line.codePointAt(offset);String part=new String(Character.toChars(code));int size=part.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;if(bytes+size>75){out.append("\r\n ");bytes=1;}out.append(part);bytes+=size;offset+=Character.charCount(code);}out.append("\r\n");}return out.toString();
 }
}
