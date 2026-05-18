package br.com.rslocacao.locadora.domain;

import br.com.rslocacao.locadora.domain.enums.PeriodoLocacao;
import br.com.rslocacao.locadora.domain.enums.StatusPagamento;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.PostLoad;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

@Entity
@Table(name = "contratos_locacao")
public class ContratoLocacao {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @NotNull
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "cliente_id", nullable = false)
  private Cliente cliente;

  @ManyToMany
  @JoinTable(
      name = "contrato_equipamentos",
      joinColumns = @JoinColumn(name = "contrato_id"),
      inverseJoinColumns = @JoinColumn(name = "equipamento_id")
  )
  private Set<Equipamento> equipamentos = new LinkedHashSet<>();

  /** Quantidade locada por equipamento (mesmo cadastro, várias unidades). */
  @ElementCollection(fetch = FetchType.EAGER)
  @CollectionTable(name = "contrato_equipamento_qtd", joinColumns = @JoinColumn(name = "contrato_id"))
  @MapKeyColumn(name = "equipamento_id")
  @Column(name = "quantidade", nullable = false)
  private Map<Long, Integer> quantidadePorEquipamentoId = new LinkedHashMap<>();

  @NotNull
  @Column(nullable = false)
  private LocalDate dataInicio;

  @NotNull
  @Column(nullable = false)
  private LocalDate dataFim;

  /** Período de cobrança utilizado no cálculo (diária, semana, quinzena, mensal). */
  @Enumerated(EnumType.STRING)
  @Column(length = 20)
  private PeriodoLocacao periodoLocacao = PeriodoLocacao.DIARIA;

  @NotNull
  @Column(nullable = false, precision = 12, scale = 2)
  private BigDecimal valorTotal = BigDecimal.ZERO;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private StatusPagamento statusPagamento = StatusPagamento.A_RECEBER;

  @Column(precision = 12, scale = 2)
  private BigDecimal valorPago;

  private LocalDate dataPagamento;

  /**
   * Texto editável do contrato (sempre persistido no SQLite local).
   * Pode ser usado no PDF e na impressão.
   */
  @Lob
  @Column(columnDefinition = "TEXT")
  private String textoContrato;

  @NotNull
  @Column(nullable = false)
  private Boolean encerrado = false;

  private LocalDate dataEncerramento;

  @PostLoad
  public void garantirMapaQuantidades() {
    if (quantidadePorEquipamentoId == null) {
      quantidadePorEquipamentoId = new LinkedHashMap<>();
    }
    if (equipamentos != null) {
      for (Equipamento e : equipamentos) {
        quantidadePorEquipamentoId.putIfAbsent(e.getId(), 1);
      }
    }
  }

  /** Quantidade contratada deste equipamento (mínimo 1). */
  public int quantidadeDoEquipamento(Long equipamentoId) {
    garantirMapaQuantidades();
    return quantidadePorEquipamentoId.getOrDefault(equipamentoId, 1);
  }

  /** Soma de unidades nas linhas do contrato. */
  public int getTotalUnidadesEquipamentos() {
    if (equipamentos == null || equipamentos.isEmpty()) {
      return 0;
    }
    int t = 0;
    for (Equipamento e : equipamentos) {
      t += quantidadeDoEquipamento(e.getId());
    }
    return t;
  }

  public Map<Long, Integer> getQuantidadePorEquipamentoId() {
    return quantidadePorEquipamentoId;
  }

  public void setQuantidadePorEquipamentoId(Map<Long, Integer> quantidadePorEquipamentoId) {
    this.quantidadePorEquipamentoId =
        quantidadePorEquipamentoId != null ? new LinkedHashMap<>(quantidadePorEquipamentoId) : new LinkedHashMap<>();
  }

  public Long getId() {
    return id;
  }

  public void setId(Long id) {
    this.id = id;
  }

  public Cliente getCliente() {
    return cliente;
  }

  public void setCliente(Cliente cliente) {
    this.cliente = cliente;
  }

  public Set<Equipamento> getEquipamentos() {
    return equipamentos;
  }

  public void setEquipamentos(Set<Equipamento> equipamentos) {
    this.equipamentos = equipamentos;
  }

  public LocalDate getDataInicio() {
    return dataInicio;
  }

  public void setDataInicio(LocalDate dataInicio) {
    this.dataInicio = dataInicio;
  }

  public LocalDate getDataFim() {
    return dataFim;
  }

  public void setDataFim(LocalDate dataFim) {
    this.dataFim = dataFim;
  }

  public PeriodoLocacao getPeriodoLocacao() {
    return periodoLocacao;
  }

  public void setPeriodoLocacao(PeriodoLocacao periodoLocacao) {
    this.periodoLocacao = periodoLocacao;
  }

  public BigDecimal getValorTotal() {
    return valorTotal;
  }

  public void setValorTotal(BigDecimal valorTotal) {
    this.valorTotal = valorTotal;
  }

  public StatusPagamento getStatusPagamento() {
    return statusPagamento;
  }

  public void setStatusPagamento(StatusPagamento statusPagamento) {
    this.statusPagamento = statusPagamento;
  }

  public BigDecimal getValorPago() {
    return valorPago;
  }

  public void setValorPago(BigDecimal valorPago) {
    this.valorPago = valorPago;
  }

  public LocalDate getDataPagamento() {
    return dataPagamento;
  }

  public void setDataPagamento(LocalDate dataPagamento) {
    this.dataPagamento = dataPagamento;
  }

  public String getTextoContrato() {
    return textoContrato;
  }

  public void setTextoContrato(String textoContrato) {
    this.textoContrato = textoContrato;
  }

  public Boolean getEncerrado() {
    return encerrado;
  }

  public void setEncerrado(Boolean encerrado) {
    this.encerrado = encerrado;
  }

  public LocalDate getDataEncerramento() {
    return dataEncerramento;
  }

  public void setDataEncerramento(LocalDate dataEncerramento) {
    this.dataEncerramento = dataEncerramento;
  }
}

