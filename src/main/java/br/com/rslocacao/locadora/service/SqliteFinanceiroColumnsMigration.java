package br.com.rslocacao.locadora.service;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import javax.sql.DataSource;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * SQLite + {@code ddl-auto=update} nem sempre adiciona colunas novas em tabelas já existentes.
 * Garante colunas de competência/recorrência antes de qualquer {@code findAll()}.
 */
@Component
@Order(1)
public class SqliteFinanceiroColumnsMigration implements ApplicationRunner {

  private static final String T_INVEST = "investimentos_registro";
  private static final String T_CUSTO = "custos_mensais_registro";

  private final DataSource dataSource;

  public SqliteFinanceiroColumnsMigration(DataSource dataSource) {
    this.dataSource = dataSource;
  }

  @Override
  public void run(ApplicationArguments args) throws Exception {
    try (Connection c = dataSource.getConnection()) {
      c.setAutoCommit(true);
      ensureFinanceiroColumns(c, T_INVEST);
      ensureFinanceiroColumns(c, T_CUSTO);
    }
  }

  private static void ensureFinanceiroColumns(Connection c, String table) throws SQLException {
    if (!tableExists(c, table)) {
      return;
    }
    addColumnIfMissing(c, table, "competencia", "DATE");
    // IMPORTANTE (SQLite): não usar NOT NULL em tabela já populada (pode falhar no ALTER TABLE).
    addColumnIfMissing(c, table, "recorrente", "INTEGER DEFAULT 0");
    addColumnIfMissing(c, table, "meses_recorrencia", "INTEGER");
  }

  private static boolean tableExists(Connection c, String table) throws SQLException {
    String sql =
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='" + table.replace("'", "''") + "'";
    try (Statement st = c.createStatement();
        ResultSet rs = st.executeQuery(sql)) {
      return rs.next();
    }
  }

  private static boolean columnExists(Connection c, String table, String column) throws SQLException {
    try (Statement st = c.createStatement();
        ResultSet rs = st.executeQuery("PRAGMA table_info(" + quoteIdent(table) + ")")) {
      while (rs.next()) {
        if (column.equalsIgnoreCase(rs.getString("name"))) {
          return true;
        }
      }
    }
    return false;
  }

  private static void addColumnIfMissing(Connection c, String table, String column, String typeSql)
      throws SQLException {
    if (columnExists(c, table, column)) {
      return;
    }
    String ddl = "ALTER TABLE " + quoteIdent(table) + " ADD COLUMN " + quoteIdent(column) + " " + typeSql;
    try (Statement st = c.createStatement()) {
      st.executeUpdate(ddl);
    }
  }

  private static String quoteIdent(String name) {
    return "\"" + name.replace("\"", "\"\"") + "\"";
  }
}
