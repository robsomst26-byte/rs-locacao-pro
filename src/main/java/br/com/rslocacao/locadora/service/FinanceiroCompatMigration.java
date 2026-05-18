package br.com.rslocacao.locadora.service;

import br.com.rslocacao.locadora.domain.CustoMensalRegistro;
import br.com.rslocacao.locadora.domain.InvestimentoRegistro;
import br.com.rslocacao.locadora.repository.CustoMensalRegistroRepository;
import br.com.rslocacao.locadora.repository.InvestimentoRegistroRepository;
import java.time.LocalDate;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Preenche competência nula (dados criados antes do campo existir). */
@Component
@Order(20)
public class FinanceiroCompatMigration implements ApplicationRunner {

  private final InvestimentoRegistroRepository investimentoRepo;
  private final CustoMensalRegistroRepository custoRepo;

  public FinanceiroCompatMigration(
      InvestimentoRegistroRepository investimentoRepo,
      CustoMensalRegistroRepository custoRepo
  ) {
    this.investimentoRepo = investimentoRepo;
    this.custoRepo = custoRepo;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    for (InvestimentoRegistro i : investimentoRepo.findAll()) {
      boolean dirty = false;
      if (i.getCompetencia() == null && i.getDataRegistro() != null) {
        i.setCompetencia(i.getDataRegistro());
        dirty = true;
      }
      if (i.getRecorrente() == null) {
        i.setRecorrente(false);
        dirty = true;
      }
      if (dirty) {
        investimentoRepo.save(i);
      }
    }
    LocalDate hojeMes = LocalDate.now().withDayOfMonth(1);
    for (CustoMensalRegistro c : custoRepo.findAll()) {
      boolean dirty = false;
      if (c.getCompetencia() == null) {
        c.setCompetencia(hojeMes);
        dirty = true;
      }
      if (c.getRecorrente() == null) {
        c.setRecorrente(false);
        dirty = true;
      }
      if (dirty) {
        custoRepo.save(c);
      }
    }
  }
}
