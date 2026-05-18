package br.com.rslocacao.locadora.web.controller;

import br.com.rslocacao.locadora.domain.ContratoLocacao;
import br.com.rslocacao.locadora.domain.enums.StatusPagamento;
import br.com.rslocacao.locadora.repository.ContratoLocacaoRepository;
import br.com.rslocacao.locadora.repository.OrcamentoRepository;
import br.com.rslocacao.locadora.service.ContratoPdfService;
import java.math.BigDecimal;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;

@Controller
@RequestMapping("/contratos")
public class ContratosController {

  private final ContratoLocacaoRepository contratoRepo;
  private final OrcamentoRepository orcamentoRepo;
  private final ContratoPdfService pdfService;

  public ContratosController(
      ContratoLocacaoRepository contratoRepo,
      OrcamentoRepository orcamentoRepo,
      ContratoPdfService pdfService
  ) {
    this.contratoRepo = contratoRepo;
    this.orcamentoRepo = orcamentoRepo;
    this.pdfService = pdfService;
  }

  @GetMapping
  public String index(Model model) {
    model.addAttribute("contratos", contratoRepo.findAll(Sort.by(Sort.Direction.DESC, "id")));
    model.addAttribute("orcamentos", orcamentoRepo.findAll(Sort.by(Sort.Direction.DESC, "id")));
    return "contratos/index";
  }

  @GetMapping("/contrato/{id}")
  public String detalhe(@PathVariable Long id, Model model) {
    ContratoLocacao c = contratoRepo.findById(id).orElseThrow();
    model.addAttribute("contrato", c);
    return "contratos/detalhe";
  }

  @GetMapping("/contrato/{id}/recibo")
  public ResponseEntity<byte[]> recibo(@PathVariable Long id) {
    ContratoLocacao contrato = contratoRepo.findById(id).orElseThrow();
    try {
      byte[] bytes = pdfService.gerarReciboPdf(contrato);
      HttpHeaders headers = new HttpHeaders();
      headers.setContentType(MediaType.APPLICATION_PDF);
      headers.setContentDisposition(ContentDisposition.inline().filename("recibo_" + id + ".pdf").build());
      return ResponseEntity.ok().headers(headers).body(bytes);
    } catch (IllegalStateException ex) {
      return ResponseEntity.internalServerError()
          .contentType(MediaType.TEXT_PLAIN)
          .body(ContratoPdfService.mensagemUtf8("Erro ao gerar PDF: " + ex.getMessage()));
    }
  }

  @org.springframework.web.bind.annotation.PostMapping("/contrato/{id}/pagar")
  public String pagar(
      @PathVariable Long id,
      @org.springframework.web.bind.annotation.RequestParam(required = false) BigDecimal valorPago,
      org.springframework.web.servlet.mvc.support.RedirectAttributes ra
  ) {
    ContratoLocacao c = contratoRepo.findById(id).orElseThrow();
    c.setStatusPagamento(StatusPagamento.FATURADO);
    c.setValorPago(valorPago);
    c.setDataPagamento(java.time.LocalDate.now());
    contratoRepo.save(c);
    ra.addFlashAttribute("ok", "Pagamento registrado (status FATURADO).");
    return "redirect:/contratos/contrato/" + id;
  }
}
