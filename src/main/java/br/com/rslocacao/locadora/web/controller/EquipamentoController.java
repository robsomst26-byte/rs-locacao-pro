package br.com.rslocacao.locadora.web.controller;

import br.com.rslocacao.locadora.domain.Equipamento;
import br.com.rslocacao.locadora.domain.enums.EquipamentoStatus;
import br.com.rslocacao.locadora.repository.EquipamentoRepository;
import br.com.rslocacao.locadora.service.FotoStorageService;
import br.com.rslocacao.locadora.service.LocacaoService;
import jakarta.validation.Valid;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/estoque")
public class EquipamentoController {

  private final EquipamentoRepository repo;
  private final FotoStorageService fotos;

  public EquipamentoController(EquipamentoRepository repo, FotoStorageService fotos) {
    this.repo = repo;
    this.fotos = fotos;
  }

  @GetMapping
  public String listar(@RequestParam(required = false) String q, Model model) {
    List<Equipamento> todos = repo.findAll();
    model.addAttribute("q", q == null ? "" : q);
    List<Equipamento> itens =
        (q == null || q.isBlank())
            ? repo.findTop10ByOrderByIdDesc()
            : repo.findByNomeContainingIgnoreCaseOrderByIdDesc(q.trim(), PageRequest.of(0, 10));
    model.addAttribute("itens", itens);
    model.addAttribute("novo", defaultNovo());
    model.addAttribute("statusList", EquipamentoStatus.values());

    long total = todos.stream().mapToInt(Equipamento::getQuantidadeEstoqueSegura).sum();
    long disponiveis = todos.stream()
        .filter(e -> e.getStatus() != EquipamentoStatus.MANUTENCAO)
        .mapToInt(Equipamento::getQuantidadeDisponivelSegura)
        .sum();
    long locados = todos.stream()
        .filter(e -> e.getStatus() != EquipamentoStatus.MANUTENCAO)
        .mapToInt(e -> Math.max(0, e.getQuantidadeEstoqueSegura() - e.getQuantidadeDisponivelSegura()))
        .sum();
    long manutencao = todos.stream()
        .filter(e -> e.getStatus() == EquipamentoStatus.MANUTENCAO)
        .mapToInt(Equipamento::getQuantidadeEstoqueSegura)
        .sum();
    model.addAttribute("kpiTotal", total);
    model.addAttribute("kpiDisponiveis", disponiveis);
    model.addAttribute("kpiLocados", locados);
    model.addAttribute("kpiManutencao", manutencao);
    return "estoque/index";
  }

  /** Lista para escolher equipamento a editar (busca + links para o formulário). Path fixo evita conflito com /{id}. */
  @GetMapping("/edicoes")
  public String selecionarEdicao(@RequestParam(required = false) String q, Model model) {
    model.addAttribute("q", q == null ? "" : q);
    model.addAttribute(
        "itens",
        (q == null || q.isBlank()) ? repo.findAll() : repo.findByNomeContainingIgnoreCase(q));
    return "estoque/selecionar-edicao";
  }

  @GetMapping("/{id}/editar")
  public String formEdicao(@PathVariable Long id, Model model) {
    model.addAttribute("e", repo.findById(id).orElseThrow());
    model.addAttribute("statusList", EquipamentoStatus.values());
    return "estoque/form-edicao";
  }

  @GetMapping("/{id}/faceplate")
  public String faceplate(@PathVariable Long id, Model model) {
    Equipamento e = repo.findById(id).orElseThrow();
    model.addAttribute("equipamento", e);
    return "estoque/faceplate";
  }

  @PostMapping
  public String criar(
      @Valid @ModelAttribute("novo") Equipamento novo,
      BindingResult br,
      @RequestParam(required = false) MultipartFile foto,
      RedirectAttributes ra,
      Model model
  ) throws IOException {
    if (br.hasErrors()) {
      model.addAttribute("q", "");
      model.addAttribute("itens", repo.findTop10ByOrderByIdDesc());
      model.addAttribute("statusList", EquipamentoStatus.values());
      return "estoque/index";
    }
    if (novo.getQuantidadeEstoque() == null || novo.getQuantidadeEstoque() < 1) {
      novo.setQuantidadeEstoque(1);
    }
    novo.setQuantidadeDisponivel(novo.getQuantidadeEstoque());
    String nomeArquivo = fotos.salvar(foto);
    if (nomeArquivo != null) novo.setFotoPath(nomeArquivo);
    repo.save(novo);
    ra.addFlashAttribute("ok", "Equipamento cadastrado.");
    return "redirect:/estoque";
  }

  @PostMapping("/{id}/status")
  public String atualizarStatus(@PathVariable Long id, @RequestParam EquipamentoStatus status) {
    Equipamento e = repo.findById(id).orElseThrow();
    e.setStatus(status);
    repo.save(e);
    return "redirect:/estoque";
  }

  @PostMapping("/{id}/editar")
  public String editar(
      @PathVariable Long id,
      @RequestParam String nome,
      @RequestParam BigDecimal valorCompra,
      @RequestParam Integer vidaUtilMeses,
      @RequestParam Integer quantidadeEstoque,
      @RequestParam(required = false) BigDecimal precoDiaria,
      @RequestParam(required = false) BigDecimal precoSemana,
      @RequestParam(required = false) BigDecimal precoQuinzena,
      @RequestParam(required = false) BigDecimal precoMensal,
      @RequestParam LocalDate dataAquisicao,
      @RequestParam EquipamentoStatus status,
      @RequestParam(required = false) MultipartFile foto,
      RedirectAttributes ra
  ) throws IOException {
    Equipamento e = repo.findById(id).orElseThrow();
    if (nome == null || nome.isBlank()) {
      ra.addFlashAttribute("erro", "Informe o nome do equipamento.");
      return "redirect:/estoque/" + id + "/editar";
    }
    if (vidaUtilMeses == null || vidaUtilMeses < 1) {
      ra.addFlashAttribute("erro", "Vida útil inválida.");
      return "redirect:/estoque/" + id + "/editar";
    }
    int ne = quantidadeEstoque == null || quantidadeEstoque < 1 ? 1 : quantidadeEstoque;
    int oldE = e.getQuantidadeEstoqueSegura();
    int oldD = e.getQuantidadeDisponivelSegura();
    int deltaE = ne - oldE;
    int novaDisp = oldD + deltaE;
    if (novaDisp > ne) {
      novaDisp = ne;
    }
    if (novaDisp < 0) {
      novaDisp = 0;
    }

    e.setNome(nome.trim());
    e.setValorCompra(valorCompra);
    e.setVidaUtilMeses(vidaUtilMeses);
    e.setQuantidadeEstoque(ne);
    e.setQuantidadeDisponivel(novaDisp);
    e.setPrecoDiaria(precoDiaria);
    e.setPrecoSemana(precoSemana);
    e.setPrecoQuinzena(precoQuinzena);
    e.setPrecoMensal(precoMensal);
    e.setDataAquisicao(dataAquisicao);
    e.setStatus(status);
    if (status != EquipamentoStatus.MANUTENCAO) {
      LocacaoService.ajustarStatusPorDisponibilidade(e);
    }

    String nomeArquivo = fotos.salvar(foto);
    if (nomeArquivo != null) {
      e.setFotoPath(nomeArquivo);
    }

    repo.save(e);
    ra.addFlashAttribute("ok", "Equipamento atualizado.");
    return "redirect:/estoque/edicoes";
  }

  @PostMapping("/{id}/excluir")
  public String excluir(@PathVariable Long id, RedirectAttributes ra) {
    repo.deleteById(id);
    ra.addFlashAttribute("ok", "Equipamento removido.");
    return "redirect:/estoque";
  }

  private Equipamento defaultNovo() {
    Equipamento e = new Equipamento();
    e.setDataAquisicao(LocalDate.now());
    e.setStatus(EquipamentoStatus.DISPONIVEL);
    e.setQuantidadeEstoque(1);
    e.setQuantidadeDisponivel(1);
    return e;
  }
}

