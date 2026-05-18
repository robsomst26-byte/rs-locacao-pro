package br.com.rslocacao.locadora.repository;

import br.com.rslocacao.locadora.domain.Cliente;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClienteRepository extends JpaRepository<Cliente, Long> {
  Optional<Cliente> findByDocumento(String documento);
  List<Cliente> findByNomeRazaoSocialContainingIgnoreCase(String nomeRazaoSocial);
}

