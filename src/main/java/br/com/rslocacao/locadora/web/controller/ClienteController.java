package br.com.rslocacao.locadora.web.controller;

import br.com.rslocacao.locadora.domain.Cliente;
import br.com.rslocacao.locadora.domain.enums.TipoCliente;
import br.com.rslocacao.locadora.repository.ClienteRepository;
import br.com.rslocacao.locadora.service.DocumentoValidator;
import jakarta.validation.Valid;
import java.util.regex.Pattern;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/clientes")
public class ClienteController {

  private final ClienteRepository repo;

  public ClienteController(ClienteRepository repo) {
    this.repo = repo;
  }

  @GetMapping
  public String listar(@RequestParam(required = false) String q, Model model) {
    model.addAttribute("q", q == null ? "" : q);
    model.addAttribute("itens", (q == null || q.isBlank())
        ? repo.findAll()
        : repo.findByNomeRazaoSocialContainingIgnoreCase(q));
    model.addAttribute("novo", defaultNovo());
    model.addAttribute("tipos", TipoCliente.values());
    return "clientes/index";
  }

  @GetMapping("/edicoes")
  public String selecionarEdicao(@RequestParam(required = false) String q, Model model) {
    model.addAttribute("q", q == null ? "" : q);
    model.addAttribute(
        "itens",
        (q == null || q.isBlank())
            ? repo.findAll()
            : repo.findByNomeRazaoSocialContainingIgnoreCase(q));
    return "clientes/selecionar-edicao";
  }

  @GetMapping("/{id}/editar")
  public String formEdicao(@PathVariable Long id, Model model) {
    model.addAttribute("cliente", repo.findById(id).orElseThrow());
    model.addAttribute("tipos", TipoCliente.values());
    return "clientes/form-edicao";
  }

  @GetMapping("/{id}")
  public String detalhe(@PathVariable Long id, Model model) {
    Cliente c = repo.findById(id).orElseThrow();
    model.addAttribute("cliente", c);
    model.addAttribute("tipos", TipoCliente.values());
    return "clientes/detalhe";
  }

  @GetMapping("/{id}/faceplate")
  public String faceplate(@PathVariable Long id, Model model) {
    Cliente c = repo.findById(id).orElseThrow();
    model.addAttribute("cliente", c);
    return "clientes/faceplate";
  }

  @PostMapping
  public String criar(
      @Valid @ModelAttribute("novo") Cliente novo,
      BindingResult br,
      RedirectAttributes ra,
      Model model
  ) {
    validarDoc(novo, br);
    if (br.hasErrors()) {
      model.addAttribute("q", "");
      model.addAttribute("itens", repo.findAll());
      model.addAttribute("tipos", TipoCliente.values());
      return "clientes/index";
    }
    repo.save(novo);
    ra.addFlashAttribute("ok", "Cliente cadastrado.");
    return "redirect:/clientes";
  }

  @PostMapping("/{id}/excluir")
  public String excluir(@PathVariable Long id, RedirectAttributes ra) {
    repo.deleteById(id);
    ra.addFlashAttribute("ok", "Cliente removido.");
    return "redirect:/clientes";
  }

  private static final Pattern EMAIL_OK = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

  @PostMapping("/{id}/editar")
  public String editar(
      @PathVariable Long id,
      @RequestParam TipoCliente tipo,
      @RequestParam String documento,
      @RequestParam String nomeRazaoSocial,
      @RequestParam String enderecoCompleto,
      @RequestParam String telefone,
      @RequestParam(required = false) String email,
      RedirectAttributes ra
  ) {
    Cliente form = new Cliente();
    form.setTipo(tipo);
    form.setDocumento(documento != null ? documento : "");
    form.setNomeRazaoSocial(nomeRazaoSocial != null ? nomeRazaoSocial.trim() : "");
    form.setEnderecoCompleto(enderecoCompleto != null ? enderecoCompleto.trim() : "");
    form.setTelefone(telefone != null ? telefone.trim() : "");
    if (email != null && !email.isBlank()) {
      String em = email.trim();
      if (!EMAIL_OK.matcher(em).matches()) {
        ra.addFlashAttribute("erro", "E-mail inválido.");
        return "redirect:/clientes/" + id + "/editar";
      }
      form.setEmail(em);
    } else {
      form.setEmail(null);
    }

    BindingResult br = new BeanPropertyBindingResult(form, "cliente");
    validarDoc(form, br);
    if (br.hasErrors()) {
      org.springframework.validation.FieldError fe = br.getFieldError();
      ra.addFlashAttribute("erro", fe != null ? fe.getDefaultMessage() : "Dados inválidos.");
      return "redirect:/clientes/" + id + "/editar";
    }

    Cliente c = repo.findById(id).orElseThrow();
    c.setTipo(form.getTipo());
    c.setDocumento(form.getDocumento());
    c.setNomeRazaoSocial(form.getNomeRazaoSocial());
    c.setEnderecoCompleto(form.getEnderecoCompleto());
    c.setTelefone(form.getTelefone());
    c.setEmail(form.getEmail());
    repo.save(c);

    ra.addFlashAttribute("ok", "Cliente atualizado.");
    return "redirect:/clientes/edicoes";
  }

  private void validarDoc(Cliente cliente, BindingResult br) {
    if (cliente == null) return;
    String doc = DocumentoValidator.digits(cliente.getDocumento());
    if (doc.isBlank()) return;
    boolean ok = switch (cliente.getTipo()) {
      case PF -> DocumentoValidator.isValidCpf(doc);
      case PJ -> DocumentoValidator.isValidCnpj(doc);
    };
    if (!ok) {
      br.rejectValue("documento", "documento.invalido", "Documento inválido (verifique CPF/CNPJ).");
    }
    cliente.setDocumento(doc);
  }

  private Cliente defaultNovo() {
    Cliente c = new Cliente();
    c.setTipo(TipoCliente.PF);
    return c;
  }
}

