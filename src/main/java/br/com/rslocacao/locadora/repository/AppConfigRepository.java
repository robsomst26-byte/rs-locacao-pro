package br.com.rslocacao.locadora.repository;

import br.com.rslocacao.locadora.domain.AppConfig;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppConfigRepository extends JpaRepository<AppConfig, String> {}

