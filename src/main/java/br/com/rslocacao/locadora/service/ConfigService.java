package br.com.rslocacao.locadora.service;

import br.com.rslocacao.locadora.domain.AppConfig;
import br.com.rslocacao.locadora.repository.AppConfigRepository;
import java.math.BigDecimal;
import java.util.Optional;
import org.springframework.stereotype.Service;

@Service
public class ConfigService {

  public static final String KEY_CONTRATO_MODELO = "contrato.modelo";
  public static final String KEY_ORCAMENTO_MODELO = "orcamento.modelo";
  /** Legado: mantidos para migração; dashboard usa cadastros em Financeiro quando existirem. */
  public static final String KEY_TOTAL_INVESTIMENTOS_AJUSTE = "dashboard.investimentos.ajuste";
  public static final String KEY_CUSTOS_FIXOS_MENSAL = "dashboard.custosFixos.mensal";

  private final AppConfigRepository repo;

  public ConfigService(AppConfigRepository repo) {
    this.repo = repo;
  }

  public String getContratoModeloOrNull() {
    return repo.findById(KEY_CONTRATO_MODELO).map(AppConfig::getValor).orElse(null);
  }

  public void setContratoModelo(String texto) {
    repo.save(new AppConfig(KEY_CONTRATO_MODELO, texto));
  }

  public String getOrcamentoModeloOrNull() {
    return repo.findById(KEY_ORCAMENTO_MODELO).map(AppConfig::getValor).orElse(null);
  }

  public void setOrcamentoModelo(String texto) {
    repo.save(new AppConfig(KEY_ORCAMENTO_MODELO, texto));
  }

  public BigDecimal getBigDecimal(String key) {
    String raw = repo.findById(key).map(AppConfig::getValor).orElse(null);
    if (raw == null || raw.isBlank()) return BigDecimal.ZERO;
    try {
      return new BigDecimal(raw.trim().replace(",", "."));
    } catch (Exception e) {
      return BigDecimal.ZERO;
    }
  }

  public void setBigDecimal(String key, BigDecimal value) {
    repo.save(new AppConfig(key, value == null ? null : value.toPlainString()));
  }

  public Optional<AppConfig> get(String key) {
    return repo.findById(key);
  }
}

