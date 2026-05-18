package br.com.rslocacao.locadora.service;

/**
 * OpenHTMLToPDF usa parser XML (TRaX): HTML5 com &lt;meta&gt; aberto ou BOM antes da raiz
 * gera SAXParseException. Normaliza para XHTML bem-formado.
 */
final class PdfHtmlNormalizer {

  private PdfHtmlNormalizer() {}

  static String forOpenHtml(String html) {
    if (html == null) return "";
    String s = html;
    if (s.startsWith("\uFEFF")) {
      s = s.substring(1);
    }
    s = s.stripLeading();
    // Remove declaração XML duplicada se Thymeleaf injetar algo estranho
    while (s.length() > 0 && s.charAt(0) != '<') {
      int cut = s.indexOf('<');
      if (cut < 0) break;
      s = s.substring(cut);
    }
    return s;
  }

  /** Remove caracteres ilegais em XML 1.0 (exceto tab, LF, CR). */
  static String stripInvalidXmlChars(String text) {
    if (text == null || text.isEmpty()) return "";
    StringBuilder sb = new StringBuilder(text.length());
    for (int i = 0; i < text.length(); i++) {
      char c = text.charAt(i);
      if (c == 0x9 || c == 0xA || c == 0xD || (c >= 0x20 && c <= 0xD7FF)
          || (c >= 0xE000 && c <= 0xFFFD)) {
        sb.append(c);
      }
    }
    return sb.toString();
  }
}
