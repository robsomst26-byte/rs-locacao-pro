package br.com.rslocacao.locadora.web.controller;

import br.com.rslocacao.locadora.domain.Manutencao;
import br.com.rslocacao.locadora.domain.enums.EquipamentoStatus;
import br.com.rslocacao.locadora.domain.enums.TipoManutencao;
import br.com.rslocacao.locadora.repository.EquipamentoRepository;
import br.com.rslocacao.locadora.repository.ManutencaoRepository;
import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/manutencao")
public class ManutencaoController {

  private final EquipamentoRepository equipamentoRepo;
  private final ManutencaoRepository manutencaoRepo;

  public ManutencaoController(EquipamentoRepository equipamentoRepo, ManutencaoRepository manutencaoRepo) {
    this.equipamentoRepo = equipamentoRepo;
    this.manutencaoRepo = manutencaoRepo;
  }

  @GetMapping("/equipamento/{id}")
  public String tela(@PathVariable Long id, Model model) {
    var equip = equipamentoRepo.findById(id).orElseThrow();
    model.addAttribute("equipamento", equip);
    model.addAttribute("itens", manutencaoRepo.findByEquipamentoIdOrderByDataEnvioDesc(id));

    Manutencao novo = new Manutencao();
    novo.setTipo(TipoManutencao.PREVENTIVA);
    novo.setDataEnvio(LocalDate.now());
    novo.setEquipamento(equip);
    model.addAttribute("novo", novo);
    model.addAttribute("tipos", TipoManutencao.values());
    return "manutencao/equipamento";
  }

  @PostMapping("/equipamento/{id}/enviar")
  public String enviar(
      @PathVariable Long id,
      @Valid @ModelAttribute("novo") Manutencao form,
      BindingResult br,
      RedirectAttributes ra,
      Model model
  ) {
    var equip = equipamentoRepo.findById(id).orElseThrow();
    if (br.hasErrors()) {
      model.addAttribute("equipamento", equip);
      model.addAttribute("itens", manutencaoRepo.findByEquipamentoIdOrderByDataEnvioDesc(id));
      model.addAttribute("tipos", TipoManutencao.values());
      return "manutencao/equipamento";
    }
    form.setEquipamento(equip);
    if (form.getDataEnvio() == null) form.setDataEnvio(LocalDate.now());
    manutencaoRepo.save(form);

    equip.setStatus(EquipamentoStatus.MANUTENCAO);
    equipamentoRepo.save(equip);

    ra.addFlashAttribute("ok", "Equipamento enviado para manutenção.");
    return "redirect:/manutencao/equipamento/" + id;
  }

  @PostMapping("/{manutId}/retornar")
  public String retornar(@PathVariable Long manutId, RedirectAttributes ra) {
    Manutencao m = manutencaoRepo.findById(manutId).orElseThrow();
    if (m.getDataRetorno() == null) m.setDataRetorno(LocalDate.now());
    manutencaoRepo.save(m);

    var equip = m.getEquipamento();
    equip.setStatus(EquipamentoStatus.DISPONIVEL);
    equipamentoRepo.save(equip);

    ra.addFlashAttribute("ok", "Retorno registrado e equipamento liberado.");
    return "redirect:/manutencao/equipamento/" + equip.getId();
  }
}

