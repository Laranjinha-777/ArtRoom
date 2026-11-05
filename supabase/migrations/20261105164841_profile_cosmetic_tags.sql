-- Tags novas só de aparência: Co-Founder, Technical-Lead e Art-Director. Como
-- Beta tester, não dão nenhuma permissão, e só uma conta Dev pode dar ou tirar.
-- Espelhado em EDITABLE_TAGS (src/components/ProfileTags.jsx).

alter table public.profiles drop constraint if exists profiles_tags_check;
alter table public.profiles add constraint profiles_tags_check
  check (tags <@ array['beta_tester', 'dev', 'co_founder', 'technical_lead', 'art_director']::text[]);

alter table public.profiles drop constraint if exists profiles_hidden_tags_check;
alter table public.profiles add constraint profiles_hidden_tags_check
  check (hidden_tags <@ array['admin', 'beta_tester', 'dev', 'co_founder', 'technical_lead', 'art_director']::text[]);
