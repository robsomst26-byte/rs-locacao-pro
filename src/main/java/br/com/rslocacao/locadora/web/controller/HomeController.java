package br.com.rslocacao.locadora.web.controller;

import br.com.rslocacao.locadora.service.DashboardService;
import jakarta.servlet.http.HttpSession;
import java.time.LocalDate;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
public class HomeController {

  /** Sessão: último período filtrado no dashboard (Locação / orçamento reutiliza). */
  public static final String SESSION_DASH_INICIO = "dash.periodo.inicio";
  public static final String SESSION_DASH_FIM = "dash.periodo.fim";

  private final DashboardService dashboardService;

  public HomeController(DashboardService dashboardService) {
    this.dashboardService = dashboardService;
  }

  @GetMapping("/")
  public String home(
      @RequestParam(required = false) String inicio,
      @RequestParam(required = false) String fim,
      HttpSession session,
      Model model
  ) {
    LocalDate fimDt = (fim == null || fim.isBlank()) ? LocalDate.now() : LocalDate.parse(fim);
    LocalDate iniDt = (inicio == null || inicio.isBlank()) ? fimDt.minusDays(30) : LocalDate.parse(inicio);

    session.setAttribute(SESSION_DASH_INICIO, iniDt);
    session.setAttribute(SESSION_DASH_FIM, fimDt);

    model.addAttribute("inicio", iniDt);
    model.addAttribute("fim", fimDt);
    model.addAttribute("resumo", dashboardService.resumo(iniDt, fimDt));
    model.addAttribute("financeChart", dashboardService.financeChart(iniDt, fimDt));
    return "home/index";
  }
}

