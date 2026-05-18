package br.com.rslocacao.locadora.web.controller;

import br.com.rslocacao.locadora.domain.Cliente;
import br.com.rslocacao.locadora.domain.ContratoLocacao;
import br.com.rslocacao.locadora.domain.Equipamento;
import br.com.rslocacao.locadora.domain.Orcamento;
import br.com.rslocacao.locadora.domain.enums.EquipamentoStatus;
import br.com.rslocacao.locadora.domain.enums.PeriodoLocacao;
import br.com.rslocacao.locadora.domain.enums.StatusPagamento;
import br.com.rslocacao.locadora.repository.ClienteRepository;
import br.com.rslocacao.locadora.repository.ContratoLocacaoRepository;
import br.com.rslocacao.locadora.repository.EquipamentoRepository;
import br.com.rslocacao.locadora.repository.OrcamentoRepository;
import br.com.rslocacao.locadora.service.ConfigService;
import br.com.rslocacao.locadora.service.ContratoPdfService;
import br.com.rslocacao.locadora.service.LocacaoService;
import br.com.rslocacao.locadora.service.OrcamentoService;
import java.time.LocalDate;
import java.time.LocalDateTime;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/locacao")
public class LocacaoController {

  private final ClienteRepository clienteRepo;
  private final EquipamentoRepository equipamentoRepo;
  private final ContratoLocacaoRepository contratoRepo;
  private final OrcamentoRepository orcamentoRepo;
  private final LocacaoService locacaoService;
  private final ContratoPdfService pdfService;
  private final ConfigService configService;
  private final OrcamentoService orcamentoService;

  public LocacaoController(
      ClienteRepository clienteRepo,
      EquipamentoRepository equipamentoRepo,
      ContratoLocacaoRepository contratoRepo,
      OrcamentoRepository orcamentoRepo,
      LocacaoService locacaoService,
      ContratoPdfService pdfService,
      ConfigService configService,
      OrcamentoService orcamentoService
  ) {
    this.clienteRepo = clienteRepo;
    this.equipamentoRepo = equipamentoRepo;
    this.contratoRepo = contratoRepo;
    this.orcamentoRepo = orcamentoRepo;
    this.locacaoService = locacaoService;
    this.pdfService = pdfService;
    this.configService = configService;
    this.orcamentoService = orcamentoService;
  }

  @GetMapping
  public String tela(
      @RequestParam(required = false) String busca,
      @RequestParam(required = false) Long deOrcamento,
      @RequestParam(required = false) Boolean abrirModal,
      HttpSession session,
      Model model
  ) {
    model.addAttribute("contratos", filtrarContratos(contratoRepo.findAll(), busca));
    model.addAttribute("busca", busca == null ? "" : busca);
    model.addAttribute("clientes", clienteRepo.findAll());
    model.addAttribute("statusPagamentos", StatusPagamento.values());
    model.addAttribute("periodosLocacao", PeriodoLocacao.values());

    ContratoLocacao novo = defaultContrato(session);
    LinkedHashMap<Long, Equipamento> equipPorId = new LinkedHashMap<>();
    for (Equipamento e : equipamentoRepo.findAlugaveis()) {
      equipPorId.put(e.getId(), e);
    }
    Set<Long> equipPrefill = Collections.emptySet();
    Long prefillClienteId = null;
    boolean abrir = Boolean.TRUE.equals(abrirModal);

    boolean orcamentoEncontrado = false;
    if (deOrcamento != null) {
      Optional<Orcamento> optO = orcamentoRepo.findByIdForPdf(deOrcamento);
      if (optO.isPresent()) {
        Orcamento o = optO.get();
        orcamentoEncontrado = true;
        novo.setDataInicio(o.getDataInicio());
        novo.setDataFim(o.getDataFim());
        novo.setPeriodoLocacao(o.getPeriodoLocacao() != null ? o.getPeriodoLocacao() : PeriodoLocacao.DIARIA);
        novo.setValorTotal(o.getValorTotal());
        for (Equipamento e : o.getEquipamentos()) {
          equipPorId.put(e.getId(), e);
        }
        equipPrefill = o.getEquipamentos().stream().map(Equipamento::getId).collect(Collectors.toSet());
        if (o.getCliente() != null) {
          prefillClienteId = o.getCliente().getId();
        }
      }
    }
    List<Equipamento> equipamentosLista = new ArrayList<>(equipPorId.values());

    model.addAttribute("equipamentos", equipamentosLista);
    model.addAttribute("novo", novo);
    model.addAttribute("equipamentoIdsPrefill", equipPrefill);
    model.addAttribute("prefillClienteId", prefillClienteId);
    model.addAttribute("abrirModalNovoContrato", abrir && orcamentoEncontrado);
    return "locacao/index";
  }

  private void preencherAtributosPadraoIndex(Model model) {
    model.addAttribute("equipamentoIdsPrefill", Collections.emptySet());
    model.addAttribute("prefillClienteId", null);
    model.addAttribute("abrirModalNovoContrato", false);
  }

  private List<ContratoLocacao> filtrarContratos(List<ContratoLocacao> todos, String busca) {
    if (busca == null || busca.isBlank()) {
      return todos;
    }
    String q = busca.trim().toLowerCase(Locale.ROOT);
    String digits = q.replaceAll("\\D", "");
    return todos.stream()
        .filter(c -> {
          if (c.getCliente() == null) {
            return false;
          }
          String nome = Optional.ofNullable(c.getCliente().getNomeRazaoSocial()).orElse("").toLowerCase(Locale.ROOT);
          String docRaw = Optional.ofNullable(c.getCliente().getDocumento()).orElse("");
          String docLower = docRaw.toLowerCase(Locale.ROOT);
          String docDigits = docRaw.replaceAll("\\D", "");
          if (nome.contains(q)) {
            return true;
          }
          if (docLower.contains(q)) {
            return true;
          }
          return !digits.isEmpty() && !docDigits.isEmpty() && docDigits.contains(digits);
        })
        .toList();
  }

  @PostMapping("/orcamento")
  public String criarOrcamento(
      @RequestParam(required = false) Long clienteId,
      @RequestParam(required = false) Set<Long> equipamentoIds,
      @RequestParam(required = false) PeriodoLocacao periodoLocacao,
      @RequestParam(required = false) String busca,
      @ModelAttribute("novo") ContratoLocacao novo,
      HttpServletRequest request,
      RedirectAttributes ra,
      Model model
  ) {
    if (equipamentoIds == null) equipamentoIds = new LinkedHashSet<>();
    Map<Long, Integer> qtdMap = parseQuantidadesEquipamento(request, equipamentoIds);
    String erro = validarOrcamento(novo, equipamentoIds, qtdMap);
    if (erro != null) {
      model.addAttribute("erroEquip", erro);
      model.addAttribute("contratos", filtrarContratos(contratoRepo.findAll(), busca));
      model.addAttribute("busca", busca == null ? "" : busca);
      model.addAttribute("clientes", clienteRepo.findAll());
      model.addAttribute("equipamentos", equipamentoRepo.findAlugaveis());
      model.addAttribute("statusPagamentos", StatusPagamento.values());
      model.addAttribute("periodosLocacao", PeriodoLocacao.values());
      preencherAtributosPadraoIndex(model);
      return "locacao/index";
    }
    Orcamento stub = new Orcamento();
    stub.setDataInicio(novo.getDataInicio());
    stub.setDataFim(novo.getDataFim());
    stub.setValorTotal(novo.getValorTotal());
    PeriodoLocacao per = periodoLocacao != null ? periodoLocacao : PeriodoLocacao.DIARIA;
    try {
      Orcamento salvo = orcamentoService.criar(clienteId, LocalDateTime.now(), per, stub, equipamentoIds, qtdMap);
      ra.addFlashAttribute("ok", "Orçamento #" + salvo.getId() + " criado.");
      return "redirect:/orcamento/" + salvo.getId();
    } catch (IllegalArgumentException ex) {
      model.addAttribute("erroEquip", ex.getMessage());
      model.addAttribute("contratos", filtrarContratos(contratoRepo.findAll(), busca));
      model.addAttribute("busca", busca == null ? "" : busca);
      model.addAttribute("clientes", clienteRepo.findAll());
      model.addAttribute("equipamentos", equipamentoRepo.findAlugaveis());
      model.addAttribute("statusPagamentos", StatusPagamento.values());
      model.addAttribute("periodosLocacao", PeriodoLocacao.values());
      preencherAtributosPadraoIndex(model);
      return "locacao/index";
    }
  }

  @PostMapping
  public String criar(
      @RequestParam(required = false) Long clienteId,
      @RequestParam(required = false) Set<Long> equipamentoIds,
      @RequestParam(required = false) PeriodoLocacao periodoLocacao,
      @RequestParam(required = false) String busca,
      @ModelAttribute("novo") ContratoLocacao novo,
      HttpServletRequest request,
      RedirectAttributes ra,
      Model model
  ) {
    if (equipamentoIds == null) equipamentoIds = new LinkedHashSet<>();
    Map<Long, Integer> qtdMap = parseQuantidadesEquipamento(request, equipamentoIds);

    String erro = validarCriacao(clienteId, novo, equipamentoIds, qtdMap);
    if (erro != null) {
      model.addAttribute("erroEquip", erro);
      model.addAttribute("contratos", filtrarContratos(contratoRepo.findAll(), busca));
      model.addAttribute("busca", busca == null ? "" : busca);
      model.addAttribute("clientes", clienteRepo.findAll());
      model.addAttribute("equipamentos", equipamentoRepo.findAlugaveis());
      model.addAttribute("statusPagamentos", StatusPagamento.values());
      model.addAttribute("periodosLocacao", PeriodoLocacao.values());
      preencherAtributosPadraoIndex(model);
      return "locacao/index";
    }

    Cliente c = clienteRepo.findById(clienteId).orElseThrow();
    novo.setCliente(c);
    novo.setPeriodoLocacao(periodoLocacao != null ? periodoLocacao : PeriodoLocacao.DIARIA);
    if (novo.getTextoContrato() == null || novo.getTextoContrato().isBlank()) {
      novo.setTextoContrato(defaultTextoContrato());
    }
    try {
      ContratoLocacao salvo = locacaoService.criarContrato(novo, equipamentoIds, qtdMap);
      ra.addFlashAttribute("ok", "Contrato criado: #" + salvo.getId());
      return "redirect:/locacao";
    } catch (IllegalArgumentException ex) {
      model.addAttribute("erroEquip", ex.getMessage());
      model.addAttribute("contratos", filtrarContratos(contratoRepo.findAll(), busca));
      model.addAttribute("busca", busca == null ? "" : busca);
      model.addAttribute("clientes", clienteRepo.findAll());
      model.addAttribute("equipamentos", equipamentoRepo.findAlugaveis());
      model.addAttribute("statusPagamentos", StatusPagamento.values());
      model.addAttribute("periodosLocacao", PeriodoLocacao.values());
      preencherAtributosPadraoIndex(model);
      return "locacao/index";
    }
  }

  @GetMapping("/{id:\\d+}/pdf")
  public ResponseEntity<byte[]> pdf(@PathVariable Long id, @RequestParam(required = false) Boolean download) {
    ContratoLocacao contrato = contratoRepo.findById(id).orElseThrow();
    try {
      byte[] bytes = pdfService.gerarContratoPdf(contrato);
      HttpHeaders headers = new HttpHeaders();
      headers.setContentType(MediaType.APPLICATION_PDF);
      boolean asAttachment = Boolean.TRUE.equals(download);
      headers.setContentDisposition((asAttachment ? ContentDisposition.attachment() : ContentDisposition.inline())
          .filename("contrato_" + id + ".pdf")
          .build());
      return ResponseEntity.ok().headers(headers).body(bytes);
    } catch (IllegalStateException ex) {
      return ResponseEntity.internalServerError()
          .contentType(MediaType.TEXT_PLAIN)
          .body(ContratoPdfService.mensagemUtf8("Erro ao gerar PDF: " + ex.getMessage()));
    }
  }

  @GetMapping("/{id:\\d+}")
  public String editar(@PathVariable Long id, Model model) {
    ContratoLocacao contrato = contratoRepo.findById(id).orElseThrow();
    model.addAttribute("contrato", contrato);
    model.addAttribute("clientes", clienteRepo.findAll());
    model.addAttribute("statusPagamentos", StatusPagamento.values());
    model.addAttribute("periodosLocacao", PeriodoLocacao.values());

    LinkedHashMap<Long, Equipamento> equipEdicao = new LinkedHashMap<>();
    for (Equipamento e : equipamentoRepo.findAlugaveis()) {
      equipEdicao.put(e.getId(), e);
    }
    contrato.getEquipamentos().forEach(e -> equipEdicao.put(e.getId(), e));
    model.addAttribute("equipamentos", new ArrayList<>(equipEdicao.values()));

    if (contrato.getTextoContrato() == null || contrato.getTextoContrato().isBlank()) {
      contrato.setTextoContrato(defaultTextoContrato());
    }
    if (contrato.getPeriodoLocacao() == null) {
      contrato.setPeriodoLocacao(PeriodoLocacao.DIARIA);
    }
    model.addAttribute(
        "equipamentoIdsSelecionados",
        contrato.getEquipamentos().stream().map(e -> e.getId()).collect(Collectors.toSet()));
    return "locacao/editar";
  }

  @PostMapping("/{id:\\d+}")
  public String salvarEdicao(
      @PathVariable Long id,
      @RequestParam(required = false) Long clienteId,
      @RequestParam(required = false) Set<Long> equipamentoIds,
      @ModelAttribute("contrato") ContratoLocacao form,
      HttpServletRequest request,
      RedirectAttributes ra,
      Model model
  ) {
    ContratoLocacao contrato = contratoRepo.findById(id).orElseThrow();
    if (equipamentoIds == null) equipamentoIds = new HashSet<>();
    Map<Long, Integer> qtdMap = parseQuantidadesEquipamento(request, equipamentoIds);

    String erro = validarEdicao(clienteId, form, equipamentoIds, qtdMap);
    if (erro != null) {
      model.addAttribute("erro", erro);
      model.addAttribute("clientes", clienteRepo.findAll());
      model.addAttribute("statusPagamentos", StatusPagamento.values());
      model.addAttribute("periodosLocacao", PeriodoLocacao.values());
      LinkedHashMap<Long, Equipamento> equipEdicao = new LinkedHashMap<>();
      for (Equipamento e : equipamentoRepo.findAlugaveis()) {
        equipEdicao.put(e.getId(), e);
      }
      contrato.getEquipamentos().forEach(e -> equipEdicao.put(e.getId(), e));
      model.addAttribute("equipamentos", new ArrayList<>(equipEdicao.values()));
      model.addAttribute(
          "equipamentoIdsSelecionados",
          contrato.getEquipamentos().stream().map(e -> e.getId()).collect(Collectors.toSet()));
      return "locacao/editar";
    }

    try {
      locacaoService.atualizarEquipamentosDoContrato(contrato, equipamentoIds, qtdMap);
    } catch (IllegalArgumentException ex) {
      contrato = contratoRepo.findById(id).orElseThrow();
      model.addAttribute("erro", ex.getMessage());
      model.addAttribute("clientes", clienteRepo.findAll());
      model.addAttribute("statusPagamentos", StatusPagamento.values());
      model.addAttribute("periodosLocacao", PeriodoLocacao.values());
      LinkedHashMap<Long, Equipamento> equipEdicao = new LinkedHashMap<>();
      for (Equipamento e : equipamentoRepo.findAlugaveis()) {
        equipEdicao.put(e.getId(), e);
      }
      contrato.getEquipamentos().forEach(e -> equipEdicao.put(e.getId(), e));
      model.addAttribute("equipamentos", new ArrayList<>(equipEdicao.values()));
      model.addAttribute(
          "equipamentoIdsSelecionados",
          contrato.getEquipamentos().stream().map(e -> e.getId()).collect(Collectors.toSet()));
      return "locacao/editar";
    }

    contrato.setCliente(clienteRepo.findById(clienteId).orElseThrow());
    contrato.setDataInicio(form.getDataInicio());
    contrato.setDataFim(form.getDataFim());
    contrato.setPeriodoLocacao(form.getPeriodoLocacao() != null ? form.getPeriodoLocacao() : PeriodoLocacao.DIARIA);
    contrato.setValorTotal(form.getValorTotal());
    contrato.setStatusPagamento(form.getStatusPagamento());
    contrato.setTextoContrato(form.getTextoContrato());
    contratoRepo.save(contrato);

    ra.addFlashAttribute("ok", "Contrato atualizado.");
    return "redirect:/locacao/" + id;
  }

  @PostMapping("/{id:\\d+}/encerrar")
  public String encerrar(@PathVariable Long id, RedirectAttributes ra) {
    locacaoService.encerrarContrato(id);
    ra.addFlashAttribute("ok", "Contrato encerrado e estoque liberado.");
    return "redirect:/locacao/" + id;
  }

  @PostMapping("/{id:\\d+}/texto")
  @ResponseBody
  public ResponseEntity<Void> salvarTexto(@PathVariable Long id, @RequestParam String texto) {
    ContratoLocacao contrato = contratoRepo.findById(id).orElseThrow();
    contrato.setTextoContrato(texto);
    contratoRepo.save(contrato);
    return ResponseEntity.ok().build();
  }

  private ContratoLocacao defaultContrato(HttpSession session) {
    ContratoLocacao c = new ContratoLocacao();
    LocalDate ini = LocalDate.now();
    LocalDate fim = LocalDate.now().plusDays(1);
    if (session != null) {
      Object sIni = session.getAttribute(HomeController.SESSION_DASH_INICIO);
      Object sFim = session.getAttribute(HomeController.SESSION_DASH_FIM);
      if (sIni instanceof LocalDate) {
        ini = (LocalDate) sIni;
      }
      if (sFim instanceof LocalDate) {
        fim = (LocalDate) sFim;
      }
    }
    if (fim.isBefore(ini)) {
      fim = ini.plusDays(1);
    }
    c.setDataInicio(ini);
    c.setDataFim(fim);
    c.setPeriodoLocacao(PeriodoLocacao.DIARIA);
    c.setStatusPagamento(StatusPagamento.A_RECEBER);
    String modelo = configService.getContratoModeloOrNull();
    c.setTextoContrato((modelo == null || modelo.isBlank()) ? defaultTextoContrato() : modelo);
    return c;
  }

  private String defaultTextoContrato() {
    String modelo = configService.getContratoModeloOrNull();
    if (modelo != null && !modelo.isBlank()) {
      return modelo;
    }
    return """
        CONTRATO DE LOCAÇÃO DE EQUIPAMENTOS

        1) OBJETO
        O presente contrato tem por objeto a locação dos equipamentos descritos neste documento.

        2) PRAZO
        Vigência de ${DATA_INICIO} até ${DATA_FIM}.

        3) RESPONSABILIDADES
        O LOCATÁRIO se responsabiliza por uso adequado, guarda e devolução dos equipamentos.

        4) VALORES E PAGAMENTO
        Valor total: R$ ${VALOR_TOTAL}. Forma de cobrança: ${PERIODO}. Status: ${STATUS_PAGAMENTO}.

        5) ASSINATURAS
        Assinatura do cliente: ________________________________
        """;
  }

  private String validarCriacao(
      Long clienteId, ContratoLocacao novo, Set<Long> equipamentoIds, Map<Long, Integer> qtdBruto
  ) {
    if (clienteId == null) {
      return "Selecione um cliente.";
    }
    if (novo == null) {
      return "Dados do contrato inválidos.";
    }
    if (novo.getDataInicio() == null || novo.getDataFim() == null) {
      return "Informe início e fim.";
    }
    if (novo.getDataFim().isBefore(novo.getDataInicio())) {
      return "Data fim não pode ser menor que início.";
    }
    if (equipamentoIds == null || equipamentoIds.isEmpty()) {
      return "Selecione ao menos 1 equipamento.";
    }
    Map<Long, Integer> norm = LocacaoService.normalizarQuantidades(equipamentoIds, qtdBruto);
    for (Long id : equipamentoIds) {
      Equipamento e = equipamentoRepo.findById(id).orElse(null);
      if (e == null) {
        return "Equipamento inválido.";
      }
      if (e.getStatus() == EquipamentoStatus.MANUTENCAO) {
        return "Equipamento em manutenção: " + e.getNome();
      }
      int pedido = norm.getOrDefault(id, 1);
      if (pedido > e.getQuantidadeDisponivelSegura()) {
        return "Quantidade acima do disponível para \"" + e.getNome() + "\" (disponível: "
            + e.getQuantidadeDisponivelSegura() + ", solicitado: " + pedido + ").";
      }
    }
    return null;
  }

  private String validarOrcamento(ContratoLocacao novo, Set<Long> equipamentoIds, Map<Long, Integer> qtdBruto) {
    if (novo == null) {
      return "Dados inválidos.";
    }
    if (novo.getDataInicio() == null || novo.getDataFim() == null) {
      return "Informe início e fim.";
    }
    if (novo.getDataFim().isBefore(novo.getDataInicio())) {
      return "Data fim não pode ser menor que início.";
    }
    if (equipamentoIds == null || equipamentoIds.isEmpty()) {
      return "Selecione ao menos 1 equipamento.";
    }
    Map<Long, Integer> norm = LocacaoService.normalizarQuantidades(equipamentoIds, qtdBruto);
    for (Long id : equipamentoIds) {
      Equipamento e = equipamentoRepo.findById(id).orElse(null);
      if (e == null) {
        return "Equipamento inválido.";
      }
      if (e.getStatus() == EquipamentoStatus.MANUTENCAO) {
        return "Equipamento em manutenção: " + e.getNome();
      }
      int pedido = norm.getOrDefault(id, 1);
      if (pedido > e.getQuantidadeDisponivelSegura()) {
        return "Orçamento: quantidade acima do disponível para \"" + e.getNome() + "\" (disponível: "
            + e.getQuantidadeDisponivelSegura() + ", solicitado: " + pedido + ").";
      }
    }
    return null;
  }

  private String validarEdicao(
      Long clienteId, ContratoLocacao form, Set<Long> equipamentoIds, Map<Long, Integer> qtdBruto
  ) {
    if (clienteId == null) {
      return "Selecione um cliente.";
    }
    if (form == null) {
      return "Dados do contrato inválidos.";
    }
    if (form.getDataInicio() == null || form.getDataFim() == null) {
      return "Informe início e fim.";
    }
    if (form.getDataFim().isBefore(form.getDataInicio())) {
      return "Data fim não pode ser menor que início.";
    }
    if (equipamentoIds == null || equipamentoIds.isEmpty()) {
      return "Selecione ao menos 1 equipamento.";
    }
    return validarCriacao(clienteId, form, equipamentoIds, qtdBruto);
  }

  private static Map<Long, Integer> parseQuantidadesEquipamento(HttpServletRequest req, Set<Long> equipamentoIds) {
    Map<Long, Integer> m = new LinkedHashMap<>();
    if (equipamentoIds == null) {
      return m;
    }
    for (Long id : equipamentoIds) {
      String raw = req.getParameter("qtd_" + id);
      int v = 1;
      if (raw != null && !raw.isBlank()) {
        try {
          v = Integer.parseInt(raw.trim());
        } catch (NumberFormatException ignored) {
          v = 1;
        }
      }
      if (v < 1) {
        v = 1;
      }
      m.put(id, v);
    }
    return m;
  }
}

