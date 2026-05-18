package br.com.rslocacao.locadora.repository;

import br.com.rslocacao.locadora.domain.Orcamento;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrcamentoRepository extends JpaRepository<Orcamento, Long> {

  @Override
  @EntityGraph(attributePaths = {"cliente", "equipamentos"})
  List<Orcamento> findAll(Sort sort);

  @Override
  @EntityGraph(attributePaths = {"cliente", "equipamentos"})
  Optional<Orcamento> findById(Long id);

  @Query("SELECT DISTINCT o FROM Orcamento o LEFT JOIN FETCH o.cliente LEFT JOIN FETCH o.equipamentos WHERE o.id = :id")
  Optional<Orcamento> findByIdForPdf(@Param("id") Long id);

  /** Mesmo critério do financeiro para contratos: data de início dentro do intervalo (inclusive). */
  @EntityGraph(attributePaths = {"cliente", "equipamentos"})
  List<Orcamento> findByDataInicioBetweenOrderByIdDesc(LocalDate inicio, LocalDate fim);
}
