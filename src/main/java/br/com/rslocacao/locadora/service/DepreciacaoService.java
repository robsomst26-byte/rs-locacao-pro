package br.com.rslocacao.locadora.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.stereotype.Service;

@Service
public class DepreciacaoService {

  /**
   * Depreciação linear mensal: (valorCompra / vidaUtilMeses)
   */
  public BigDecimal calcularDepreciacaoMensal(BigDecimal valorCompra, Integer vidaUtilMeses) {
    if (valorCompra == null || vidaUtilMeses == null || vidaUtilMeses <= 0) return BigDecimal.ZERO;
    return valorCompra.divide(new BigDecimal(vidaUtilMeses), 2, RoundingMode.HALF_UP);
  }
}

