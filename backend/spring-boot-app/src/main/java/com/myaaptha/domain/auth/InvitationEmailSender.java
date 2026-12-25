package com.myaaptha.domain.auth;

import com.myaaptha.domain.notification.WebhookNotificationProvider;
import com.myaaptha.domain.notification.model.NotificationDeliveryEntity;
import com.myaaptha.domain.notification.model.NotificationEntity;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Component;

/** Transactional verification messages, separate from stored social notifications. */
@Component
public class InvitationEmailSender {
  private final WebhookNotificationProvider webhook;
  private final JavaMailSenderImpl smtp=new JavaMailSenderImpl();
  private final String from;
  private final boolean smtpConfigured;
  public InvitationEmailSender(WebhookNotificationProvider webhook,
      @Value("${MYAAPTHA_EMAIL_HOST:}") String host,
      @Value("${MYAAPTHA_EMAIL_PORT:587}") int port,
      @Value("${MYAAPTHA_EMAIL_USERNAME:}") String username,
      @Value("${MYAAPTHA_EMAIL_PASSWORD:}") String password,
      @Value("${MYAAPTHA_EMAIL_FROM:}") String from) {
    this.webhook=webhook; this.from=from.trim();
    smtpConfigured=!host.isBlank()&&!username.isBlank()&&!password.isBlank()
        &&this.from.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")&&(port==587||port==465);
    smtp.setHost(host.trim()); smtp.setPort(port); smtp.setUsername(username); smtp.setPassword(password);
    var properties=smtp.getJavaMailProperties();
    properties.setProperty("mail.smtp.auth","true");
    properties.setProperty("mail.smtp.ssl.checkserveridentity","true");
    properties.setProperty("mail.smtp.ssl.enable",Boolean.toString(port==465));
    properties.setProperty("mail.smtp.starttls.enable",Boolean.toString(port==587));
    properties.setProperty("mail.smtp.starttls.required",Boolean.toString(port==587));
    properties.setProperty("mail.smtp.connectiontimeout","5000");
    properties.setProperty("mail.smtp.timeout","10000");
    properties.setProperty("mail.smtp.writetimeout","10000");
  }
  public boolean configured() { return smtpConfigured || webhook.configured()&&"EMAIL".equals(webhook.channel()); }
  public void send(String destination,String code,String id) {
    deliver(destination,code,id,"activate your invitation");
  }
  public void sendAccess(String destination,String code,String id,String purpose) {
    String action=switch(purpose){case "REGISTER"->"create your account";case "LOGIN"->"sign in";case "RECOVER"->"reset your password";case "VERIFY"->"verify your contact address";default->throw new IllegalArgumentException("Unsupported email purpose");};
    deliver(destination,code,id,action);
  }
  public void sendTreeInvitation(String destination,String title,String body,String id) {
    sendMessage(destination,title,body,"tree-invitation-"+id);
  }
  private void deliver(String destination,String code,String id,String action) {
    String title="Your MyAaptha verification code";
    String body="Your code is "+code+". It expires in 10 minutes. Use it only on MyAaptha to "+action+". Never share it. If you did not request this, ignore this email.";
    sendMessage(destination,title,body,"email-invitation-"+id);
  }
  private void sendMessage(String destination,String title,String body,String deliveryKey) {
    if(smtpConfigured) {
      var message=new SimpleMailMessage(); message.setFrom(from); message.setTo(destination);
      message.setSubject(title); message.setText(body); smtp.send(message);
    } else {
      var notification=new NotificationEntity(); notification.setTitle(title); notification.setBody(body);
      var delivery=new NotificationDeliveryEntity(); delivery.setChannel("EMAIL"); delivery.setDestination(destination);
      webhook.send(notification,delivery,deliveryKey);
    }
  }
}
