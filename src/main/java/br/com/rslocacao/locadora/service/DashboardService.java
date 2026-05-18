package br.com.rslocacao.locadora.service;

import br.com.rslocacao.locadora.domain.CustoMensalRegistro;
import br.com.rslocacao.locadora.domain.Equipamento;
import br.com.rslocacao.locadora.domain.InvestimentoRegistro;
import br.com.rslocacao.locadora.domain.enums.EquipamentoStatus;
import br.com.rslocacao.locadora.domain.enums.StatusPagamento;
import br.com.rslocacao.locadora.repository.ContratoLocacaoRepository;
import br.com.rslocacao.locadora.repository.CustoMensalRegistroRepository;
import br.com.rslocacao.locadora.repository.EquipamentoRepository;
import br.com.rslocacao.locadora.repository.InvestimentoRegistroRepository;
import br.com.rslocacao.locadora.repository.ManutencaoRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;

@Service
public class DashboardService {

  /**
   * Séries mensais dentro do filtro (para gráfico). Valores monetários como {@code double} para o Chart.js.
   */
  public record DashboardFinanceChart(
      List<String> labels,
      List<Double> faturamento,
      List<Double> manutencao,
      List<Double> custosCadastro,
      List<Double> investimentosExtras
  ) {}

  public record DashboardResumo(
      long totalEquipamentos,
      long equipamentosLocados,
      long alertasManutencao,
      BigDecimal totalFaturado,
      /** Compras de equipamentos + investimentos extras no período + ajuste legado. */
      BigDecimal totalInvestimentos,
      /** Custos cadastrados que competem no período + legado. */
      BigDecimal custosFixosMensal,
      BigDecimal custosManutencaoPeriodo,
      BigDecimal patrimonioComprasEquipamentos,
      BigDecimal investimentosExtrasNoPeriodo,
      BigDecimal custosCadastradosNoPeriodo
  ) {}

  private final EquipamentoRepository equipamentoRepository;
  private final ContratoLocacaoRepository contratoLocacaoRepository;
  private final ManutencaoRepository manutencaoRepository;
  private final ConfigService configService;
  private final InvestimentoRegistroRepository investimentoRegistroRepository;
  private final CustoMensalRegistroRepository custoMensalRegistroRepository;

  public DashboardService(
      EquipamentoRepository equipamentoRepository,
      ContratoLocacaoRepository contratoLocacaoRepository,
      ManutencaoRepository manutencaoRepository,
      ConfigService configService,
      InvestimentoRegistroRepository investimentoRegistroRepository,
      CustoMensalRegistroRepository custoMensalRegistroRepository
  ) {
    this.equipamentoRepository = equipamentoRepository;
    this.contratoLocacaoRepository = contratoLocacaoRepository;
    this.manutencaoRepository = manutencaoRepository;
    this.configService = configService;
    this.investimentoRegistroRepository = investimentoRegistroRepository;
    this.custoMensalRegistroRepository = custoMensalRegistroRepository;
  }

  public DashboardResumo resumo(LocalDate inicio, LocalDate fim) {
    var todosEquip = equipamentoRepository.findAll();
    long totalEquip = todosEquip.stream()
        .filter(e -> e.getStatus() != EquipamentoStatus.MANUTENCAO)
        .mapToInt(Equipamento::getQuantidadeEstoqueSegura)
        .sum();
    long locados = todosEquip.stream()
        .filter(e -> e.getStatus() != EquipamentoStatus.MANUTENCAO)
        .mapToInt(e -> Math.max(0, e.getQuantidadeEstoqueSegura() - e.getQuantidadeDisponivelSegura()))
        .sum();
    long alertas = manutencaoRepository.count();

    BigDecimal faturado = contratoLocacaoRepository.findByPeriodo(inicio, fim).stream()
        .filter(c -> c.getStatusPagamento() == StatusPagamento.FATURADO)
        .map(c -> c.getValorTotal() == null ? BigDecimal.ZERO : c.getValorTotal())
        .reduce(BigDecimal.ZERO, BigDecimal::add);

    BigDecimal somaCompras = equipamentoRepository.findAll().stream()
        .map(e -> {
          BigDecimal vc = e.getValorCompra() == null ? BigDecimal.ZERO : e.getValorCompra();
          return vc.multiply(BigDecimal.valueOf(e.getQuantidadeEstoqueSegura()));
        })
        .reduce(BigDecimal.ZERO, BigDecimal::add);

    BigDecimal investPeriodo = somaInvestimentosNoPeriodo(inicio, fim);
    BigDecimal custoPeriodo = somaCustosMensaisNoPeriodo(inicio, fim);
    BigDecimal ajusteLegado = configService.getBigDecimal(ConfigService.KEY_TOTAL_INVESTIMENTOS_AJUSTE);
    BigDecimal custosFixosLegado = configService.getBigDecimal(ConfigService.KEY_CUSTOS_FIXOS_MENSAL);

    BigDecimal totalInvest = somaCompras.add(investPeriodo).add(ajusteLegado);
    BigDecimal custosFixos = custoPeriodo.add(custosFixosLegado);

    BigDecimal custosManut = manutencaoRepository.findByDataEnvioBetween(inicio, fim).stream()
        .map(m -> m.getCusto() == null ? BigDecimal.ZERO : m.getCusto())
        .reduce(BigDecimal.ZERO, BigDecimal::add);

    return new DashboardResumo(
        totalEquip,
        locados,
        alertas,
        faturado,
        totalInvest,
        custosFixos,
        custosManut,
        somaCompras,
        investPeriodo,
        custoPeriodo
    );
  }

  public DashboardFinanceChart financeChart(LocalDate inicio, LocalDate fim) {
    YearMonth ymStart = YearMonth.from(inicio);
    YearMonth ymEnd = YearMonth.from(fim);
    if (ymEnd.isBefore(ymStart)) {
      ymEnd = ymStart;
    }
    DateTimeFormatter labFmt = DateTimeFormatter.ofPattern("MMM/yy", new Locale("pt", "BR"));
    List<String> labels = new ArrayList<>();
    List<Double> fat = new ArrayList<>();
    List<Double> man = new ArrayList<>();
    List<Double> cust = new ArrayList<>();
    List<Double> inv = new ArrayList<>();
    for (YearMonth ym = ymStart; !ym.isAfter(ymEnd); ym = ym.plusMonths(1)) {
      labels.add(capitalizeMonth(ym.format(labFmt)));
      LocalDate ms = ym.atDay(1);
      LocalDate me = ym.atEndOfMonth();
      fat.add(faturamentoNoMes(ms, me, inicio, fim).doubleValue());
      man.add(manutencaoNoMes(ms, me).doubleValue());
      cust.add(custosMensaisNoMes(ms, me).doubleValue());
      inv.add(investimentosNoMes(ms, me).doubleValue());
    }
    return new DashboardFinanceChart(labels, fat, man, cust, inv);
  }

  private static String capitalizeMonth(String s) {
    if (s == null || s.isEmpty()) {
      return s;
    }
    return Character.toUpperCase(s.charAt(0)) + s.substring(1);
  }

  private BigDecimal faturamentoNoMes(LocalDate mesIni, LocalDate mesFim, LocalDate filtroIni, LocalDate filtroFim) {
    return contratoLocacaoRepository.findByPeriodo(filtroIni, filtroFim).stream()
        .filter(c -> c.getStatusPagamento() == StatusPagamento.FATURADO)
        .filter(c -> {
          LocalDate di = c.getDataInicio();
          return di != null && !di.isBefore(mesIni) && !di.isAfter(mesFim);
        })
        .map(c -> c.getValorTotal() == null ? BigDecimal.ZERO : c.getValorTotal())
        .reduce(BigDecimal.ZERO, BigDecimal::add);
  }

  private BigDecimal manutencaoNoMes(LocalDate mesIni, LocalDate mesFim) {
    return manutencaoRepository.findByDataEnvioBetween(mesIni, mesFim).stream()
        .map(m -> m.getCusto() == null ? BigDecimal.ZERO : m.getCusto())
        .reduce(BigDecimal.ZERO, BigDecimal::add);
  }

  private BigDecimal custosMensaisNoMes(LocalDate mesIni, LocalDate mesFim) {
    BigDecimal t = BigDecimal.ZERO;
    for (CustoMensalRegistro c : custoMensalRegistroRepository.findAll()) {
      if (c.getCompetencia() == null) {
        continue;
      }
      BigDecimal v = c.getValorMensal() == null ? BigDecimal.ZERO : c.getValorMensal();
      LocalDate base = c.getCompetencia().withDayOfMonth(1);
      if (Boolean.TRUE.equals(c.getRecorrente())
          && c.getMesesRecorrencia() != null
          && c.getMesesRecorrencia() > 0) {
        for (int m = 0; m < c.getMesesRecorrencia(); m++) {
          LocalDate mes = base.plusMonths(m);
          if (mesSobrepoeFiltro(mes, mesIni, mesFim)) {
            t = t.add(v);
          }
        }
      } else {
        LocalDate d = c.getCompetencia();
        if (d != null && !d.isBefore(mesIni) && !d.isAfter(mesFim)) {
          t = t.add(v);
        }
      }
    }
    return t;
  }

  private BigDecimal investimentosNoMes(LocalDate mesIni, LocalDate mesFim) {
    BigDecimal t = BigDecimal.ZERO;
    for (InvestimentoRegistro inv : investimentoRegistroRepository.findAll()) {
      BigDecimal v = inv.getValor() == null ? BigDecimal.ZERO : inv.getValor();
      LocalDate compOrData = inv.getCompetencia() != null ? inv.getCompetencia() : inv.getDataRegistro();
      if (compOrData == null) {
        continue;
      }
      LocalDate base = compOrData.withDayOfMonth(1);
      if (Boolean.TRUE.equals(inv.getRecorrente())
          && inv.getMesesRecorrencia() != null
          && inv.getMesesRecorrencia() > 0) {
        for (int m = 0; m < inv.getMesesRecorrencia(); m++) {
          LocalDate mes = base.plusMonths(m);
          if (mesSobrepoeFiltro(mes, mesIni, mesFim)) {
            t = t.add(v);
          }
        }
      } else {
        if (!compOrData.isBefore(mesIni) && !compOrData.isAfter(mesFim)) {
          t = t.add(v);
        }
      }
    }
    return t;
  }

  private BigDecimal somaInvestimentosNoPeriodo(LocalDate inicio, LocalDate fim) {
    BigDecimal t = BigDecimal.ZERO;
    for (InvestimentoRegistro inv : investimentoRegistroRepository.findAll()) {
      BigDecimal v = inv.getValor() == null ? BigDecimal.ZERO : inv.getValor();
      LocalDate base =
          (inv.getCompetencia() != null ? inv.getCompetencia() : inv.getDataRegistro()).withDayOfMonth(1);
      if (Boolean.TRUE.equals(inv.getRecorrente())
          && inv.getMesesRecorrencia() != null
          && inv.getMesesRecorrencia() > 0) {
        for (int m = 0; m < inv.getMesesRecorrencia(); m++) {
          LocalDate mes = base.plusMonths(m);
          if (mesSobrepoeFiltro(mes, inicio, fim)) {
            t = t.add(v);
          }
        }
      } else {
        LocalDate d = inv.getCompetencia() != null ? inv.getCompetencia() : inv.getDataRegistro();
        if (d != null && !d.isBefore(inicio) && !d.isAfter(fim)) {
          t = t.add(v);
        }
      }
    }
    return t;
  }

  private BigDecimal somaCustosMensaisNoPeriodo(LocalDate inicio, LocalDate fim) {
    BigDecimal t = BigDecimal.ZERO;
    for (CustoMensalRegistro c : custoMensalRegistroRepository.findAll()) {
      if (c.getCompetencia() == null) {
        continue;
      }
      BigDecimal v = c.getValorMensal() == null ? BigDecimal.ZERO : c.getValorMensal();
      LocalDate base = c.getCompetencia().withDayOfMonth(1);
      if (Boolean.TRUE.equals(c.getRecorrente())
          && c.getMesesRecorrencia() != null
          && c.getMesesRecorrencia() > 0) {
        for (int m = 0; m < c.getMesesRecorrencia(); m++) {
          LocalDate mes = base.plusMonths(m);
          if (mesSobrepoeFiltro(mes, inicio, fim)) {
            t = t.add(v);
          }
        }
      } else {
        LocalDate d = c.getCompetencia();
        if (d != null && !d.isBefore(inicio) && !d.isAfter(fim)) {
          t = t.add(v);
        }
      }
    }
    return t;
  }

  /** O mês inteiro de {@code primeiroDiaMes} intercepta o intervalo [inicio, fim]. */
  private static boolean mesSobrepoeFiltro(LocalDate primeiroDiaMes, LocalDate inicio, LocalDate fim) {
    LocalDate iniMes = primeiroDiaMes.withDayOfMonth(1);
    LocalDate fimMes = primeiroDiaMes.withDayOfMonth(primeiroDiaMes.lengthOfMonth());
    return !fimMes.isBefore(inicio) && !iniMes.isAfter(fim);
  }
}
