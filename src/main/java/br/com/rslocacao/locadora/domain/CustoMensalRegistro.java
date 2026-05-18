package br.com.rslocacao.locadora.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

/** Custo fixo mensal recorrente (ex.: aluguel, software, seguros). */
@Entity
@Table(name = "custos_mensais_registro")
public class CustoMensalRegistro {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @NotBlank
  @Column(nullable = false, length = 200)
  private String descricao;

  @NotNull
  @Column(nullable = false, precision = 14, scale = 2)
  private BigDecimal valorMensal;

  /** Primeiro mês de vigência do lançamento (obrigatório em novos cadastros). */
  @Column
  private LocalDate competencia;

  /**
   * Em SQLite legado, a coluna pode não existir ou vir nula durante migrações.
   * Tratamos nulo como false.
   */
  @Column
  private Boolean recorrente = false;

  @Column
  private Integer mesesRecorrencia;

  @Lob
  @Column(columnDefinition = "TEXT")
  private String observacoes;

  public Long getId() {
    return id;
  }

  public void setId(Long id) {
    this.id = id;
  }

  public String getDescricao() {
    return descricao;
  }

  public void setDescricao(String descricao) {
    this.descricao = descricao;
  }

  public BigDecimal getValorMensal() {
    return valorMensal;
  }

  public void setValorMensal(BigDecimal valorMensal) {
    this.valorMensal = valorMensal;
  }

  public LocalDate getCompetencia() {
    return competencia;
  }

  public void setCompetencia(LocalDate competencia) {
    this.competencia = competencia;
  }

  public Boolean getRecorrente() {
    return recorrente != null && recorrente;
  }

  public void setRecorrente(Boolean recorrente) {
    this.recorrente = recorrente;
  }

  public Integer getMesesRecorrencia() {
    return mesesRecorrencia;
  }

  public void setMesesRecorrencia(Integer mesesRecorrencia) {
    this.mesesRecorrencia = mesesRecorrencia;
  }

  public String getObservacoes() {
    return observacoes;
  }

  public void setObservacoes(String observacoes) {
    this.observacoes = observacoes;
  }
}
