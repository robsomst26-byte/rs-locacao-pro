package br.com.rslocacao.locadora.domain;

import br.com.rslocacao.locadora.domain.enums.EquipamentoStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;

@Entity
@Table(name = "equipamentos")
public class Equipamento {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @NotBlank
  @Column(nullable = false)
  private String nome;

  /**
   * Caminho local relativo/absoluto (ex.: ./fotos_equipamentos/abc.jpg).
   */
  private String fotoPath;

  @NotNull
  @Min(0)
  @Column(nullable = false, precision = 12, scale = 2)
  private BigDecimal valorCompra;

  @Column(precision = 12, scale = 2)
  private BigDecimal precoDiaria;

  @Column(precision = 12, scale = 2)
  private BigDecimal precoSemana;

  @Column(precision = 12, scale = 2)
  private BigDecimal precoQuinzena;

  @Column(precision = 12, scale = 2)
  private BigDecimal precoMensal;

  @NotNull
  @Column(nullable = false)
  private LocalDate dataAquisicao;

  @NotNull
  @Min(1)
  @Column(nullable = false)
  private Integer vidaUtilMeses;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private EquipamentoStatus status = EquipamentoStatus.DISPONIVEL;

  /**
   * Unidades iguais deste cadastro (mesmo produto). {@link #quantidadeDisponivel} é atualizado ao locar/devolver.
   */
  // SQLite legado: ao adicionar coluna em tabela já populada, NÃO use NOT NULL.
  @Min(1)
  @Column(name = "quantidade_estoque")
  private Integer quantidadeEstoque = 1;

  @Min(0)
  @Column(name = "quantidade_disponivel")
  private Integer quantidadeDisponivel = 1;

  @PrePersist
  @PreUpdate
  private void antesPersistirQuantidades() {
    if (quantidadeEstoque == null || quantidadeEstoque < 1) {
      quantidadeEstoque = 1;
    }
    if (quantidadeDisponivel == null) {
      quantidadeDisponivel = quantidadeEstoque;
    }
    if (quantidadeDisponivel < 0) {
      quantidadeDisponivel = 0;
    }
    if (quantidadeDisponivel > quantidadeEstoque) {
      quantidadeDisponivel = quantidadeEstoque;
    }
  }

  @PostLoad
  private void corrigirQuantidadesNulas() {
    if (quantidadeEstoque == null || quantidadeEstoque < 1) {
      quantidadeEstoque = 1;
    }
    if (quantidadeDisponivel == null || quantidadeDisponivel < 0) {
      quantidadeDisponivel = quantidadeEstoque;
    }
    if (quantidadeDisponivel > quantidadeEstoque) {
      quantidadeDisponivel = quantidadeEstoque;
    }
  }

  @Transient
  public int getQuantidadeEstoqueSegura() {
    return quantidadeEstoque == null || quantidadeEstoque < 1 ? 1 : quantidadeEstoque;
  }

  @Transient
  public int getQuantidadeDisponivelSegura() {
    int e = getQuantidadeEstoqueSegura();
    int d = quantidadeDisponivel == null ? e : quantidadeDisponivel;
    if (d < 0) {
      return 0;
    }
    return Math.min(d, e);
  }

  @Transient
  public BigDecimal getCustoDepreciacaoMensal() {
    if (valorCompra == null || vidaUtilMeses == null || vidaUtilMeses <= 0) return BigDecimal.ZERO;
    return valorCompra
        .divide(new BigDecimal(vidaUtilMeses), 2, RoundingMode.HALF_UP);
  }

  public Long getId() {
    return id;
  }

  public void setId(Long id) {
    this.id = id;
  }

  public String getNome() {
    return nome;
  }

  public void setNome(String nome) {
    this.nome = nome;
  }

  public String getFotoPath() {
    return fotoPath;
  }

  public void setFotoPath(String fotoPath) {
    this.fotoPath = fotoPath;
  }

  public BigDecimal getValorCompra() {
    return valorCompra;
  }

  public void setValorCompra(BigDecimal valorCompra) {
    this.valorCompra = valorCompra;
  }

  public BigDecimal getPrecoDiaria() {
    return precoDiaria;
  }

  public void setPrecoDiaria(BigDecimal precoDiaria) {
    this.precoDiaria = precoDiaria;
  }

  public BigDecimal getPrecoSemana() {
    return precoSemana;
  }

  public void setPrecoSemana(BigDecimal precoSemana) {
    this.precoSemana = precoSemana;
  }

  public BigDecimal getPrecoQuinzena() {
    return precoQuinzena;
  }

  public void setPrecoQuinzena(BigDecimal precoQuinzena) {
    this.precoQuinzena = precoQuinzena;
  }

  public BigDecimal getPrecoMensal() {
    return precoMensal;
  }

  public void setPrecoMensal(BigDecimal precoMensal) {
    this.precoMensal = precoMensal;
  }

  public LocalDate getDataAquisicao() {
    return dataAquisicao;
  }

  public void setDataAquisicao(LocalDate dataAquisicao) {
    this.dataAquisicao = dataAquisicao;
  }

  public Integer getVidaUtilMeses() {
    return vidaUtilMeses;
  }

  public void setVidaUtilMeses(Integer vidaUtilMeses) {
    this.vidaUtilMeses = vidaUtilMeses;
  }

  public EquipamentoStatus getStatus() {
    return status;
  }

  public void setStatus(EquipamentoStatus status) {
    this.status = status;
  }

  public Integer getQuantidadeEstoque() {
    return quantidadeEstoque;
  }

  public void setQuantidadeEstoque(Integer quantidadeEstoque) {
    this.quantidadeEstoque = quantidadeEstoque;
  }

  public Integer getQuantidadeDisponivel() {
    return quantidadeDisponivel;
  }

  public void setQuantidadeDisponivel(Integer quantidadeDisponivel) {
    this.quantidadeDisponivel = quantidadeDisponivel;
  }
}

