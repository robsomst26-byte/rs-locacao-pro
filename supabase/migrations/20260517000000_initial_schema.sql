-- RS Locação Pro — schema Supabase (migração Firebase → Postgres)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Whitelist de usuários autorizados (equivalente a allowedUids no Firestore)
CREATE TABLE public.allowed_uids (
  user_id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Metadados por usuário (sequências, ping de acesso)
CREATE TABLE public.user_meta (
  user_id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  contrato_seq INT NOT NULL DEFAULT 0,
  orcamento_seq INT NOT NULL DEFAULT 0,
  access_ping_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Configuração do app
CREATE TABLE public.app_config (
  user_id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  modelo_contrato TEXT,
  modelo_orcamento TEXT,
  invest_ajuste_legado NUMERIC,
  custos_fixos_legado NUMERIC,
  percentual_taxa_entrega NUMERIC,
  pix_chave TEXT,
  pix_nome_recebedor TEXT,
  pix_cidade TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'PF',
  nome_razao_social TEXT NOT NULL DEFAULT '',
  documento TEXT NOT NULL DEFAULT '',
  telefone TEXT NOT NULL DEFAULT '',
  email TEXT,
  cep TEXT,
  logradouro TEXT,
  numero TEXT,
  complemento TEXT,
  bairro TEXT,
  cidade TEXT,
  uf TEXT,
  endereco_completo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_clientes_user_nome ON public.clientes (user_id, nome_razao_social);

CREATE TABLE public.equipamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  nome TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'DISPONIVEL',
  valor_compra NUMERIC NOT NULL DEFAULT 0,
  vida_util_meses INT NOT NULL DEFAULT 1,
  quantidade_estoque INT NOT NULL DEFAULT 1,
  quantidade_disponivel INT NOT NULL DEFAULT 1,
  preco_diaria NUMERIC,
  preco_semana NUMERIC,
  preco_quinzena NUMERIC,
  preco_mensal NUMERIC,
  data_aquisicao TEXT NOT NULL DEFAULT '',
  foto_url TEXT,
  foto_storage_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_equipamentos_user_nome ON public.equipamentos (user_id, nome);

CREATE TABLE public.contratos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'CONTRATO',
  cliente_id UUID REFERENCES public.clientes (id) ON DELETE SET NULL,
  cliente_nome TEXT,
  cliente_documento TEXT,
  data_inicio TEXT NOT NULL DEFAULT '',
  data_fim TEXT NOT NULL DEFAULT '',
  periodo_locacao TEXT NOT NULL DEFAULT 'DIARIA',
  valor_total NUMERIC NOT NULL DEFAULT 0,
  status_pagamento TEXT DEFAULT 'A_RECEBER',
  encerrado BOOLEAN NOT NULL DEFAULT false,
  data_encerramento TEXT,
  texto_contrato TEXT,
  texto_orcamento TEXT,
  valor_pago NUMERIC,
  data_pagamento TEXT,
  forma_pagamento TEXT,
  observacoes_pagamento TEXT,
  linhas JSONB NOT NULL DEFAULT '[]'::jsonb,
  numero_sequencial INT,
  codigo_documento TEXT,
  valor_locacao NUMERIC,
  taxa_entrega NUMERIC,
  entrega_observacao TEXT,
  entrega_foto_url TEXT,
  entrega_assinatura_data_url TEXT,
  ultima_renovacao JSONB,
  data_vencimento_pagamento TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_contratos_user_criado ON public.contratos (user_id, criado_em DESC);

CREATE TABLE public.investimentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  descricao TEXT NOT NULL DEFAULT '',
  data_registro TEXT NOT NULL DEFAULT '',
  competencia TEXT,
  recorrente BOOLEAN NOT NULL DEFAULT false,
  meses_recorrencia INT,
  valor NUMERIC NOT NULL DEFAULT 0,
  categoria TEXT,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_investimentos_user_data ON public.investimentos (user_id, data_registro DESC);

CREATE TABLE public.custos_mensais (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  descricao TEXT NOT NULL DEFAULT '',
  competencia TEXT NOT NULL DEFAULT '',
  recorrente BOOLEAN NOT NULL DEFAULT false,
  meses_recorrencia INT,
  valor_mensal NUMERIC NOT NULL DEFAULT 0,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_custos_user_comp ON public.custos_mensais (user_id, competencia DESC);

CREATE TABLE public.manutencoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  equipamento_id UUID NOT NULL REFERENCES public.equipamentos (id) ON DELETE CASCADE,
  data_envio TEXT NOT NULL DEFAULT '',
  data_retorno TEXT,
  tipo TEXT NOT NULL DEFAULT 'PREVENTIVA',
  descricao TEXT NOT NULL DEFAULT '',
  custo NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_manut_user_equip ON public.manutencoes (user_id, equipamento_id, data_envio DESC);

-- Libera admin@gmail.com automaticamente ao cadastrar
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email = 'admin@gmail.com' THEN
    INSERT INTO public.allowed_uids (user_id) VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  INSERT INTO public.user_meta (user_id) VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- RLS
ALTER TABLE public.allowed_uids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contratos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investimentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custos_mensais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manutencoes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_allowed()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.allowed_uids WHERE user_id = auth.uid()
  );
$$;

CREATE POLICY allowed_uids_select ON public.allowed_uids
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY user_meta_all ON public.user_meta
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_allowed())
  WITH CHECK (user_id = auth.uid() AND public.is_allowed());

CREATE POLICY app_config_all ON public.app_config
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_allowed())
  WITH CHECK (user_id = auth.uid() AND public.is_allowed());

CREATE POLICY clientes_all ON public.clientes
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_allowed())
  WITH CHECK (user_id = auth.uid() AND public.is_allowed());

CREATE POLICY equipamentos_all ON public.equipamentos
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_allowed())
  WITH CHECK (user_id = auth.uid() AND public.is_allowed());

CREATE POLICY contratos_all ON public.contratos
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_allowed())
  WITH CHECK (user_id = auth.uid() AND public.is_allowed());

CREATE POLICY investimentos_all ON public.investimentos
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_allowed())
  WITH CHECK (user_id = auth.uid() AND public.is_allowed());

CREATE POLICY custos_all ON public.custos_mensais
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_allowed())
  WITH CHECK (user_id = auth.uid() AND public.is_allowed());

CREATE POLICY manutencoes_all ON public.manutencoes
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_allowed())
  WITH CHECK (user_id = auth.uid() AND public.is_allowed());

-- Storage
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'user-uploads',
  'user-uploads',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/octet-stream']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY storage_user_uploads_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'user-uploads' AND public.is_allowed());

CREATE POLICY storage_user_uploads_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'user-uploads'
    AND public.is_allowed()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY storage_user_uploads_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'user-uploads' AND public.is_allowed() AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY storage_user_uploads_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'user-uploads' AND public.is_allowed() AND (storage.foldername(name))[1] = auth.uid()::text);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.clientes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.equipamentos;
ALTER PUBLICATION supabase_realtime ADD TABLE public.contratos;
ALTER PUBLICATION supabase_realtime ADD TABLE public.investimentos;
ALTER PUBLICATION supabase_realtime ADD TABLE public.custos_mensais;
ALTER PUBLICATION supabase_realtime ADD TABLE public.manutencoes;
