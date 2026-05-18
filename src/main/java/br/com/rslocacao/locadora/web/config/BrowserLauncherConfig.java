package br.com.rslocacao.locadora.web.config;

import java.awt.Desktop;
import java.net.URI;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
public class BrowserLauncherConfig {

  @Value("${server.port:8080}")
  private int port;

  @Value("${app.auto-open-browser:true}")
  private boolean autoOpen;

  @EventListener(ApplicationReadyEvent.class)
  public void onReady() {
    if (!autoOpen) return;
    if (!Desktop.isDesktopSupported()) return;
    try {
      Desktop.getDesktop().browse(URI.create("http://localhost:" + port + "/"));
    } catch (Exception ignored) {
    }
  }
}

