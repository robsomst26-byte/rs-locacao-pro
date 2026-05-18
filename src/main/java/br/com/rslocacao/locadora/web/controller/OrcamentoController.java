package br.com.rslocacao.locadora.web.controller;

import br.com.rslocacao.locadora.domain.Equipamento;
import br.com.rslocacao.locadora.domain.Orcamento;
import br.com.rslocacao.locadora.domain.enums.EquipamentoStatus;
import br.com.rslocacao.locadora.domain.enums.PeriodoLocacao;
import br.com.rslocacao.locadora.repository.ClienteRepository;
import br.com.rslocacao.locadora.repository.EquipamentoRepository;
import br.com.rslocacao.locadora.repository.OrcamentoRepository;
import br.com.rslocacao.locadora.service.ConfigService;
import br.com.rslocacao.locadora.service.ContratoPdfService;
import br.com.rslocacao.locadora.service.LocacaoService;
import br.com.rslocacao.locadora.service.OrcamentoService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/orcamento")
public class OrcamentoController {

  private final OrcamentoRepository orcamentoRepo;
  private final ClienteRepository clienteRepo;
  private final EquipamentoRepository equipamentoRepo;
  private final OrcamentoService orcamentoService;
  private final ContratoPdfService pdfService;
  private final ConfigService configService;

  public OrcamentoController(
      OrcamentoRepository orcamentoRepo,
      ClienteRepository clienteRepo,
      EquipamentoRepository equipamentoRepo,
      OrcamentoService orcamentoService,
      ContratoPdfService pdfService,
      ConfigService configService
  ) {
    this.orcamentoRepo = orcamentoRepo;
    this.clienteRepo = clienteRepo;
    this.equipamentoRepo = equipamentoRepo;
    this.orcamentoService = orcamentoService;
    this.pdfService = pdfService;
    this.configService = configService;
  }

  /** Evita Whitelabel quando o usuário acessa só /orcamento (sem id). */
  @GetMapping
  public String semIdInformado() {
    return "redirect:/locacao";
  }

  @GetMapping("/{id}")
  public String detalhe(@PathVariable Long id, Model model) {
    Orcamento o = orcamentoRepo.findById(id).orElseThrow();
    model.addAttribute("orcamento", o);
    model.addAttribute("clientes", clienteRepo.findAll());
    model.addAttribute("periodos", PeriodoLocacao.values());
    model.addAttribute("equipamentosCatalogo", catalogoEquipamentos(o));
    model.addAttribute(
        "equipamentoIdsSelecionados",
        o.getEquipamentos().stream().map(e -> e.getId()).collect(Collectors.toSet()));
    return "orcamento/detalhe";
  }

  @PostMapping("/{id}")
  public String salvar(
      @PathVariable Long id,
      @RequestParam(required = false) Long clienteId,
      @RequestParam(required = false) Set<Long> equipamentoIds,
      @RequestParam(required = false) PeriodoLocacao periodoLocacao,
      Orcamento orcamento,
      HttpServletRequest request,
      RedirectAttributes ra,
      Model model
  ) {
    if (equipamentoIds == null) equipamentoIds = new LinkedHashSet<>();
    Map<Long, Integer> qtdMap = parseQuantidadesEquipamento(request, equipamentoIds);
    String erro = validar(orcamento, equipamentoIds, qtdMap);
    if (erro != null) {
      model.addAttribute("erro", erro);
      Orcamento o = orcamentoRepo.findById(id).orElseThrow();
      model.addAttribute("orcamento", o);
      model.addAttribute("clientes", clienteRepo.findAll());
      model.addAttribute("periodos", PeriodoLocacao.values());
      model.addAttribute("equipamentosCatalogo", catalogoEquipamentos(o));
      model.addAttribute(
          "equipamentoIdsSelecionados",
          o.getEquipamentos().stream().map(e -> e.getId()).collect(Collectors.toSet()));
      return "orcamento/detalhe";
    }
    try {
      orcamentoService.atualizar(id, clienteId, periodoLocacao, orcamento, equipamentoIds, qtdMap);
    } catch (IllegalArgumentException ex) {
      model.addAttribute("erro", ex.getMessage());
      Orcamento o = orcamentoRepo.findById(id).orElseThrow();
      model.addAttribute("orcamento", o);
      model.addAttribute("clientes", clienteRepo.findAll());
      model.addAttribute("periodos", PeriodoLocacao.values());
      model.addAttribute("equipamentosCatalogo", catalogoEquipamentos(o));
      model.addAttribute(
          "equipamentoIdsSelecionados",
          o.getEquipamentos().stream().map(e -> e.getId()).collect(Collectors.toSet()));
      return "orcamento/detalhe";
    }
    ra.addFlashAttribute("ok", "Orçamento atualizado.");
    return "redirect:/orcamento/" + id;
  }

  @GetMapping("/{id}/pdf")
  public ResponseEntity<byte[]> pdf(@PathVariable Long id, @RequestParam(required = false) Boolean download) {
    Orcamento o = orcamentoRepo.findByIdForPdf(id).orElseThrow();
    String raw = o.getTextoOrcamento();
    if (raw == null || raw.isBlank()) {
      raw = configService.getOrcamentoModeloOrNull();
    }
    if (raw == null || raw.isBlank()) {
      raw = orcamentoService.textoOrcamentoPadrao();
    }
    String texto = orcamentoService.renderizarTextoOrcamento(o, raw);
    try {
      byte[] bytes = pdfService.gerarOrcamentoPdf(o, texto);
      HttpHeaders headers = new HttpHeaders();
      headers.setContentType(MediaType.APPLICATION_PDF);
      boolean asAttachment = Boolean.TRUE.equals(download);
      headers.setContentDisposition((asAttachment ? ContentDisposition.attachment() : ContentDisposition.inline())
          .filename("orcamento_" + id + ".pdf")
          .build());
      return ResponseEntity.ok().headers(headers).body(bytes);
    } catch (IllegalStateException ex) {
      String body = "Erro ao gerar PDF do orçamento: " + ex.getMessage();
      return ResponseEntity.internalServerError()
          .contentType(MediaType.TEXT_PLAIN)
          .body(ContratoPdfService.mensagemUtf8(body));
    }
  }

  /** Uma linha por id (evita duplicata quando o mesmo equipamento vem do catálogo e do orçamento). */
  private List<Equipamento> catalogoEquipamentos(Orcamento o) {
    LinkedHashMap<Long, Equipamento> porId = new LinkedHashMap<>();
    for (Equipamento e : equipamentoRepo.findAll()) {
      porId.put(e.getId(), e);
    }
    for (Equipamento e : o.getEquipamentos()) {
      porId.put(e.getId(), e);
    }
    return new ArrayList<>(porId.values());
  }

  private String validar(Orcamento form, Set<Long> equipamentoIds, Map<Long, Integer> qtdBruto) {
    if (form == null) {
      return "Dados inválidos.";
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
