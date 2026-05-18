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

@Entity
@Table(name = "investimentos_registro")
public class InvestimentoRegistro {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @NotBlank
  @Column(nullable = false, length = 200)
  private String descricao;

  @NotNull
  @Column(nullable = false)
  private LocalDate dataRegistro;

  /** Competência (mês de referência do lançamento); se nulo, usa dataRegistro. */
  @Column
  private LocalDate competencia;

  /**
   * Em SQLite legado, a coluna pode não existir ou vir nula durante migrações.
   * Tratamos nulo como false.
   */
  @Column
  private Boolean recorrente = false;

  /** Quantidade de meses em que o valor se repete no dashboard (apenas se recorrente). */
  @Column
  private Integer mesesRecorrencia;

  @NotNull
  @Column(nullable = false, precision = 14, scale = 2)
  private BigDecimal valor;

  @Column(length = 120)
  private String categoria;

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

  public LocalDate getDataRegistro() {
    return dataRegistro;
  }

  public void setDataRegistro(LocalDate dataRegistro) {
    this.dataRegistro = dataRegistro;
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

  public LocalDate competenciaEfetiva() {
    return competencia != null ? competencia : dataRegistro;
  }

  public BigDecimal getValor() {
    return valor;
  }

  public void setValor(BigDecimal valor) {
    this.valor = valor;
  }

  public String getCategoria() {
    return categoria;
  }

  public void setCategoria(String categoria) {
    this.categoria = categoria;
  }

  public String getObservacoes() {
    return observacoes;
  }

  public void setObservacoes(String observacoes) {
    this.observacoes = observacoes;
  }
}
