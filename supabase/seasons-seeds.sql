-- Temporada 1: Chegada à Cidade (21 dias = 6 épocas de 3 dias + 3 dias countdown)
-- Reaplicável: mantém starts_at se a temporada já estiver ativa.

insert into public.seasons
  (id, code, name, tagline, duration_days, epoch_length_days, countdown_days, starts_at, ends_at, is_active)
values
  (
    'a1b2c3d4-e5f6-4789-a012-3456789abcde',
    'arrival_s1',
    'Chegada à Cidade',
    'Seis capítulos para aprender a sobreviver, escolher e influenciar.',
    21,
    3,
    3,
    date_trunc('day', timezone('utc', now())),
    date_trunc('day', timezone('utc', now())) + interval '21 days',
    true
  )
on conflict (code) do update
set
  name = excluded.name,
  tagline = excluded.tagline,
  duration_days = excluded.duration_days,
  epoch_length_days = excluded.epoch_length_days,
  countdown_days = excluded.countdown_days,
  ends_at = public.seasons.starts_at + (excluded.duration_days || ' days')::interval,
  is_active = excluded.is_active
where public.seasons.is_active = false;

update public.seasons
set is_active = false
where code <> 'arrival_s1' and is_active = true;

update public.seasons
set is_active = true
where code = 'arrival_s1';

insert into public.epochs
  (id, season_id, ordinal, code, name, theme_title, theme_subtitle, narrator_intro, teaches, dilemma_teaser, day_offset, duration_days)
values
  (
    'e1000001-0000-4000-8000-000000000001',
    'a1b2c3d4-e5f6-4789-a012-3456789abcde',
    1,
    'neighborhood',
    'O Bairro',
    'Quem és nesta rua?',
    'Exploração, energia e primeiras escolhas.',
    'Acabaste de chegar. A cidade não te conhece — mas já te observa.',
    'Energia, ações rápidas, mapa do bairro',
    'Em breve: ouves um barulho na travessa. Intervens?',
    0,
    3
  ),
  (
    'e1000002-0000-4000-8000-000000000002',
    'a1b2c3d4-e5f6-4789-a012-3456789abcde',
    2,
    'survival',
    'Sobrevivência',
    'A cidade custa caro',
    'Créditos, descanso com risco e primeiras tentações.',
    'O aluguer vence amanhã. Honestidade paga pouco — mas cobra caro.',
    'Créditos, descanso ativo, escolha de carreira',
    'Em breve: oferta de trabalho na sombra.',
    3,
    3
  ),
  (
    'e1000003-0000-4000-8000-000000000003',
    'a1b2c3d4-e5f6-4789-a012-3456789abcde',
    3,
    'alliances',
    'Alianças',
    'Ninguém sobe sozinho',
    'Reputação, operações com duração e mensagens com prazo.',
    'Um contacto manda-te mensagem. Ignorar também é uma resposta.',
    'Reputação legal/criminal, missões com timer, mensagens',
    'Em breve: pedido de favor com prazo de 10 minutos.',
    6,
    3
  ),
  (
    'e1000004-0000-4000-8000-000000000004',
    'a1b2c3d4-e5f6-4789-a012-3456789abcde',
    4,
    'market',
    'O Mercado',
    'Dinheiro fala mais alto',
    'Negócios pequenos e moralidade urbana.',
    'O mercado abre portas — e cobra comissão em cada uma.',
    'Economia local, negócios, moralidade da cidade',
    'Em breve: inspector sugere taxa de proteção.',
    9,
    3
  ),
  (
    'e1000005-0000-4000-8000-000000000005',
    'a1b2c3d4-e5f6-4789-a012-3456789abcde',
    5,
    'power',
    'Poder',
    'A cidade já te conhece',
    'Cargos, missões especiais e dilemas coletivos.',
    'Já não és estranho. Agora competes por influência real.',
    'Cargos, missões especiais, impacto coletivo',
    'Em breve: escândalo ou campanha — escolhe o teu lado.',
    12,
    3
  ),
  (
    'e1000006-0000-4000-8000-000000000006',
    'a1b2c3d4-e5f6-4789-a012-3456789abcde',
    6,
    'legacy',
    'Legado',
    'O que ficas na história?',
    'Alianças finais, confrontos e fecho da ronda.',
    'A ronda termina. O que transferes para a próxima?',
    'Vitória, legado, títulos da temporada',
    'Em breve: trai a aliança ou manténs a palavra?',
    15,
    3
  )
on conflict (season_id, code) do update
set
  ordinal = excluded.ordinal,
  name = excluded.name,
  theme_title = excluded.theme_title,
  theme_subtitle = excluded.theme_subtitle,
  narrator_intro = excluded.narrator_intro,
  teaches = excluded.teaches,
  dilemma_teaser = excluded.dilemma_teaser,
  day_offset = excluded.day_offset,
  duration_days = excluded.duration_days;
