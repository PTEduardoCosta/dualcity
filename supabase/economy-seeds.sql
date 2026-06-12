-- Economy seeds: 6 business types (2 per scale)

insert into public.business_types
  (id, code, name, description, alignment, scale, setup_cost, hourly_profit, risk_pct, min_city_level)
values
  (
    'b1010001-0000-4000-8000-000000000001',
    'small_cafe_lvl1',
    'Cafetaria de Bairro',
    'Negócio legal de pequena escala com fluxo estável de clientes locais.',
    'law',
    'small',
    200,
    8,
    0,
    1
  ),
  (
    'b1010002-0000-4000-8000-000000000002',
    'small_street_lvl1',
    'Banca de Rua',
    'Operação ilegal discreta com margens rápidas e risco moderado.',
    'underworld',
    'small',
    250,
    12,
    15,
    1
  ),
  (
    'b1020001-0000-4000-8000-000000000003',
    'medium_consult_lvl2',
    'Consultoria Municipal',
    'Empresa legal de média escala ligada a contratos públicos.',
    'law',
    'medium',
    800,
    22,
    5,
    2
  ),
  (
    'b1020002-0000-4000-8000-000000000004',
    'medium_lab_lvl2',
    'Laboratório Clandestino',
    'Produção ilegal com lucros altos e vigilância crescente.',
    'underworld',
    'medium',
    900,
    30,
    25,
    2
  ),
  (
    'b1030001-0000-4000-8000-000000000005',
    'large_holding_lvl3',
    'Holding Urbana',
    'Grupo legal com rendimento horário elevado e impostos pesados.',
    'law',
    'large',
    2500,
    55,
    8,
    3
  ),
  (
    'b1030002-0000-4000-8000-000000000006',
    'large_syndicate_lvl3',
    'Sindicato do Submundo',
    'Operação ilegal de grande escala com risco máximo de apreensão.',
    'underworld',
    'large',
    2800,
    70,
    35,
    3
  )
on conflict (code) do update
set
  name = excluded.name,
  description = excluded.description,
  alignment = excluded.alignment,
  scale = excluded.scale,
  setup_cost = excluded.setup_cost,
  hourly_profit = excluded.hourly_profit,
  risk_pct = excluded.risk_pct,
  min_city_level = excluded.min_city_level;
