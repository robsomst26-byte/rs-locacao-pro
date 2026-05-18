package br.com.rslocacao.locadora.service;

import br.com.rslocacao.locadora.domain.ContratoLocacao;
import br.com.rslocacao.locadora.domain.Equipamento;
import br.com.rslocacao.locadora.domain.enums.EquipamentoStatus;
import br.com.rslocacao.locadora.domain.enums.PeriodoLocacao;
import br.com.rslocacao.locadora.repository.ContratoLocacaoRepository;
import br.com.rslocacao.locadora.repository.EquipamentoRepository;
import jakarta.transaction.Transactional;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

@Service
public class LocacaoService {

  private final ContratoLocacaoRepository contratoRepo;
  private final EquipamentoRepository equipamentoRepo;

  public LocacaoService(ContratoLocacaoRepository contratoRepo, EquipamentoRepository equipamentoRepo) {
    this.contratoRepo = contratoRepo;
    this.equipamentoRepo = equipamentoRepo;
  }

  /** Quantidade mínima 1 por equipamento selecionado. */
  public static Map<Long, Integer> normalizarQuantidades(Set<Long> equipamentoIds, Map<Long, Integer> bruto) {
    Map<Long, Integer> out = new LinkedHashMap<>();
    if (equipamentoIds == null) {
      return out;
    }
    for (Long id : equipamentoIds) {
      int q = 1;
      if (bruto != null && bruto.containsKey(id)) {
        Integer x = bruto.get(id);
        if (x != null && x >= 1) {
          q = x;
        }
      }
      out.put(id, q);
    }
    return out;
  }

  @Transactional
  public ContratoLocacao criarContrato(ContratoLocacao contrato, Set<Long> equipamentoIds, Map<Long, Integer> qtdBruto) {
    Map<Long, Integer> qtd = normalizarQuantidades(equipamentoIds, qtdBruto);
    Set<Equipamento> equipamentos = new HashSet<>(equipamentoRepo.findAllById(equipamentoIds));
    if (equipamentos.size() != equipamentoIds.size()) {
      throw new IllegalArgumentException("Equipamento inválido na seleção.");
    }
    for (Equipamento e : equipamentos) {
      int pedido = qtd.getOrDefault(e.getId(), 1);
      if (e.getStatus() == EquipamentoStatus.MANUTENCAO) {
        throw new IllegalArgumentException("Equipamento em manutenção: " + e.getNome());
      }
      if (pedido > e.getQuantidadeDisponivelSegura()) {
        throw new IllegalArgumentException(
            "Quantidade indisponível para \"" + e.getNome() + "\" (disponível: " + e.getQuantidadeDisponivelSegura()
                + ", solicitado: " + pedido + ").");
      }
    }
    for (Equipamento e : equipamentos) {
      int pedido = qtd.getOrDefault(e.getId(), 1);
      int est = e.getQuantidadeEstoqueSegura();
      int disp = e.getQuantidadeDisponivelSegura();
      e.setQuantidadeDisponivel(Math.max(0, disp - pedido));
      if (e.getQuantidadeDisponivel() > est) {
        e.setQuantidadeDisponivel(est);
      }
      ajustarStatusPorDisponibilidade(e);
    }
    equipamentoRepo.saveAll(equipamentos);
    contrato.setEquipamentos(equipamentos);
    contrato.setQuantidadePorEquipamentoId(qtd);
    if (contrato.getValorTotal() == null) {
      contrato.setValorTotal(BigDecimal.ZERO);
    }
    if (contrato.getEncerrado() == null) {
      contrato.setEncerrado(false);
    }
    if (contrato.getPeriodoLocacao() == null) {
      contrato.setPeriodoLocacao(PeriodoLocacao.DIARIA);
    }
    return contratoRepo.save(contrato);
  }

  public static void ajustarStatusPorDisponibilidade(Equipamento e) {
    if (e.getStatus() == EquipamentoStatus.MANUTENCAO) {
      return;
    }
    if (e.getQuantidadeDisponivelSegura() <= 0) {
      e.setStatus(EquipamentoStatus.LOCADO);
    } else {
      e.setStatus(EquipamentoStatus.DISPONIVEL);
    }
  }

  @Transactional
  public void excluirContrato(Long contratoId) {
    ContratoLocacao c = contratoRepo.findById(contratoId).orElseThrow();
    restaurarEstoqueContrato(c);
    c.getEquipamentos().clear();
    c.getQuantidadePorEquipamentoId().clear();
    contratoRepo.delete(c);
  }

  @Transactional
  public void encerrarContrato(Long contratoId) {
    ContratoLocacao c = contratoRepo.findById(contratoId).orElseThrow();
    if (Boolean.TRUE.equals(c.getEncerrado())) {
      return;
    }
    restaurarEstoqueContrato(c);
    c.setEncerrado(true);
    c.setDataEncerramento(LocalDate.now());
    contratoRepo.save(c);
  }

  private void restaurarEstoqueContrato(ContratoLocacao c) {
    c.garantirMapaQuantidades();
    for (Equipamento e : c.getEquipamentos()) {
      if (e.getStatus() == EquipamentoStatus.MANUTENCAO) {
        continue;
      }
      int q = c.quantidadeDoEquipamento(e.getId());
      int est = e.getQuantidadeEstoqueSegura();
      int disp = e.getQuantidadeDisponivelSegura();
      e.setQuantidadeDisponivel(Math.min(est, disp + q));
      ajustarStatusPorDisponibilidade(e);
    }
    equipamentoRepo.saveAll(c.getEquipamentos());
  }

  @Transactional
  public int liberarContratosVencidos() {
    int liberados = 0;
    LocalDate hoje = LocalDate.now();
    for (ContratoLocacao c : contratoRepo.findAll()) {
      boolean vencido = c.getDataFim() != null && c.getDataFim().isBefore(hoje);
      if (!vencido) {
        continue;
      }
      if (Boolean.TRUE.equals(c.getEncerrado())) {
        continue;
      }
      restaurarEstoqueContrato(c);
      c.setEncerrado(true);
      c.setDataEncerramento(hoje);
      contratoRepo.save(c);
      liberados++;
    }
    return liberados;
  }

  /**
   * Ajusta estoque conforme diferença entre o contrato persistido e a nova seleção/quantidades.
   */
  @Transactional
  public void atualizarEquipamentosDoContrato(
      ContratoLocacao contrato, Set<Long> novosIds, Map<Long, Integer> qtdBruto
  ) {
    Map<Long, Integer> novasQtd = normalizarQuantidades(novosIds, qtdBruto);
    contrato.garantirMapaQuantidades();
    Map<Long, Integer> velhasQtd = new HashMap<>(contrato.getQuantidadePorEquipamentoId());
    Set<Long> velhosIds = new HashSet<>(contrato.getEquipamentos().stream().map(Equipamento::getId).toList());

    for (Long idAntigo : velhosIds) {
      if (novosIds.contains(idAntigo)) {
        continue;
      }
      int qAnt = velhasQtd.getOrDefault(idAntigo, 1);
      Equipamento e = equipamentoRepo.findById(idAntigo).orElseThrow();
      if (e.getStatus() == EquipamentoStatus.MANUTENCAO) {
        continue;
      }
      int est = e.getQuantidadeEstoqueSegura();
      int disp = e.getQuantidadeDisponivelSegura();
      e.setQuantidadeDisponivel(Math.min(est, disp + qAnt));
      ajustarStatusPorDisponibilidade(e);
      equipamentoRepo.save(e);
    }

    for (Long idNovo : novosIds) {
      int qNova = novasQtd.getOrDefault(idNovo, 1);
      int qVel = velhosIds.contains(idNovo) ? velhasQtd.getOrDefault(idNovo, 1) : 0;
      int delta = qNova - qVel;
      if (delta == 0) {
        continue;
      }
      Equipamento e = equipamentoRepo.findById(idNovo).orElseThrow();
      if (e.getStatus() == EquipamentoStatus.MANUTENCAO) {
        throw new IllegalArgumentException("Equipamento em manutenção: " + e.getNome());
      }
      if (delta > 0) {
        if (delta > e.getQuantidadeDisponivelSegura()) {
          throw new IllegalArgumentException(
              "Quantidade indisponível para \"" + e.getNome() + "\" (extra +" + delta + ", disponível "
                  + e.getQuantidadeDisponivelSegura() + ").");
        }
        e.setQuantidadeDisponivel(e.getQuantidadeDisponivelSegura() - delta);
      } else {
        int devolver = -delta;
        int est = e.getQuantidadeEstoqueSegura();
        int disp = e.getQuantidadeDisponivelSegura();
        e.setQuantidadeDisponivel(Math.min(est, disp + devolver));
      }
      ajustarStatusPorDisponibilidade(e);
      equipamentoRepo.save(e);
    }

    contrato.setEquipamentos(new HashSet<>(equipamentoRepo.findAllById(novosIds)));
    contrato.setQuantidadePorEquipamentoId(novasQtd);
  }
}
