package br.com.rslocacao.locadora.web.controller;

import br.com.rslocacao.locadora.domain.CustoMensalRegistro;
import br.com.rslocacao.locadora.domain.InvestimentoRegistro;
import br.com.rslocacao.locadora.domain.enums.StatusPagamento;
import br.com.rslocacao.locadora.repository.ContratoLocacaoRepository;
import br.com.rslocacao.locadora.repository.CustoMensalRegistroRepository;
import br.com.rslocacao.locadora.repository.InvestimentoRegistroRepository;
import br.com.rslocacao.locadora.repository.ManutencaoRepository;
import br.com.rslocacao.locadora.repository.OrcamentoRepository;
import br.com.rslocacao.locadora.service.ConfigService;
import br.com.rslocacao.locadora.service.LocacaoService;
import br.com.rslocacao.locadora.service.OrcamentoService;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/financeiro")
public class FinanceiroController {

  private final ContratoLocacaoRepository contratoRepo;
  private final OrcamentoRepository orcamentoRepo;
  private final ManutencaoRepository manutencaoRepo;
  private final InvestimentoRegistroRepository investimentoRepo;
  private final CustoMensalRegistroRepository custoMensalRepo;
  private final ConfigService configService;
  private final LocacaoService locacaoService;
  private final OrcamentoService orcamentoService;

  public FinanceiroController(
      ContratoLocacaoRepository contratoRepo,
      OrcamentoRepository orcamentoRepo,
      ManutencaoRepository manutencaoRepo,
      InvestimentoRegistroRepository investimentoRepo,
      CustoMensalRegistroRepository custoMensalRepo,
      ConfigService configService,
      LocacaoService locacaoService,
      OrcamentoService orcamentoService
  ) {
    this.contratoRepo = contratoRepo;
    this.orcamentoRepo = orcamentoRepo;
    this.manutencaoRepo = manutencaoRepo;
    this.investimentoRepo = investimentoRepo;
    this.custoMensalRepo = custoMensalRepo;
    this.configService = configService;
    this.locacaoService = locacaoService;
    this.orcamentoService = orcamentoService;
  }

  @PostMapping("/contrato/{id}/excluir")
  public String excluirContrato(@PathVariable Long id, RedirectAttributes ra) {
    locacaoService.excluirContrato(id);
    ra.addFlashAttribute("ok", "Contrato excluído e equipamentos liberados.");
    return "redirect:/financeiro";
  }

  @PostMapping("/orcamento/{id}/excluir")
  public String excluirOrcamento(@PathVariable Long id, RedirectAttributes ra) {
    orcamentoService.excluir(id);
    ra.addFlashAttribute("ok", "Orçamento excluído.");
    return "redirect:/financeiro";
  }

  @GetMapping
  public String tela(
      @RequestParam(required = false) String inicio,
      @RequestParam(required = false) String fim,
      @RequestParam(required = false, name = "status") String statusParam,
      Model model
  ) {
    LocalDate fimDt = (fim == null || fim.isBlank()) ? LocalDate.now() : LocalDate.parse(fim);
    LocalDate iniDt = (inicio == null || inicio.isBlank()) ? fimDt.minusDays(30) : LocalDate.parse(inicio);

    StatusPagamento status = parseStatus(statusParam);
    var contratos = contratoRepo.findByPeriodo(iniDt, fimDt);
    if (status != null) {
      contratos = contratos.stream().filter(c -> c.getStatusPagamento() == status).toList();
    }

    BigDecimal custosManut = manutencaoRepo.findByDataEnvioBetween(iniDt, fimDt).stream()
        .map(m -> m.getCusto() == null ? BigDecimal.ZERO : m.getCusto())
        .reduce(BigDecimal.ZERO, BigDecimal::add);

    model.addAttribute("inicio", iniDt);
    model.addAttribute("fim", fimDt);
    model.addAttribute("status", status);
    model.addAttribute("statusList", StatusPagamento.values());
    model.addAttribute("contratos", contratos);
    model.addAttribute("orcamentos", orcamentoRepo.findByDataInicioBetweenOrderByIdDesc(iniDt, fimDt));
    model.addAttribute("custosManutencao", custosManut);
    model.addAttribute("investimentos", investimentoRepo.findAll());
    model.addAttribute("custosMensais", custoMensalRepo.findAll());
    model.addAttribute("investAjusteLegado", configService.getBigDecimal(ConfigService.KEY_TOTAL_INVESTIMENTOS_AJUSTE));
    model.addAttribute("custosFixosLegado", configService.getBigDecimal(ConfigService.KEY_CUSTOS_FIXOS_MENSAL));
    return "financeiro/index";
  }

  @PostMapping("/investimento")
  public String novoInvestimento(
      @RequestParam String descricao,
      @RequestParam LocalDate dataRegistro,
      @RequestParam(required = false) LocalDate competencia,
      @RequestParam(required = false) String recorrente,
      @RequestParam(required = false) Integer mesesRecorrencia,
      @RequestParam BigDecimal valor,
      @RequestParam(required = false) String categoria,
      @RequestParam(required = false) String observacoes,
      RedirectAttributes ra
  ) {
    InvestimentoRegistro r = new InvestimentoRegistro();
    r.setDescricao(descricao.trim());
    r.setDataRegistro(dataRegistro);
    r.setCompetencia(competencia != null ? competencia : dataRegistro);
    boolean rec = "on".equalsIgnoreCase(recorrente) || "true".equalsIgnoreCase(recorrente);
    r.setRecorrente(rec);
    if (rec) {
      int meses = mesesRecorrencia == null || mesesRecorrencia < 1 ? 1 : Math.min(mesesRecorrencia, 120);
      r.setMesesRecorrencia(meses);
    } else {
      r.setMesesRecorrencia(null);
    }
    r.setValor(valor);
    r.setCategoria(categoria != null && !categoria.isBlank() ? categoria.trim() : null);
    r.setObservacoes(observacoes);
    investimentoRepo.save(r);
    ra.addFlashAttribute("ok", "Investimento registrado.");
    return "redirect:/financeiro";
  }

  @PostMapping("/investimento/{id}/excluir")
  public String excluirInvestimento(@PathVariable Long id, RedirectAttributes ra) {
    investimentoRepo.deleteById(id);
    ra.addFlashAttribute("ok", "Investimento removido.");
    return "redirect:/financeiro";
  }

  @PostMapping("/custo-mensal")
  public String novoCustoMensal(
      @RequestParam String descricao,
      @RequestParam BigDecimal valorMensal,
      @RequestParam LocalDate competencia,
      @RequestParam(required = false) String recorrente,
      @RequestParam(required = false) Integer mesesRecorrencia,
      @RequestParam(required = false) String observacoes,
      RedirectAttributes ra
  ) {
    CustoMensalRegistro r = new CustoMensalRegistro();
    r.setDescricao(descricao.trim());
    r.setValorMensal(valorMensal);
    r.setCompetencia(competencia.withDayOfMonth(1));
    boolean rec = "on".equalsIgnoreCase(recorrente) || "true".equalsIgnoreCase(recorrente);
    r.setRecorrente(rec);
    if (rec) {
      int meses = mesesRecorrencia == null || mesesRecorrencia < 1 ? 1 : Math.min(mesesRecorrencia, 120);
      r.setMesesRecorrencia(meses);
    } else {
      r.setMesesRecorrencia(null);
    }
    r.setObservacoes(observacoes);
    custoMensalRepo.save(r);
    ra.addFlashAttribute("ok", "Custo mensal cadastrado.");
    return "redirect:/financeiro";
  }

  @PostMapping("/custo-mensal/{id}/excluir")
  public String excluirCustoMensal(@PathVariable Long id, RedirectAttributes ra) {
    custoMensalRepo.deleteById(id);
    ra.addFlashAttribute("ok", "Custo mensal removido.");
    return "redirect:/financeiro";
  }

  @PostMapping("/legado-dashboard")
  public String salvarLegado(
      @RequestParam(required = false) BigDecimal investAjusteLegado,
      @RequestParam(required = false) BigDecimal custosFixosLegado,
      RedirectAttributes ra
  ) {
    configService.setBigDecimal(ConfigService.KEY_TOTAL_INVESTIMENTOS_AJUSTE, investAjusteLegado);
    configService.setBigDecimal(ConfigService.KEY_CUSTOS_FIXOS_MENSAL, custosFixosLegado);
    ra.addFlashAttribute("ok", "Valores legados (compatibilidade com dashboard) atualizados.");
    return "redirect:/financeiro";
  }

  private StatusPagamento parseStatus(String raw) {
    if (raw == null || raw.isBlank()) return null;
    try {
      return StatusPagamento.valueOf(raw.trim());
    } catch (IllegalArgumentException ex) {
      return null;
    }
  }
}
