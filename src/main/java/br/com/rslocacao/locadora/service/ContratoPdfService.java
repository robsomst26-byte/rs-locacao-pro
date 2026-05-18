package br.com.rslocacao.locadora.service;

import br.com.rslocacao.locadora.domain.ContratoLocacao;
import br.com.rslocacao.locadora.domain.Orcamento;
import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import org.springframework.stereotype.Service;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;

@Service
public class ContratoPdfService {

  private final TemplateEngine templateEngine;
  private final ConfigService configService;
  private static final DateTimeFormatter BR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
  private static final DateTimeFormatter BR_DT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

  public ContratoPdfService(TemplateEngine templateEngine, ConfigService configService) {
    this.templateEngine = templateEngine;
    this.configService = configService;
  }

  public static boolean isPdf(byte[] bytes) {
    return bytes != null
        && bytes.length > 5
        && bytes[0] == '%'
        && bytes[1] == 'P'
        && bytes[2] == 'D'
        && bytes[3] == 'F';
  }

  public byte[] gerarContratoPdf(ContratoLocacao contrato) {
    Context ctx = new Context();
    ctx.setVariable("contrato", contrato);
    ctx.setVariable("textoRenderizado", renderizarTextoContrato(contrato));
    ctx.setVariable("geradoEm", LocalDateTime.now().format(BR_DT));

    String html = PdfHtmlNormalizer.forOpenHtml(templateEngine.process("contratos/contrato_pdf", ctx));
    return renderPdf(html);
  }

  public byte[] gerarReciboPdf(ContratoLocacao contrato) {
    Context ctx = new Context();
    ctx.setVariable("contrato", contrato);
    ctx.setVariable("textoRenderizado", renderizarTextoContrato(contrato));
    ctx.setVariable("geradoEm", LocalDateTime.now().format(BR_DT));

    String html = PdfHtmlNormalizer.forOpenHtml(templateEngine.process("contratos/recibo_pdf", ctx));
    return renderPdf(html);
  }

  public byte[] gerarOrcamentoPdf(Orcamento orcamento, String textoRenderizado) {
    Context ctx = new Context();
    ctx.setVariable("orcamento", orcamento);
    ctx.setVariable(
        "textoRenderizado",
        PdfHtmlNormalizer.stripInvalidXmlChars(textoRenderizado != null ? textoRenderizado : ""));
    ctx.setVariable("geradoEm", LocalDateTime.now().format(BR_DT));

    String html = PdfHtmlNormalizer.forOpenHtml(templateEngine.process("contratos/orcamento_pdf", ctx));
    return renderPdf(html);
  }

  private byte[] renderPdf(String html) {
    try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
      PdfRendererBuilder builder = new PdfRendererBuilder();
      builder.withHtmlContent(html, null);
      builder.toStream(out);
      builder.useFastMode();
      builder.run();
      byte[] pdf = out.toByteArray();
      if (!isPdf(pdf)) {
        throw new IllegalStateException("Saída não é PDF válido.");
      }
      return pdf;
    } catch (Exception e) {
      throw new IllegalStateException(e.getMessage() == null ? "Falha ao gerar PDF" : e.getMessage(), e);
    }
  }

  private String renderizarTextoContrato(ContratoLocacao contrato) {
    if (contrato == null) {
      return "";
    }
    String base = contrato.getTextoContrato();
    if (base == null || base.isBlank()) {
      base = configService.getContratoModeloOrNull();
    }
    if (base == null || base.isBlank()) {
      base = textoContratoPadraoLocal();
    }

    String dataInicio = contrato.getDataInicio() == null ? "" : contrato.getDataInicio().format(BR_DATE);
    String dataFim = contrato.getDataFim() == null ? "" : contrato.getDataFim().format(BR_DATE);
    String valorTotal = contrato.getValorTotal() == null ? "" : contrato.getValorTotal().toPlainString();
    String status = contrato.getStatusPagamento() == null ? "" : contrato.getStatusPagamento().name();
    String periodo = contrato.getPeriodoLocacao() == null ? "" : contrato.getPeriodoLocacao().name();

    return PdfHtmlNormalizer.stripInvalidXmlChars(
        base
            .replace("${DATA_INICIO}", dataInicio)
            .replace("${DATA_FIM}", dataFim)
            .replace("${VALOR_TOTAL}", valorTotal)
            .replace("${STATUS_PAGAMENTO}", status)
            .replace("${PERIODO}", periodo));
  }

  /** Mesmo texto padrão usado em {@code LocacaoController} quando não há modelo salvo. */
  private static String textoContratoPadraoLocal() {
    return """
        CONTRATO DE LOCAÇÃO DE EQUIPAMENTOS

        1) OBJETO
        O presente contrato tem por objeto a locação dos equipamentos descritos neste documento.

        2) PRAZO
        Vigência de ${DATA_INICIO} até ${DATA_FIM}.

        3) RESPONSABILIDADES
        O LOCATÁRIO se responsabiliza por uso adequado, guarda e devolução dos equipamentos.

        4) VALORES E PAGAMENTO
        Valor total: R$ ${VALOR_TOTAL}. Forma de cobrança: ${PERIODO}. Status: ${STATUS_PAGAMENTO}.

        5) ASSINATURAS
        Assinatura do cliente: ________________________________
        """;
  }

  /** Mensagem curta em UTF-8 (útil se o controller devolver texto em erro). */
  public static byte[] mensagemUtf8(String msg) {
    return (msg == null ? "Erro" : msg).getBytes(StandardCharsets.UTF_8);
  }
}
