-- Missions catalog: 34 generated missions (law/underworld/neutral)
-- Run: npm run db:missions

insert into public.action_types
  (id, code, name, description, alignment, risk_level, energy_cost, pressure_delta, legal_rep_delta, criminal_rep_delta, duration_minutes)
values
  ('a1000001-0000-4000-8000-000000000001', 'law_patrol_block_lvl1', 'Patrulha de Bairro', 'Presença legal visível reduz tensão local.', 'law', 2, 4, -2, 18, 0, 5),
  ('a1000001-0000-4000-8000-000000000002', 'law_file_complaint_lvl1', 'Registo de Queixas', 'Canaliza conflitos para instâncias formais.', 'law', 1, 3, -1, 12, 0, 0),
  ('a1000001-0000-4000-8000-000000000003', 'law_community_fair_lvl1', 'Feira Comunitária', 'Evento legal que atrai comércio honesto.', 'law', 2, 5, -2, 22, 0, 10),
  ('a1000001-0000-4000-8000-000000000004', 'law_youth_mentor_lvl1', 'Mentoria Juvenil', 'Programa educativo financiado pela junta.', 'law', 2, 6, 0, 25, 0, 15),
  ('a1000001-0000-4000-8000-000000000005', 'law_noise_inspection_lvl1', 'Inspecção de Ruído', 'Fiscalização leve em bares e obras.', 'law', 2, 5, 3, 20, -2, 12),
  ('a1000001-0000-4000-8000-000000000006', 'law_municipal_audit_lvl2', 'Auditoria Municipal', 'Revisão de contas de serviços locais.', 'law', 3, 7, 5, 40, -8, 25),
  ('a1000001-0000-4000-8000-000000000007', 'law_grant_application_lvl2', 'Candidatura a Subsídio', 'Proposta legal para fundos públicos.', 'law', 3, 8, 4, 45, -5, 30),
  ('a1000001-0000-4000-8000-000000000008', 'law_transit_plan_lvl2', 'Plano de Mobilidade', 'Estudo legal para melhorar transportes.', 'law', 2, 7, 2, 35, 0, 20),
  ('a1000001-0000-4000-8000-000000000009', 'law_ethics_workshop_lvl2', 'Oficina de Ética', 'Formação institucional para novos cidadãos.', 'law', 2, 6, -3, 30, 0, 15),
  ('a1000001-0000-4000-8000-000000000010', 'law_court_observer_lvl2', 'Observador Judicial', 'Presença legal em audiências simbólicas.', 'law', 3, 8, 6, 42, -6, 35),
  ('a1000001-0000-4000-8000-000000000011', 'law_city_contract_lvl3', 'Contrato Urbano', 'Grande licitação legal com impacto regional.', 'law', 4, 9, 8, 60, -12, 40),
  ('a1000001-0000-4000-8000-000000000012', 'law_anti_fraud_unit_lvl3', 'Unidade Anti-Fraude', 'Operação legal contra corrupção local.', 'law', 4, 10, 10, 70, -15, 45),
  ('a1000001-0000-4000-8000-000000000013', 'law_public_hearing_lvl3', 'Audiência Pública', 'Debate legal com voz aos cidadãos.', 'law', 3, 8, 5, 50, -5, 30),
  ('a1000001-0000-4000-8000-000000000014', 'law_heritage_guard_lvl3', 'Guarda do Património', 'Protege monumentos e espaços históricos.', 'law', 3, 9, 4, 55, 0, 35),
  ('a1000001-0000-4000-8000-000000000015', 'law_metro_liaison_lvl3', 'Ligação Metropolitana', 'Coordenação legal entre cidades vizinhas.', 'law', 4, 10, 7, 65, -8, 40),
  ('b2000001-0000-4000-8000-000000000001', 'crime_shakedown_lvl1', 'Extorsão Leve', 'Pressão ilegal em comerciantes vulneráveis.', 'underworld', 2, 5, 5, -8, 28, 8),
  ('b2000001-0000-4000-8000-000000000002', 'crime_graffiti_mark_lvl1', 'Marca de Território', 'Sinaliza controlo do submundo no bairro.', 'underworld', 1, 4, 3, -5, 18, 0),
  ('b2000001-0000-4000-8000-000000000003', 'crime_stolen_goods_lvl1', 'Revenda de Contrabando', 'Escoa mercadoria sem rasto fiscal.', 'underworld', 2, 6, 6, -12, 32, 12),
  ('b2000001-0000-4000-8000-000000000004', 'crime_blackmail_note_lvl1', 'Nota de Chantagem', 'Colecta informação para pressionar alvos.', 'underworld', 3, 7, 8, -15, 38, 18),
  ('b2000001-0000-4000-8000-000000000005', 'crime_night_shift_lvl1', 'Turno da Noite', 'Operação discreta em horário de pouca vigilância.', 'underworld', 2, 6, 7, -10, 30, 15),
  ('b2000001-0000-4000-8000-000000000006', 'crime_dock_skim_lvl2', 'Desvio Portuário', 'Pequeno desvio de cargas no cais.', 'underworld', 3, 8, 9, -18, 45, 25),
  ('b2000001-0000-4000-8000-000000000007', 'crime_fake_permits_lvl2', 'Licenças Falsas', 'Venda de documentos ilegais a negócios.', 'underworld', 3, 8, 10, -20, 48, 30),
  ('b2000001-0000-4000-8000-000000000008', 'crime_loan_shark_lvl2', 'Agiotagem Local', 'Crédito ilegal com juros abusivos.', 'underworld', 4, 9, 12, -22, 55, 35),
  ('b2000001-0000-4000-8000-000000000009', 'crime_warehouse_raid_lvl2', 'Invasão de Armazém', 'Roubo coordenado de stock parado.', 'underworld', 4, 9, 14, -25, 58, 40),
  ('b2000001-0000-4000-8000-000000000010', 'crime_bribe_chain_lvl2', 'Cadeia de Subornos', 'Rede ilegal de favores institucionais.', 'underworld', 3, 8, 11, -18, 46, 28),
  ('b2000001-0000-4000-8000-000000000011', 'crime_cartel_summit_lvl3', 'Cimeira do Cartel', 'Reunião ilegal de células criminosas.', 'underworld', 4, 10, 15, -30, 70, 45),
  ('b2000001-0000-4000-8000-000000000012', 'crime_data_broker_lvl3', 'Broker de Dados', 'Venda ilegal de perfis e contactos.', 'underworld', 4, 9, 13, -28, 65, 40),
  ('b2000001-0000-4000-8000-000000000013', 'crime_armored_hit_lvl3', 'Assalto Blindado', 'Operação de alto risco contra transportes.', 'underworld', 5, 11, 18, -35, 80, 50),
  ('b2000001-0000-4000-8000-000000000014', 'crime_ghost_import_lvl3', 'Importação Fantasma', 'Grande esquema de contrabando internacional.', 'underworld', 5, 10, 16, -32, 75, 45),
  ('b2000001-0000-4000-8000-000000000015', 'crime_city_burn_lvl3', 'Incêndio Estratégico', 'Sabotagem ilegal para forçar renegociações.', 'underworld', 5, 11, 20, -40, 85, 55),
  ('c3000001-0000-4000-8000-000000000001', 'dual_scout_route_lvl1', 'Mapear Rotas', 'Inteligência neutra sobre fluxos da cidade.', 'neutral', 1, 3, -1, 5, 5, 0),
  ('c3000001-0000-4000-8000-000000000002', 'dual_broker_deal_lvl2', 'Negócio Híbrido', 'Intermediação entre contactos legais e ilegais.', 'neutral', 3, 7, 4, 12, 18, 20),
  ('c3000001-0000-4000-8000-000000000003', 'dual_smoke_signal_lvl2', 'Sinal de Fumo', 'Comunicação discreta entre facções.', 'neutral', 2, 6, 2, 8, 12, 10),
  ('c3000001-0000-4000-8000-000000000004', 'dual_fence_auction_lvl3', 'Leilão do Vácuo', 'Transacção ambígua com ambos os lados.', 'neutral', 3, 8, 6, 15, 25, 30)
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
