package br.com.rslocacao.locadora.service;



import br.com.rslocacao.locadora.domain.Cliente;

import br.com.rslocacao.locadora.domain.Equipamento;

import br.com.rslocacao.locadora.domain.Orcamento;

import br.com.rslocacao.locadora.domain.enums.EquipamentoStatus;

import br.com.rslocacao.locadora.domain.enums.PeriodoLocacao;

import br.com.rslocacao.locadora.repository.ClienteRepository;

import br.com.rslocacao.locadora.repository.EquipamentoRepository;

import br.com.rslocacao.locadora.repository.OrcamentoRepository;

import jakarta.transaction.Transactional;

import java.math.BigDecimal;

import java.time.LocalDateTime;

import java.time.format.DateTimeFormatter;

import java.util.HashSet;

import java.util.Map;

import java.util.Set;

import org.springframework.stereotype.Service;



@Service

public class OrcamentoService {



  private static final DateTimeFormatter BR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");



  private final OrcamentoRepository orcamentoRepo;

  private final EquipamentoRepository equipamentoRepo;

  private final ClienteRepository clienteRepo;

  private final ConfigService configService;



  public OrcamentoService(

      OrcamentoRepository orcamentoRepo,

      EquipamentoRepository equipamentoRepo,

      ClienteRepository clienteRepo,

      ConfigService configService

  ) {

    this.orcamentoRepo = orcamentoRepo;

    this.equipamentoRepo = equipamentoRepo;

    this.clienteRepo = clienteRepo;

    this.configService = configService;

  }



  private void validarQuantidadesOrcamento(Set<Long> equipamentoIds, Map<Long, Integer> qtdBruto) {

    if (equipamentoIds == null || equipamentoIds.isEmpty()) {

      return;

    }

    Map<Long, Integer> q = LocacaoService.normalizarQuantidades(equipamentoIds, qtdBruto);

    for (Long id : equipamentoIds) {

      Equipamento e = equipamentoRepo.findById(id).orElseThrow();

      if (e.getStatus() == EquipamentoStatus.MANUTENCAO) {

        throw new IllegalArgumentException("Equipamento em manutenção: " + e.getNome());

      }

      int pedido = q.getOrDefault(id, 1);

      if (pedido > e.getQuantidadeDisponivelSegura()) {

        throw new IllegalArgumentException(

            "Orçamento: quantidade acima do disponível para \"" + e.getNome() + "\" (disponível: "

                + e.getQuantidadeDisponivelSegura() + ", solicitado: " + pedido + ").");

      }

    }

  }



  @Transactional

  public Orcamento criar(

      Long clienteId,

      LocalDateTime criadoEm,

      PeriodoLocacao periodo,

      Orcamento dados,

      Set<Long> equipamentoIds,

      Map<Long, Integer> quantidades

  ) {

    validarQuantidadesOrcamento(equipamentoIds, quantidades);

    Map<Long, Integer> q = LocacaoService.normalizarQuantidades(equipamentoIds, quantidades);

    Orcamento o = new Orcamento();

    o.setDataInicio(dados.getDataInicio());

    o.setDataFim(dados.getDataFim());

    o.setPeriodoLocacao(periodo != null ? periodo : PeriodoLocacao.DIARIA);

    o.setValorTotal(dados.getValorTotal() != null ? dados.getValorTotal() : BigDecimal.ZERO);

    o.setCriadoEm(criadoEm != null ? criadoEm : LocalDateTime.now());

    if (clienteId != null) {

      Cliente c = clienteRepo.findById(clienteId).orElse(null);

      o.setCliente(c);

    }

    o.setEquipamentos(new HashSet<>(equipamentoRepo.findAllById(equipamentoIds)));

    o.setQuantidadePorEquipamentoId(q);

    String modelo = configService.getOrcamentoModeloOrNull();

    String raw = (modelo == null || modelo.isBlank()) ? textoOrcamentoPadrao() : modelo;

    o.setTextoOrcamento(raw);

    return orcamentoRepo.save(o);

  }



  @Transactional

  public void excluir(Long id) {

    Orcamento o = orcamentoRepo.findById(id).orElseThrow();

    o.getQuantidadePorEquipamentoId().clear();

    o.getEquipamentos().clear();

    orcamentoRepo.delete(o);

  }



  @Transactional

  public Orcamento atualizar(

      Long id,

      Long clienteId,

      PeriodoLocacao periodo,

      Orcamento form,

      Set<Long> equipamentoIds,

      Map<Long, Integer> quantidades

  ) {

    validarQuantidadesOrcamento(equipamentoIds, quantidades);

    Map<Long, Integer> q = LocacaoService.normalizarQuantidades(equipamentoIds, quantidades);

    Orcamento o = orcamentoRepo.findById(id).orElseThrow();

    o.setDataInicio(form.getDataInicio());

    o.setDataFim(form.getDataFim());

    if (periodo != null) {

      o.setPeriodoLocacao(periodo);

    }

    o.setValorTotal(form.getValorTotal());

    o.setTextoOrcamento(form.getTextoOrcamento());

    if (clienteId != null) {

      o.setCliente(clienteRepo.findById(clienteId).orElse(null));

    } else {

      o.setCliente(null);

    }

    o.setEquipamentos(new HashSet<>(equipamentoRepo.findAllById(equipamentoIds)));

    o.setQuantidadePorEquipamentoId(q);

    return orcamentoRepo.save(o);

  }



  public String renderizarTextoOrcamento(Orcamento o, String base) {

    if (base == null) {

      return "";

    }

    String clienteNome = o.getCliente() != null ? o.getCliente().getNomeRazaoSocial() : "—";

    String doc = o.getCliente() != null ? o.getCliente().getDocumento() : "—";

    String di = o.getDataInicio() == null ? "" : o.getDataInicio().format(BR_DATE);

    String df = o.getDataFim() == null ? "" : o.getDataFim().format(BR_DATE);

    String vt = o.getValorTotal() == null ? "" : o.getValorTotal().toPlainString();

    String per = o.getPeriodoLocacao() == null ? "" : o.getPeriodoLocacao().name();

    return PdfHtmlNormalizer.stripInvalidXmlChars(

        base

            .replace("${CLIENTE}", clienteNome)

            .replace("${DOCUMENTO}", doc)

            .replace("${DATA_INICIO}", di)

            .replace("${DATA_FIM}", df)

            .replace("${VALOR_TOTAL}", vt)

            .replace("${PERIODO}", per)

            .replace("${ORCAMENTO_ID}", o.getId() == null ? "" : String.valueOf(o.getId())));

  }



  public String textoOrcamentoPadrao() {

    return """

        ORÇAMENTO DE LOCAÇÃO (SEM VALOR CONTRATUAL)



        Orçamento nº ${ORCAMENTO_ID}

        Cliente: ${CLIENTE} — Doc: ${DOCUMENTO}

        Período sugerido: ${DATA_INICIO} a ${DATA_FIM}

        Forma de cobrança: ${PERIODO}

        Valor estimado: R$ ${VALOR_TOTAL}



        Observações:

        - Este documento não constitui contrato.

        - Valores e disponibilidade sujeitos à confirmação na formalização.

        """;

  }

}

