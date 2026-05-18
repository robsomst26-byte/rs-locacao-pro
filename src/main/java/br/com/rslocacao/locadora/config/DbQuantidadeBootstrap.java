package br.com.rslocacao.locadora.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Migra quantidades padrão (1) a partir das tabelas de junção legadas, após Hibernate criar
 * {@code contrato_equipamento_qtd} / {@code orcamento_equipamento_qtd}.
 */
@Component
@Order(1)
public class DbQuantidadeBootstrap implements ApplicationRunner {

  private final JdbcTemplate jdbc;

  public DbQuantidadeBootstrap(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  @Override
  public void run(ApplicationArguments args) {
    try {
      jdbc.update("UPDATE equipamentos SET quantidade_estoque = 1 WHERE quantidade_estoque IS NULL");
      jdbc.update("UPDATE equipamentos SET quantidade_disponivel = quantidade_estoque WHERE quantidade_disponivel IS NULL");
      jdbc.update(
          "UPDATE equipamentos SET quantidade_disponivel = quantidade_estoque WHERE quantidade_disponivel > quantidade_estoque");

      Integer cQtd = jdbc.queryForObject("SELECT COUNT(*) FROM contrato_equipamento_qtd", Integer.class);
      if (cQtd != null && cQtd == 0) {
        jdbc.update(
            """
                INSERT INTO contrato_equipamento_qtd (contrato_id, equipamento_id, quantidade)
                SELECT contrato_id, equipamento_id, 1 FROM contrato_equipamentos
                """);
      }
    } catch (Exception ignored) {
      // tabela ainda não existe na primeira subida / ambiente vazio
    }
    try {
      Integer oQtd = jdbc.queryForObject("SELECT COUNT(*) FROM orcamento_equipamento_qtd", Integer.class);
      if (oQtd != null && oQtd == 0) {
        jdbc.update(
            """
                INSERT INTO orcamento_equipamento_qtd (orcamento_id, equipamento_id, quantidade)
                SELECT orcamento_id, equipamento_id, 1 FROM orcamento_equipamentos
                """);
      }
    } catch (Exception ignored) {
      // idem
    }
  }
}
