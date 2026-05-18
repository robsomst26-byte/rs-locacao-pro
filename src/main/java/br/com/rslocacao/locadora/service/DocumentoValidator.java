package br.com.rslocacao.locadora.service;

public final class DocumentoValidator {
  private DocumentoValidator() {}

  public static String digits(String s) {
    if (s == null) return "";
    return s.replaceAll("\\D", "");
  }

  public static boolean isValidCpf(String cpfRaw) {
    String cpf = digits(cpfRaw);
    if (cpf.length() != 11) return false;
    if (cpf.chars().distinct().count() == 1) return false;

    int d1 = calcMod11(cpf, 9, 10);
    int d2 = calcMod11(cpf, 10, 11);
    return cpf.charAt(9) == (char) ('0' + d1) && cpf.charAt(10) == (char) ('0' + d2);
  }

  public static boolean isValidCnpj(String cnpjRaw) {
    String cnpj = digits(cnpjRaw);
    if (cnpj.length() != 14) return false;
    if (cnpj.chars().distinct().count() == 1) return false;

    int d1 = calcCnpjDigit(cnpj, 12);
    int d2 = calcCnpjDigit(cnpj, 13);
    return cnpj.charAt(12) == (char) ('0' + d1) && cnpj.charAt(13) == (char) ('0' + d2);
  }

  private static int calcMod11(String num, int len, int weightStart) {
    int sum = 0;
    int w = weightStart;
    for (int i = 0; i < len; i++) {
      sum += (num.charAt(i) - '0') * w--;
    }
    int mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  }

  private static int calcCnpjDigit(String cnpj, int len) {
    int[] weights = (len == 12)
        ? new int[]{5,4,3,2,9,8,7,6,5,4,3,2}
        : new int[]{6,5,4,3,2,9,8,7,6,5,4,3,2};
    int sum = 0;
    for (int i = 0; i < len; i++) {
      sum += (cnpj.charAt(i) - '0') * weights[i];
    }
    int mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  }
}

