-- Cargos nível 2 (junta) — eleições chegam no MVP-B

insert into public.office_types
  (id, code, name, description, min_city_level, min_epoch_ordinal, scope, max_holders)
values
  (
    '01000001-0000-4000-8000-000000000001',
    'presidente_junta',
    'Presidente da Junta',
    'Lidera a junta local. Inicia ações coletivas e reduz pressão no bairro.',
    2,
    2,
    'junta',
    1
  ),
  (
    '01000002-0000-4000-8000-000000000002',
    'vice_junta',
    'Vice-Presidente da Junta',
    'Substitui o presidente se inativo. Gere mensagens oficiais da junta.',
    2,
    2,
    'junta',
    1
  ),
  (
    '01000003-0000-4000-8000-000000000003',
    'tesoureiro_bairro',
    'Tesoureiro de Bairro',
    'Ajusta taxas locais e aprova despesas de operações da junta.',
    2,
    2,
    'junta',
    1
  ),
  (
    '01000004-0000-4000-8000-000000000004',
    'secretario_junta',
    'Secretário de Junta',
    'Gere mensagens e favores com prazo dentro da junta.',
    2,
    2,
    'junta',
    1
  ),
  (
    '01000005-0000-4000-8000-000000000005',
    'guarda_bairro',
    'Guarda-Chefe do Bairro',
    'Reduz risco de descanso em casa e desbloqueia patrulhas reforçadas.',
    2,
    2,
    'junta',
    1
  )
on conflict (code) do update
set
  name = excluded.name,
  description = excluded.description,
  min_city_level = excluded.min_city_level,
  min_epoch_ordinal = excluded.min_epoch_ordinal,
  scope = excluded.scope,
  max_holders = excluded.max_holders;
