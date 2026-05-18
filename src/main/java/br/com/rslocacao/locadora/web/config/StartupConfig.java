package br.com.rslocacao.locadora.web.config;

import br.com.rslocacao.locadora.service.FotoStorageService;
import br.com.rslocacao.locadora.service.LocacaoService;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class StartupConfig {

  @Bean
  CommandLineRunner initDirs(FotoStorageService fotos, LocacaoService locacaoService) {
    return args -> {
      Files.createDirectories(Path.of("./data").toAbsolutePath().normalize());
      Files.createDirectories(fotos.getFotosDir());
      locacaoService.liberarContratosVencidos();
    };
  }
}

