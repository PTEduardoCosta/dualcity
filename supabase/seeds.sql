-- Duality Seeds
-- Executa no editor SQL do Supabase depois dos scripts schema.sql e onboarding.sql.

-- Cidades base (ids fixos para permitir reaplicação)
insert into public.cities (id, name, level, morality, population_active, economy_index)
values
  ('6b8a1e7d-0320-4d2e-94e4-9e62b1af650a', 'Lisboa — Cidade Piloto', 2, 58, 320, 1450.75),
  ('f3b64a26-5e44-4b28-9f1f-3164a83428d7', 'Porto — Linha Costeira', 1, 47, 210, 980.40),
  ('3c4f2ea1-90c1-4c0d-bfcb-0d34b5c9a9a2', 'Madrid — Centro Ibérico', 3, 62, 410, 2104.20)
on conflict (id) do update
set
  name = excluded.name,
  level = excluded.level,
  morality = excluded.morality,
  population_active = excluded.population_active,
  economy_index = excluded.economy_index;

-- Ações legais e ilegais (códigos únicos)
insert into public.action_types
  (id, code, name, description, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes)
values
  ('9a1b1201-d53f-4d06-8d83-ff6b0cc5550e', 'civic_outreach_lvl1', 'Campanha Cívica Local', 'Organiza eventos comunitários para elevar a moralidade do bairro.', 'law', 2, 6, -3, 25, 0, 15),
  ('c3b0c0f7-2a62-4d4e-af41-4ecb4c446a19', 'public_tender_lvl2', 'Concorrer a Contrato Público', 'Entregar proposta para serviços municipais de média escala.', 'law', 3, 8, 4, 45, -5, 30),
  ('f7c31c9c-ec63-4dfd-aea0-71c5b0728984', 'street_racket_lvl1', 'Cobrança de Proteção', 'Recolher taxas em bairros com pouca vigilância.', 'underworld', 2, 7, 6, -10, 35, 20),
  ('4a2f2d0b-7a35-4c6b-a9de-b3c5f5dbe1d2', 'cyber_heist_lvl3', 'Roubo Cibernético Regional', 'Infiltrar sistemas financeiros para desviar fundos discretamente.', 'underworld', 4, 9, 12, -20, 65, 45),
  ('dc4bd942-6fa4-4d05-8963-932e7f6f21a0', 'dual_smuggling_lvl2', 'Operação de Contrabando Mista', 'Coordena rede híbrida que envolve contactos legais e ilegais.', 'neutral', 3, 8, 5, 10, 20, 30),
  ('a8e4f901-2b3c-4d5e-8f7a-1b2c3d4e5f60', 'quick_intel_lvl1', 'Passeio de Reconhecimento', 'Recolhe informação local sem expor a rede. Conclusão imediata.', 'neutral', 1, 3, -1, 5, 5, 0)
on conflict (code) do update
set
  name = excluded.name,
  description = excluded.description,
  alignment = excluded.alignment,
  risk_level = excluded.risk_level,
  energy_cost = excluded.energy_cost,
  pressure_delta = excluded.pressure_delta,
  legal_rep_delta = excluded.legal_rep_delta,
  criminal_rep_delta = excluded.criminal_rep_delta,
  duration_minutes = excluded.duration_minutes;

-- Eventos globais de teste
insert into public.events
  (id, city_id, scope, title, description, morality_impact, economy_impact, starts_at, ends_at)
values
  (
    'f6a3a4a5-68a2-4a17-86ce-2cd5e0b69b11',
    '6b8a1e7d-0320-4d2e-94e4-9e62b1af650a',
    'city',
    'Festival de Ética Urbana',
    'Uma semana de debates e iniciativas legais aumenta a moralidade e incentiva negócios honestos.',
    8,
    120.5,
    timezone('utc', now()),
    timezone('utc', now()) + interval '7 days'
  ),
  (
    '5126c9db-9a87-4d5c-a55f-ef65a0d7f897',
    'f3b64a26-5e44-4b28-9f1f-3164a83428d7',
    'district',
    'Bloqueio Portuário',
    'Uma operação criminosa interrompe o porto e redistribui riqueza para o mercado negro.',
    -12,
    -180.25,
    timezone('utc', now()),
    timezone('utc', now()) + interval '3 days'
  )
on conflict (id) do update
set
  city_id = excluded.city_id,
  scope = excluded.scope,
  title = excluded.title,
  description = excluded.description,
  morality_impact = excluded.morality_impact,
  economy_impact = excluded.economy_impact,
  starts_at = excluded.starts_at,
  ends_at = excluded.ends_at;

