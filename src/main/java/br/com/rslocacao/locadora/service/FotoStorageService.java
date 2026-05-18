package br.com.rslocacao.locadora.service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

@Service
public class FotoStorageService {

  private final Path fotosDir;

  public FotoStorageService(@Value("${app.fotos.dir}") String fotosDir) {
    this.fotosDir = Path.of(fotosDir).toAbsolutePath().normalize();
  }

  public Path getFotosDir() {
    return fotosDir;
  }

  public String salvar(MultipartFile arquivo) throws IOException {
    if (arquivo == null || arquivo.isEmpty()) return null;

    Files.createDirectories(fotosDir);

    String original = StringUtils.cleanPath(arquivo.getOriginalFilename() == null ? "" : arquivo.getOriginalFilename());
    String ext = "";
    int idx = original.lastIndexOf('.');
    if (idx >= 0 && idx < original.length() - 1) ext = original.substring(idx).toLowerCase();

    String ts = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmssSSS"));
    String nome = "equip_" + ts + ext;

    Path destino = fotosDir.resolve(nome);
    try (InputStream in = arquivo.getInputStream()) {
      Files.copy(in, destino, StandardCopyOption.REPLACE_EXISTING);
    }

    return nome; // salvamos apenas o nome; o handler expõe via /fotos/{nome}
  }
}

