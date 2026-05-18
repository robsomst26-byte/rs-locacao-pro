package br.com.rslocacao.locadora.repository;

import br.com.rslocacao.locadora.domain.Manutencao;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ManutencaoRepository extends JpaRepository<Manutencao, Long> {
  List<Manutencao> findByEquipamentoIdOrderByDataEnvioDesc(Long equipamentoId);
  List<Manutencao> findByDataEnvioBetween(LocalDate inicio, LocalDate fim);
}

