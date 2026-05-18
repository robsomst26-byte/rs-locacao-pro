package br.com.rslocacao.locadora;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.channels.OverlappingFileLockException;
import java.awt.Desktop;
import java.nio.file.StandardOpenOption;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class LocadoraApplication {
  public static void main(String[] args) {
    var appHome = resolveAppHome();
    configurePaths(appHome);
    ensureWorkDirs(appHome);

    // Se já houver algo escutando a porta (instância antiga / outro processo),
    // abre o navegador e sai, evitando popup "Failed to launch JVM".
    var port = resolvePort();
    if (isPortOpen("127.0.0.1", port, 250)) {
      openBrowserSilently(port);
      return;
    }

    // Evita erro para cliente leigo: se já existir uma instância rodando, apenas abre o navegador e sai.
    if (isAlreadyRunning(appHome)) {
      openBrowserSilently(port);
      return;
    }

    SpringApplication.run(LocadoraApplication.class, args);
  }

  private static boolean isPortOpen(String host, int port, int timeoutMs) {
    try (Socket socket = new Socket()) {
      socket.connect(new InetSocketAddress(host, port), timeoutMs);
      return true;
    } catch (Exception ignored) {
      return false;
    }
  }

  private static boolean isAlreadyRunning(Path appHome) {
    try {
      Files.createDirectories(appHome);
      var lockFile = appHome.resolve(".rslocacao.lock");
      var channel = FileChannel.open(lockFile, StandardOpenOption.CREATE, StandardOpenOption.WRITE);
      FileLock lock;
      try {
        lock = channel.tryLock();
      } catch (OverlappingFileLockException e) {
        lock = null;
      }
      if (lock == null) {
        channel.close();
        return true;
      }

      final var lockFinal = lock;
      final var channelFinal = channel;

      // Mantém lock vivo até o processo terminar.
      Runtime.getRuntime().addShutdownHook(new Thread(() -> {
        try { lockFinal.release(); } catch (Exception ignored) {}
        try { channelFinal.close(); } catch (Exception ignored) {}
      }));
      return false;
    } catch (Exception e) {
      // Se não conseguir garantir lock, preferir iniciar normalmente.
      return false;
    }
  }

  private static int resolvePort() {
    try {
      var p = System.getProperty("server.port");
      if (p != null && !p.isBlank()) return Integer.parseInt(p.trim());
    } catch (Exception ignored) {}
    return 8081;
  }

  private static void openBrowserSilently(int port) {
    if (!Desktop.isDesktopSupported()) return;
    try {
      Desktop.getDesktop().browse(URI.create("http://localhost:" + port + "/"));
    } catch (Exception ignored) {
    }
  }

  /**
   * Resolve a pasta base do aplicativo.
   *
   * - Em produção (rodando pelo .exe / jar), usa a pasta onde o app está instalado (ex: C:\RSLocacao).
   * - Em dev (mvn spring-boot:run / target/classes), usa o diretório atual.
   */
  private static Path resolveAppHome() {
    try {
      // Launch4j fornece EXEDIR (pasta onde está o .exe). Se existir, é a melhor fonte.
      var exeDirEnv = System.getenv("EXEDIR");
      if (exeDirEnv != null && !exeDirEnv.isBlank()) {
        var exeDir = Path.of(exeDirEnv).toAbsolutePath().normalize();
        if (Files.isDirectory(exeDir)) return exeDir;
      }

      var codeSource = LocadoraApplication.class.getProtectionDomain().getCodeSource();
      if (codeSource == null || codeSource.getLocation() == null) {
        return Paths.get("").toAbsolutePath().normalize();
      }

      var location = Path.of(codeSource.getLocation().toURI()).toAbsolutePath().normalize();
      // Dev: geralmente é um diretório (target/classes)
      if (Files.isDirectory(location)) {
        return Paths.get("").toAbsolutePath().normalize();
      }

      // Produção: jar em arquivo
      var jarDir = location.getParent(); // ...\app
      if (jarDir != null && "app".equalsIgnoreCase(jarDir.getFileName().toString())) {
        var parent = jarDir.getParent(); // ...\ (ex: C:\RSLocacao)
        if (parent != null) return parent;
      }
      return jarDir != null ? jarDir : Paths.get("").toAbsolutePath().normalize();
    } catch (Exception e) {
      return Paths.get("").toAbsolutePath().normalize();
    }
  }

  private static void configurePaths(Path appHome) {
    var dataDir = appHome.resolve("data").toAbsolutePath().normalize();
    var fotosDir = appHome.resolve("fotos_equipamentos").toAbsolutePath().normalize();

    // Força o SQLite e o diretório de fotos a apontarem sempre para a instalação do app.
    System.setProperty("spring.datasource.url", "jdbc:sqlite:" + dataDir.resolve("locadora.db"));
    System.setProperty("app.fotos.dir", fotosDir.toString());
    System.setProperty("user.dir", appHome.toString());
  }

  private static void ensureWorkDirs(Path appHome) {
    try {
      Files.createDirectories(appHome.resolve("data"));
      Files.createDirectories(appHome.resolve("fotos_equipamentos"));
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
