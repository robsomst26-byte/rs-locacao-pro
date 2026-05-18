package br.com.rslocacao.locadora.domain;

import br.com.rslocacao.locadora.domain.enums.TipoCliente;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@Entity
@Table(name = "clientes")
public class Cliente {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private TipoCliente tipo;

  @NotBlank
  @Column(nullable = false)
  private String nomeRazaoSocial;

  @NotBlank
  @Column(nullable = false, unique = true)
  private String documento;

  @NotBlank
  @Column(nullable = false)
  private String enderecoCompleto;

  @NotBlank
  @Column(nullable = false)
  private String telefone;

  @Email
  private String email;

  public Long getId() {
    return id;
  }

  public void setId(Long id) {
    this.id = id;
  }

  public TipoCliente getTipo() {
    return tipo;
  }

  public void setTipo(TipoCliente tipo) {
    this.tipo = tipo;
  }

  public String getNomeRazaoSocial() {
    return nomeRazaoSocial;
  }

  public void setNomeRazaoSocial(String nomeRazaoSocial) {
    this.nomeRazaoSocial = nomeRazaoSocial;
  }

  public String getDocumento() {
    return documento;
  }

  public void setDocumento(String documento) {
    this.documento = documento;
  }

  public String getEnderecoCompleto() {
    return enderecoCompleto;
  }

  public void setEnderecoCompleto(String enderecoCompleto) {
    this.enderecoCompleto = enderecoCompleto;
  }

  public String getTelefone() {
    return telefone;
  }

  public void setTelefone(String telefone) {
    this.telefone = telefone;
  }

  public String getEmail() {
    return email;
  }

  public void setEmail(String email) {
    this.email = email;
  }
}

