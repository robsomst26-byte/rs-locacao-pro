package br.com.rslocacao.locadora.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "app_config")
public class AppConfig {

  @Id
  @Column(nullable = false, length = 80)
  private String chave;

  @Column(columnDefinition = "TEXT")
  private String valor;

  public AppConfig() {}

  public AppConfig(String chave, String valor) {
    this.chave = chave;
    this.valor = valor;
  }

  public String getChave() {
    return chave;
  }

  public void setChave(String chave) {
    this.chave = chave;
  }

  public String getValor() {
    return valor;
  }

  public void setValor(String valor) {
    this.valor = valor;
  }
}

