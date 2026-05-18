package br.com.rslocacao.locadora.web.controller;

import br.com.rslocacao.locadora.service.ConfigService;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/configuracoes")
public class ConfiguracoesController {

  private final ConfigService config;

  public ConfiguracoesController(ConfigService config) {
    this.config = config;
  }

  @GetMapping
  public String tela(Model model) {
    model.addAttribute("modeloContrato", config.getContratoModeloOrNull());
    model.addAttribute("modeloOrcamento", config.getOrcamentoModeloOrNull());
    return "configuracoes/index";
  }

  @PostMapping("/contrato")
  public String salvarContrato(@RequestParam String texto, RedirectAttributes ra) {
    config.setContratoModelo(texto);
    ra.addFlashAttribute("ok", "Modelo do contrato atualizado.");
    return "redirect:/configuracoes";
  }

  @PostMapping("/orcamento")
  public String salvarOrcamento(@RequestParam String texto, RedirectAttributes ra) {
    config.setOrcamentoModelo(texto);
    ra.addFlashAttribute("ok", "Modelo do orçamento atualizado.");
    return "redirect:/configuracoes";
  }
}
