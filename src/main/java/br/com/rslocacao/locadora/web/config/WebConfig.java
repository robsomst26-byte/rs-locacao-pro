package br.com.rslocacao.locadora.web.config;

import br.com.rslocacao.locadora.service.FotoStorageService;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

  private final FotoStorageService fotos;

  public WebConfig(FotoStorageService fotos) {
    this.fotos = fotos;
  }

  @Override
  public void addResourceHandlers(ResourceHandlerRegistry registry) {
    String base = fotos.getFotosDir().toUri().toString();
    registry.addResourceHandler("/fotos/**")
        .addResourceLocations(base);
  }
}

