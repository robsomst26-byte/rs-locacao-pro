package br.com.rslocacao.locadora.repository;

import br.com.rslocacao.locadora.domain.Equipamento;
import br.com.rslocacao.locadora.domain.enums.EquipamentoStatus;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface EquipamentoRepository extends JpaRepository<Equipamento, Long> {
  List<Equipamento> findByStatus(EquipamentoStatus status);

  List<Equipamento> findByNomeContainingIgnoreCase(String nome);

  List<Equipamento> findByNomeContainingIgnoreCaseOrderByIdDesc(String nome, Pageable pageable);

  List<Equipamento> findTop10ByOrderByIdDesc();

  @Query("select e from Equipamento e where e.quantidadeDisponivel > 0 and e.status <> 'MANUTENCAO' order by e.id desc")
  List<Equipamento> findAlugaveis();
}

