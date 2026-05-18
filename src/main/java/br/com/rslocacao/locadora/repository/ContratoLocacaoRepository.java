package br.com.rslocacao.locadora.repository;

import br.com.rslocacao.locadora.domain.ContratoLocacao;
import br.com.rslocacao.locadora.domain.enums.StatusPagamento;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ContratoLocacaoRepository extends JpaRepository<ContratoLocacao, Long> {
  List<ContratoLocacao> findByStatusPagamento(StatusPagamento statusPagamento);

  @Override
  @EntityGraph(attributePaths = {"cliente", "equipamentos"})
  List<ContratoLocacao> findAll();

  @Override
  @EntityGraph(attributePaths = {"cliente", "equipamentos"})
  List<ContratoLocacao> findAll(Sort sort);

  @Override
  @EntityGraph(attributePaths = {"cliente", "equipamentos"})
  Optional<ContratoLocacao> findById(Long id);

  @Query("""
      select c from ContratoLocacao c
      where c.dataInicio >= :inicio and c.dataInicio <= :fim
      """)
  @EntityGraph(attributePaths = {"cliente", "equipamentos"})
  List<ContratoLocacao> findByPeriodo(@Param("inicio") LocalDate inicio, @Param("fim") LocalDate fim);
}

