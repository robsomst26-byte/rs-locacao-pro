package br.com.rslocacao.locadora.domain;

import br.com.rslocacao.locadora.domain.enums.PeriodoLocacao;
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
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

@Entity
@Table(name = "orcamentos")
public class Orcamento {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "cliente_id")
  private Cliente cliente;

  @NotNull
  @Column(nullable = false)
  private LocalDate dataInicio;

  @NotNull
  @Column(nullable = false)
  private LocalDate dataFim;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private PeriodoLocacao periodoLocacao = PeriodoLocacao.DIARIA;

  @NotNull
  @Column(nullable = false, precision = 14, scale = 2)
  private BigDecimal valorTotal = BigDecimal.ZERO;

  @Lob
  @Column(columnDefinition = "TEXT")
  private String textoOrcamento;

  @Column(nullable = false)
  private LocalDateTime criadoEm = LocalDateTime.now();

  @ManyToMany
  @JoinTable(
      name = "orcamento_equipamentos",
      joinColumns = @JoinColumn(name = "orcamento_id"),
      inverseJoinColumns = @JoinColumn(name = "equipamento_id")
  )
  private Set<Equipamento> equipamentos = new LinkedHashSet<>();

  @ElementCollection(fetch = FetchType.EAGER)
  @CollectionTable(name = "orcamento_equipamento_qtd", joinColumns = @JoinColumn(name = "orcamento_id"))
  @MapKeyColumn(name = "equipamento_id")
  @Column(name = "quantidade", nullable = false)
  private Map<Long, Integer> quantidadePorEquipamentoId = new LinkedHashMap<>();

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

  public int quantidadeDoEquipamento(Long equipamentoId) {
    garantirMapaQuantidades();
    return quantidadePorEquipamentoId.getOrDefault(equipamentoId, 1);
  }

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

  public String getTextoOrcamento() {
    return textoOrcamento;
  }

  public void setTextoOrcamento(String textoOrcamento) {
    this.textoOrcamento = textoOrcamento;
  }

  public LocalDateTime getCriadoEm() {
    return criadoEm;
  }

  public void setCriadoEm(LocalDateTime criadoEm) {
    this.criadoEm = criadoEm;
  }

  public Set<Equipamento> getEquipamentos() {
    return equipamentos;
  }

  public void setEquipamentos(Set<Equipamento> equipamentos) {
    this.equipamentos = equipamentos;
  }
}
