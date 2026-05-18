-- Funções transacionais (estoque / contratos)

CREATE OR REPLACE FUNCTION public.next_codigo_seq(p_user_id UUID, p_field TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq INT;
BEGIN
  IF p_field = 'contrato' THEN
    INSERT INTO user_meta (user_id, contrato_seq)
    VALUES (p_user_id, 1)
    ON CONFLICT (user_id) DO UPDATE
      SET contrato_seq = user_meta.contrato_seq + 1, updated_at = now()
    RETURNING contrato_seq INTO v_seq;
  ELSE
    INSERT INTO user_meta (user_id, orcamento_seq)
    VALUES (p_user_id, 1)
    ON CONFLICT (user_id) DO UPDATE
      SET orcamento_seq = user_meta.orcamento_seq + 1, updated_at = now()
    RETURNING orcamento_seq INTO v_seq;
  END IF;
  RETURN v_seq;
END;
$$;

CREATE OR REPLACE FUNCTION public.criar_orcamento_rpc(
  p_user_id UUID,
  p_cliente_id UUID,
  p_data_inicio TEXT,
  p_data_fim TEXT,
  p_periodo_locacao TEXT,
  p_valor_total NUMERIC,
  p_linhas JSONB,
  p_texto_orcamento TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_seq INT;
  v_codigo TEXT;
  v_nome TEXT;
  v_doc TEXT;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id OR NOT public.is_allowed() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  v_seq := public.next_codigo_seq(p_user_id, 'orcamento');
  v_codigo := lpad(v_seq::text, 3, '0');

  IF p_cliente_id IS NOT NULL THEN
    SELECT nome_razao_social, documento INTO v_nome, v_doc
    FROM clientes WHERE id = p_cliente_id AND user_id = p_user_id;
  END IF;

  INSERT INTO contratos (
    user_id, tipo, cliente_id, cliente_nome, cliente_documento,
    data_inicio, data_fim, periodo_locacao, valor_total, linhas,
    texto_orcamento, numero_sequencial, codigo_documento
  ) VALUES (
    p_user_id, 'ORCAMENTO', p_cliente_id, v_nome, v_doc,
    p_data_inicio, p_data_fim, p_periodo_locacao, p_valor_total, COALESCE(p_linhas, '[]'::jsonb),
    p_texto_orcamento, v_seq, v_codigo
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.criar_contrato_rpc(
  p_user_id UUID,
  p_cliente_id UUID,
  p_data_inicio TEXT,
  p_data_fim TEXT,
  p_periodo_locacao TEXT,
  p_valor_locacao NUMERIC,
  p_taxa_entrega NUMERIC,
  p_status_pagamento TEXT,
  p_linhas JSONB,
  p_texto_contrato TEXT,
  p_data_vencimento_pagamento TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_seq INT;
  v_codigo TEXT;
  v_nome TEXT;
  v_doc TEXT;
  v_total NUMERIC;
  linha JSONB;
  v_equip_id UUID;
  v_qtd INT;
  v_nome_eq TEXT;
  v_disp INT;
  v_est INT;
  v_status TEXT;
  agg RECORD;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id OR NOT public.is_allowed() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  SELECT nome_razao_social, documento INTO v_nome, v_doc
  FROM clientes WHERE id = p_cliente_id AND user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente inválido.';
  END IF;

  v_total := round((COALESCE(p_valor_locacao, 0) + COALESCE(p_taxa_entrega, 0))::numeric, 2);

  FOR agg IN
    SELECT
      (l->>'equipamentoId')::uuid AS equip_id,
      SUM(GREATEST(1, COALESCE((l->>'qtd')::int, 1)))::int AS qtd_total,
      MAX(l->>'nome') AS nome_linha
    FROM jsonb_array_elements(COALESCE(p_linhas, '[]'::jsonb)) AS l
    GROUP BY (l->>'equipamentoId')::uuid
  LOOP
    SELECT quantidade_disponivel, quantidade_estoque, status, nome
    INTO v_disp, v_est, v_status, v_nome_eq
    FROM equipamentos
    WHERE id = agg.equip_id AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Equipamento inválido: %', agg.nome_linha;
    END IF;
    IF v_status = 'MANUTENCAO' THEN
      RAISE EXCEPTION 'Equipamento em manutenção: %', v_nome_eq;
    END IF;
    IF agg.qtd_total > v_disp THEN
      RAISE EXCEPTION 'Quantidade indisponível para "%" (disp.: %, solicitado: %).', v_nome_eq, v_disp, agg.qtd_total;
    END IF;

    UPDATE equipamentos SET
      quantidade_disponivel = GREATEST(0, LEAST(v_est, v_disp - agg.qtd_total)),
      status = CASE
        WHEN GREATEST(0, LEAST(v_est, v_disp - agg.qtd_total)) <= 0 THEN 'LOCADO'
        ELSE 'DISPONIVEL'
      END,
      updated_at = now()
    WHERE id = agg.equip_id;
  END LOOP;

  v_seq := public.next_codigo_seq(p_user_id, 'contrato');
  v_codigo := lpad(v_seq::text, 3, '0');

  INSERT INTO contratos (
    user_id, tipo, cliente_id, cliente_nome, cliente_documento,
    data_inicio, data_fim, periodo_locacao, valor_total, valor_locacao, taxa_entrega,
    status_pagamento, encerrado, linhas, texto_contrato,
    numero_sequencial, codigo_documento, data_vencimento_pagamento
  ) VALUES (
    p_user_id, 'CONTRATO', p_cliente_id, v_nome, v_doc,
    p_data_inicio, p_data_fim, p_periodo_locacao, v_total, p_valor_locacao, p_taxa_entrega,
    p_status_pagamento, false, COALESCE(p_linhas, '[]'::jsonb), p_texto_contrato,
    v_seq, v_codigo, NULLIF(trim(p_data_vencimento_pagamento), '')
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.devolver_estoque_contrato(p_user_id UUID, p_contrato_id UUID, p_skip_if_encerrado BOOLEAN DEFAULT false)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c RECORD;
  agg RECORD;
  v_disp INT;
  v_est INT;
  v_status TEXT;
BEGIN
  SELECT * INTO c FROM contratos WHERE id = p_contrato_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR c.tipo <> 'CONTRATO' THEN
    RETURN;
  END IF;
  IF p_skip_if_encerrado AND c.encerrado THEN
    RETURN;
  END IF;

  FOR agg IN
    SELECT
      (l->>'equipamentoId')::uuid AS equip_id,
      SUM(GREATEST(1, COALESCE((l->>'qtd')::int, 1)))::int AS qtd_total
    FROM jsonb_array_elements(COALESCE(c.linhas, '[]'::jsonb)) AS l
    GROUP BY (l->>'equipamentoId')::uuid
  LOOP
    SELECT quantidade_disponivel, quantidade_estoque, status
    INTO v_disp, v_est, v_status
    FROM equipamentos WHERE id = agg.equip_id AND user_id = p_user_id FOR UPDATE;

    IF NOT FOUND OR v_status = 'MANUTENCAO' THEN
      CONTINUE;
    END IF;

    UPDATE equipamentos SET
      quantidade_disponivel = LEAST(v_est, v_disp + agg.qtd_total),
      status = CASE WHEN LEAST(v_est, v_disp + agg.qtd_total) > 0 THEN 'DISPONIVEL' ELSE 'LOCADO' END,
      updated_at = now()
    WHERE id = agg.equip_id;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.registrar_pagamento_contrato_rpc(
  p_user_id UUID,
  p_contrato_id UUID,
  p_valor_pago NUMERIC,
  p_data_pagamento TEXT,
  p_status_pagamento TEXT,
  p_forma_pagamento TEXT,
  p_observacoes_pagamento TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c RECORD;
  v_vp NUMERIC;
  v_data TEXT;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id OR NOT public.is_allowed() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  SELECT * INTO c FROM contratos WHERE id = p_contrato_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contrato não encontrado.';
  END IF;
  IF c.tipo <> 'CONTRATO' THEN
    RAISE EXCEPTION 'Somente contrato.';
  END IF;

  v_vp := p_valor_pago;
  IF p_status_pagamento = 'FATURADO' AND (v_vp IS NULL OR v_vp = 0) THEN
    v_vp := round(c.valor_total::numeric, 2);
  END IF;

  IF p_status_pagamento <> 'FATURADO' THEN
    UPDATE contratos SET
      valor_pago = v_vp,
      data_pagamento = NULLIF(trim(p_data_pagamento), ''),
      status_pagamento = p_status_pagamento,
      forma_pagamento = p_forma_pagamento,
      observacoes_pagamento = p_observacoes_pagamento,
      updated_at = now()
    WHERE id = p_contrato_id;
    RETURN;
  END IF;

  v_data := COALESCE(NULLIF(trim(p_data_pagamento), ''), to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD'));

  IF NOT c.encerrado THEN
    PERFORM public.devolver_estoque_contrato(p_user_id, p_contrato_id, true);
  END IF;

  UPDATE contratos SET
    valor_pago = v_vp,
    data_pagamento = v_data,
    status_pagamento = 'FATURADO',
    forma_pagamento = p_forma_pagamento,
    observacoes_pagamento = p_observacoes_pagamento,
    encerrado = true,
    data_encerramento = v_data,
    updated_at = now()
  WHERE id = p_contrato_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.excluir_contrato_rpc(p_user_id UUID, p_contrato_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id OR NOT public.is_allowed() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  PERFORM public.devolver_estoque_contrato(p_user_id, p_contrato_id, false);
  DELETE FROM contratos WHERE id = p_contrato_id AND user_id = p_user_id AND tipo = 'CONTRATO';
END;
$$;

GRANT EXECUTE ON FUNCTION public.criar_orcamento_rpc TO authenticated;
GRANT EXECUTE ON FUNCTION public.criar_contrato_rpc TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_pagamento_contrato_rpc TO authenticated;
GRANT EXECUTE ON FUNCTION public.excluir_contrato_rpc TO authenticated;
