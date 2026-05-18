package br.com.rslocacao.locadora.domain;

import br.com.rslocacao.locadora.domain.enums.TipoManutencao;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "manutencoes")
public class Manutencao {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @NotNull
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "equipamento_id", nullable = false)
  private Equipamento equipamento;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private TipoManutencao tipo;

  @NotNull
  @Column(nullable = false)
  private LocalDate dataEnvio;

  private LocalDate dataRetorno;

  @Column(precision = 12, scale = 2)
  private BigDecimal custo;

  @NotBlank
  @Column(nullable = false)
  private String descricao;

  public Long getId() {
    return id;
  }

  public void setId(Long id) {
    this.id = id;
  }

  public Equipamento getEquipamento() {
    return equipamento;
  }

  public void setEquipamento(Equipamento equipamento) {
    this.equipamento = equipamento;
  }

  public TipoManutencao getTipo() {
    return tipo;
  }

  public void setTipo(TipoManutencao tipo) {
    this.tipo = tipo;
  }

  public LocalDate getData() {
    return dataEnvio;
  }

  public void setData(LocalDate data) {
    this.dataEnvio = data;
  }

  public LocalDate getDataEnvio() {
    return dataEnvio;
  }

  public void setDataEnvio(LocalDate dataEnvio) {
    this.dataEnvio = dataEnvio;
  }

  public LocalDate getDataRetorno() {
    return dataRetorno;
  }

  public void setDataRetorno(LocalDate dataRetorno) {
    this.dataRetorno = dataRetorno;
  }

  public BigDecimal getCusto() {
    return custo;
  }

  public void setCusto(BigDecimal custo) {
    this.custo = custo;
  }

  public String getDescricao() {
    return descricao;
  }

  public void setDescricao(String descricao) {
    this.descricao = descricao;
  }
}

