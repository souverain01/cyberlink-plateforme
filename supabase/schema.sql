-- Base en ligne de « Ma boutique » (Supabase).
-- À coller dans Supabase : menu « SQL Editor » > « New query » > « Run ».
-- Le script peut être relancé sans risque après chaque mise à jour de l'application.

-- ============================================================================
-- 1. Une seule table qui contient tous les enregistrements de l'application.
-- ============================================================================
create sequence if not exists public.enregistrements_seq;

create table if not exists public.enregistrements (
  tbl        text        not null,               -- produits, ventes, depenses, realisations…
  cle        text        not null,               -- identifiant de l'enregistrement
  donnees    jsonb,                              -- contenu (vide si supprimé)
  supprime   boolean     not null default false,
  seq        bigint      not null default nextval('public.enregistrements_seq'),
  modifie_le timestamptz not null default now(),
  primary key (tbl, cle)
);
create index if not exists enregistrements_seq_idx on public.enregistrements (seq);

-- Numéro d'ordre à chaque modification : chaque appareil récupère ce qui a changé depuis sa dernière visite.
create or replace function public.enregistrements_maj() returns trigger
language plpgsql as $$
begin
  new.seq := nextval('public.enregistrements_seq');
  new.modifie_le := now();
  return new;
end $$;

drop trigger if exists enregistrements_maj on public.enregistrements;
create trigger enregistrements_maj before insert or update on public.enregistrements
for each row execute function public.enregistrements_maj();

-- ============================================================================
-- 2. Comptes autorisés et leurs droits (gérés depuis l'onglet « Comptes et droits »).
-- ============================================================================
create table if not exists public.membres (
  email text primary key
);
-- Les comptes déjà autorisés avant cette version deviennent administrateurs.
alter table public.membres add column if not exists nom    text    not null default '';
alter table public.membres add column if not exists role   text    not null default 'admin';
alter table public.membres add column if not exists droits text[]  not null default '{}';
alter table public.membres add column if not exists actif  boolean not null default true;
-- Fiche employé reliée au compte (espace membre : techniciens, commerciaux, stagiaires).
alter table public.membres add column if not exists employe text;
alter table public.membres enable row level security;
update public.membres set email = lower(email) where email <> lower(email);

create or replace function public.mon_email() returns text
language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

-- Droits du compte connecté (null si le compte n'est pas autorisé ou est bloqué).
create or replace function public.mes_droits() returns text[]
language sql stable security definer set search_path = public as $$
  select case when m.role = 'admin' then array['admin'] else m.droits end
  from public.membres m
  where lower(m.email) = public.mon_email() and m.actif
$$;

create or replace function public.a_droit(d text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce('admin' = any(public.mes_droits()) or d = any(public.mes_droits()), false)
$$;

create or replace function public.est_membre() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mes_droits() is not null
$$;

drop policy if exists "membres : lire sa fiche" on public.membres;
create policy "membres : lire sa fiche" on public.membres
  for select to authenticated
  using (lower(email) = public.mon_email() or public.a_droit('admin'));

drop policy if exists "membres : gérés par l'administrateur" on public.membres;
create policy "membres : gérés par l'administrateur" on public.membres
  for all to authenticated
  using (public.a_droit('admin')) with check (public.a_droit('admin'));

-- Sécurité : il reste toujours au moins un administrateur actif.
create or replace function public.garder_un_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.membres)
     and not exists (select 1 from public.membres where role = 'admin' and actif) then
    raise exception 'Il doit rester au moins un administrateur actif.';
  end if;
  return null;
end $$;

drop trigger if exists garder_un_admin on public.membres;
create trigger garder_un_admin after update or delete on public.membres
for each statement execute function public.garder_un_admin();

-- ============================================================================
-- 3. Qui peut lire et modifier quoi.
-- ============================================================================
create or replace function public.peut_lire(t text, d jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when t = 'produits' then public.a_droit('vendre') or public.a_droit('produits')
                          or public.a_droit('rapports') or public.a_droit('clients') or public.a_droit('factures')
    -- Prix d'achat : jamais envoyés aux comptes sans ce droit.
    when t = 'couts' then public.a_droit('prixAchat')
    -- Un vendeur ne voit que ses propres ventes.
    when t = 'ventes' then public.a_droit('rapports')
                        or (public.a_droit('vendre') and lower(d ->> 'vendeurEmail') = public.mon_email())
    when t = 'employes' then public.a_droit('personnel') or public.a_droit('clients')
    when t in ('presences', 'paiements', 'taches', 'inscriptions') then public.a_droit('personnel')
    when t = 'depenses' then public.a_droit('depenses')
    -- Facturation : clients et proformas partagés avec l'espace clients.
    when t in ('clients', 'devis') then public.a_droit('clients') or public.a_droit('factures')
    when t = 'factures' then public.a_droit('factures') or public.a_droit('rapports')
    when t in ('clients', 'devis', 'interventions', 'contrats', 'retours', 'demandes', 'projets', 'rendezvous') then public.a_droit('clients')
    when t in ('realisations', 'vitrine') then public.est_membre()
    else public.a_droit('admin')
  end
$$;

create or replace function public.peut_ecrire(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when t = 'produits' then public.a_droit('produits')
    when t = 'couts' then public.a_droit('prixAchat') and public.a_droit('produits')
    when t = 'ventes' then public.a_droit('vendre')
    when t in ('employes', 'presences', 'paiements', 'taches') then public.a_droit('personnel')
    when t = 'depenses' then public.a_droit('depenses')
    when t in ('clients', 'devis') then public.a_droit('clients') or public.a_droit('factures')
    when t = 'factures' then public.a_droit('factures')
    when t in ('clients', 'devis', 'interventions', 'contrats', 'retours', 'demandes', 'projets', 'rendezvous') then public.a_droit('clients')
    when t in ('realisations', 'vitrine') then public.a_droit('vitrine')
    else public.a_droit('admin')
  end
$$;

alter table public.enregistrements enable row level security;

drop policy if exists "membres : tout" on public.enregistrements;
drop policy if exists "comptes : lire selon les droits" on public.enregistrements;
create policy "comptes : lire selon les droits" on public.enregistrements
  for select to authenticated
  using (public.peut_lire(tbl, donnees));

drop policy if exists "comptes : ajouter selon les droits" on public.enregistrements;
create policy "comptes : ajouter selon les droits" on public.enregistrements
  for insert to authenticated
  with check (public.peut_ecrire(tbl));

drop policy if exists "comptes : modifier selon les droits" on public.enregistrements;
create policy "comptes : modifier selon les droits" on public.enregistrements
  for update to authenticated
  using (public.peut_lire(tbl, donnees) or public.peut_ecrire(tbl))
  with check (public.peut_ecrire(tbl));

-- Les visiteurs du site ne voient que la vitrine publiée et les avis publiés
-- (jamais les prix d'achat, ventes, clients, devis, salaires…).
drop policy if exists "public : vitrine" on public.enregistrements;
create policy "public : vitrine" on public.enregistrements
  for select to anon, authenticated
  using (
    not supprime and (
      tbl = 'vitrine'
      or (tbl in ('realisations', 'retours') and coalesce((donnees ->> 'publie')::boolean, false))
    )
  );

-- Les visiteurs peuvent seulement AJOUTER une demande de devis ou un avis (ni lire, ni modifier).
drop policy if exists "public : envoyer une demande" on public.enregistrements;
create policy "public : envoyer une demande" on public.enregistrements
  for insert to anon, authenticated
  with check (
    tbl = 'demandes'
    and not supprime
    and coalesce((donnees ->> 'traitee')::boolean, false) = false
    -- Le lien avec une fiche client n'est posé que par l'espace client (fonction demande_client).
    and not (donnees ? 'clientId')
    and octet_length(donnees::text) < 5000
  );

-- Boutique en ligne : les visiteurs voient les produits publiés, avec le prix de vente
-- et la disponibilité seulement (jamais le stock exact ni le prix d'achat).
create or replace function public.boutique_publique() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.donnees -> 'id',
    'nom', e.donnees -> 'nom',
    'categorie', coalesce(e.donnees -> 'categorie', '""'::jsonb),
    'prixVente', e.donnees -> 'prixVente',
    'image', e.donnees -> 'image',
    'description', coalesce(e.donnees -> 'description', '""'::jsonb),
    'disponible', coalesce((e.donnees ->> 'stock')::numeric, 0) > 0)), '[]'::jsonb)
  from public.enregistrements e
  where e.tbl = 'produits' and not e.supprime
    and coalesce((e.donnees ->> 'enBoutique')::boolean, false)
$$;
revoke all on function public.boutique_publique() from public;
grant execute on function public.boutique_publique() to anon, authenticated;

-- Factures définitives : une fois émise, une facture garde son numéro, son client, ses lignes
-- et ses montants ; elle ne peut plus être supprimée. Seuls les paiements et l'annulation (avec motif) changent.
create or replace function public.proteger_facture() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.tbl = 'factures' and coalesce(old.donnees ->> 'statut', 'Brouillon') <> 'Brouillon' then
    if new.supprime
       or (new.donnees -> 'numero') is distinct from (old.donnees -> 'numero')
       or (new.donnees -> 'clientId') is distinct from (old.donnees -> 'clientId')
       or (new.donnees -> 'date') is distinct from (old.donnees -> 'date')
       or (new.donnees -> 'lignes') is distinct from (old.donnees -> 'lignes')
       or (new.donnees -> 'remise') is distinct from (old.donnees -> 'remise')
       or (old.donnees ->> 'statut' = 'Annulée' and new.donnees ->> 'statut' <> 'Annulée')
       or (new.donnees ->> 'statut') = 'Brouillon' then
      raise exception 'Facture % émise : elle ne peut plus être modifiée ni supprimée (annulez-la).', old.donnees ->> 'numero';
    end if;
  end if;
  return new;
end
$$;
drop trigger if exists proteger_facture on public.enregistrements;
create trigger proteger_facture before update on public.enregistrements
for each row when (old.tbl = 'factures') execute function public.proteger_facture();

create or replace function public.interdire_suppression_facture() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(old.donnees ->> 'statut', 'Brouillon') <> 'Brouillon' then
    raise exception 'Facture % émise : suppression interdite.', old.donnees ->> 'numero';
  end if;
  return old;
end
$$;
drop trigger if exists interdire_suppression_facture on public.enregistrements;
create trigger interdire_suppression_facture before delete on public.enregistrements
for each row when (old.tbl = 'factures') execute function public.interdire_suppression_facture();

-- ============================================================================
-- 3 bis. Espace clients : un client ouvre son espace avec son code personnel.
-- Il ne voit que SES projets, rendez-vous, devis envoyés, maintenances et interventions,
-- sans les notes internes de l'équipe. Il n'a ni compte ni accès direct aux tables.
-- ============================================================================
create or replace function public.code_propre(code text) returns text
language sql immutable as $$
  select upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- Fiche client correspondant au code (aucune si le code est trop court ou inconnu).
create or replace function public.client_du_code(code text) returns public.enregistrements
language sql stable security definer set search_path = public as $$
  select e.* from public.enregistrements e
  where length(public.code_propre(code)) >= 10
    and e.tbl = 'clients' and not e.supprime
    and public.code_propre(e.donnees ->> 'codeAcces') = public.code_propre(code)
  limit 1
$$;
revoke execute on function public.client_du_code(text) from public, anon, authenticated;

create or replace function public.espace_client(code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c public.enregistrements;
begin
  c := public.client_du_code(code);
  if c.cle is null then
    return null;
  end if;
  return jsonb_build_object(
    'client', jsonb_build_object(
      'nom', c.donnees -> 'nom', 'telephone', c.donnees -> 'telephone',
      'email', c.donnees -> 'email', 'adresse', c.donnees -> 'adresse'),
    'projets', coalesce((
      select jsonb_agg(e.donnees - 'note') from public.enregistrements e
      where e.tbl = 'projets' and not e.supprime and e.donnees ->> 'clientId' = c.cle), '[]'::jsonb),
    'rendezvous', coalesce((
      select jsonb_agg(e.donnees - 'note') from public.enregistrements e
      where e.tbl = 'rendezvous' and not e.supprime and e.donnees ->> 'clientId' = c.cle), '[]'::jsonb),
    'devis', coalesce((
      select jsonb_agg(e.donnees) from public.enregistrements e
      where e.tbl = 'devis' and not e.supprime and e.donnees ->> 'clientId' = c.cle
        and coalesce(e.donnees ->> 'statut', '') <> 'Brouillon'), '[]'::jsonb),
    'contrats', coalesce((
      select jsonb_agg(e.donnees - 'note') from public.enregistrements e
      where e.tbl = 'contrats' and not e.supprime and e.donnees ->> 'clientId' = c.cle), '[]'::jsonb),
    'interventions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.donnees -> 'id', 'titre', e.donnees -> 'titre', 'type', e.donnees -> 'type',
        'date', e.donnees -> 'date', 'heure', e.donnees -> 'heure', 'statut', e.donnees -> 'statut',
        'rapport', e.donnees -> 'rapport'))
      from public.enregistrements e
      where e.tbl = 'interventions' and not e.supprime and e.donnees ->> 'clientId' = c.cle), '[]'::jsonb)
  );
end $$;
grant execute on function public.espace_client(text) to anon, authenticated;

-- Demande envoyée depuis l'espace client : liée à la fiche du client, nom et téléphone repris de la fiche.
create or replace function public.demande_client(
  code text, type_demande text, message text, date_souhaitee text, ident bigint, quand text
) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  c public.enregistrements;
begin
  c := public.client_du_code(code);
  if c.cle is null
     or type_demande not in ('devis', 'maintenance', 'service', 'assistance')
     or length(coalesce(message, '')) > 2000
     or coalesce(date_souhaitee, '') !~ '^(\d{4}-\d{2}-\d{2})?$'
     or coalesce(quand, '') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then
    return false;
  end if;
  insert into public.enregistrements (tbl, cle, donnees, supprime)
  values ('demandes', ident::text, jsonb_strip_nulls(jsonb_build_object(
    'id', ident, 'type', type_demande, 'date', quand, 'traitee', false,
    'nom', coalesce(c.donnees ->> 'nom', ''), 'telephone', coalesce(c.donnees ->> 'telephone', ''),
    'email', coalesce(c.donnees ->> 'email', ''), 'message', coalesce(message, ''),
    'dateSouhaitee', nullif(date_souhaitee, ''), 'clientId', (c.donnees -> 'id'))), false)
  on conflict (tbl, cle) do nothing;
  return found;
end $$;
grant execute on function public.demande_client(text, text, text, text, bigint, text) to anon, authenticated;

-- ============================================================================
-- 3 ter. Espace membre : techniciens, commerciaux et stagiaires.
-- Ils s'inscrivent, l'administrateur valide, puis chacun ne voit QUE ses tâches, ses interventions
-- et ses rendez-vous (sans salaires, prix ni données des autres). Tout passe par ces fonctions.
-- ============================================================================

-- Fiche employé du compte connecté (null si pas encore validé ou bloqué).
create or replace function public.mon_employe() returns text
language sql stable security definer set search_path = public as $$
  select nullif(m.employe, '') from public.membres m
  where lower(m.email) = public.mon_email() and m.actif
$$;

-- Inscription : nom, téléphone et poste souhaité, liés au compte connecté.
create or replace function public.demander_inscription(nom text, telephone text, poste text, quand text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  moi text := public.mon_email();
begin
  if moi = '' or length(coalesce(nom, '')) not between 2 and 120 or length(coalesce(telephone, '')) > 40
     or poste not in ('Technicien', 'Commercial', 'Stagiaire', 'Autre')
     or coalesce(quand, '') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then
    return false;
  end if;
  insert into public.enregistrements (tbl, cle, donnees, supprime)
  values ('inscriptions', to_jsonb(moi)::text, jsonb_build_object(
    'email', moi, 'nom', nom, 'telephone', coalesce(telephone, ''), 'poste', poste,
    'date', quand, 'statut', 'En attente'), false)
  on conflict (tbl, cle) do update set donnees = excluded.donnees, supprime = false
    -- Une inscription déjà acceptée ne repasse pas « en attente ».
    where coalesce(public.enregistrements.donnees ->> 'statut', '') <> 'Acceptée';
  return true;
end $$;
revoke execute on function public.demander_inscription(text, text, text, text) from public, anon;
grant execute on function public.demander_inscription(text, text, text, text) to authenticated;

-- Tout ce qui concerne le membre connecté : sa fiche, son inscription, ses tâches et son planning.
create or replace function public.mon_espace() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  moi text := public.mon_email();
  emp text := public.mon_employe();
  fiche jsonb;
begin
  if moi = '' then
    return null;
  end if;
  if emp is null then
    return jsonb_build_object('inscription', (
      select e.donnees from public.enregistrements e
      where e.tbl = 'inscriptions' and e.cle = to_jsonb(moi)::text and not e.supprime));
  end if;
  select e.donnees into fiche from public.enregistrements e
  where e.tbl = 'employes' and e.cle = emp and not e.supprime;
  return jsonb_build_object(
    'membre', jsonb_build_object('nom', fiche -> 'nom', 'poste', fiche -> 'poste', 'telephone', fiche -> 'telephone'),
    'taches', coalesce((
      select jsonb_agg(e.donnees) from public.enregistrements e
      where e.tbl = 'taches' and not e.supprime and e.donnees ->> 'employeId' = emp), '[]'::jsonb),
    'interventions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.donnees -> 'id', 'titre', e.donnees -> 'titre', 'type', e.donnees -> 'type',
        'date', e.donnees -> 'date', 'heure', e.donnees -> 'heure', 'statut', e.donnees -> 'statut',
        'adresse', e.donnees -> 'adresse',
        'client', c.donnees -> 'nom', 'telephoneClient', c.donnees -> 'telephone'))
      from public.enregistrements e
      left join public.enregistrements c on c.tbl = 'clients' and c.cle = e.donnees ->> 'clientId' and not c.supprime
      where e.tbl = 'interventions' and not e.supprime
        and exists (select 1 from jsonb_array_elements_text(coalesce(e.donnees -> 'technicienIds', '[]'::jsonb)) x
                    where x = emp)), '[]'::jsonb),
    'rendezvous', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.donnees -> 'id', 'objet', e.donnees -> 'objet', 'date', e.donnees -> 'date',
        'heure', e.donnees -> 'heure', 'lieu', e.donnees -> 'lieu', 'statut', e.donnees -> 'statut',
        'client', c.donnees -> 'nom', 'telephoneClient', c.donnees -> 'telephone'))
      from public.enregistrements e
      left join public.enregistrements c on c.tbl = 'clients' and c.cle = e.donnees ->> 'clientId' and not c.supprime
      where e.tbl = 'rendezvous' and not e.supprime and e.donnees ->> 'technicienId' = emp), '[]'::jsonb)
  );
end $$;
revoke execute on function public.mon_espace() from public, anon;
grant execute on function public.mon_espace() to authenticated;

-- Le membre fait avancer SA tâche (statut et compte rendu seulement).
create or replace function public.maj_tache(ident bigint, statut text, compte_rendu text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  emp text := public.mon_employe();
begin
  if emp is null or statut not in ('À faire', 'En cours', 'Terminée') or length(coalesce(compte_rendu, '')) > 4000 then
    return false;
  end if;
  update public.enregistrements e
     set donnees = e.donnees || jsonb_build_object('statut', statut, 'compteRendu', coalesce(compte_rendu, ''))
   where e.tbl = 'taches' and e.cle = ident::text and not e.supprime and e.donnees ->> 'employeId' = emp;
  return found;
end $$;
revoke execute on function public.maj_tache(bigint, text, text) from public, anon;
grant execute on function public.maj_tache(bigint, text, text) to authenticated;

-- ============================================================================
-- 4. Contrôles automatiques sur les ventes, le stock et les prix d'achat.
-- ============================================================================

-- Retire (sens = -1) ou remet (sens = +1) en stock les quantités d'une vente.
create or replace function public.bouger_stock(vente jsonb, sens int) returns void
language plpgsql security definer set search_path = public as $$
declare
  l jsonb;
begin
  for l in select * from jsonb_array_elements(coalesce(vente -> 'lignes', '[]'::jsonb)) loop
    update public.enregistrements
       set donnees = jsonb_set(
             donnees, '{stock}',
             to_jsonb(coalesce((donnees ->> 'stock')::numeric, 0) + sens * coalesce((l ->> 'quantite')::numeric, 0)))
     where tbl = 'produits' and cle = (l ->> 'produitId') and not supprime;
  end loop;
end $$;

create or replace function public.controler_enregistrement() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  mon_nom text;
begin
  -- Changements faits par les automatismes ci-dessous (stock, prix d'achat) : pas de nouveau contrôle.
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  -- Prix d'achat envoyé par une ancienne version de l'application : rangé à part dans « couts ».
  if new.tbl = 'produits' and new.donnees ? 'prixAchat' then
    if public.a_droit('prixAchat') or public.mon_email() = '' then
      insert into public.enregistrements (tbl, cle, donnees, supprime)
      values ('couts', new.cle,
              jsonb_build_object('id', new.donnees -> 'id', 'prixAchat', new.donnees -> 'prixAchat'), false)
      on conflict (tbl, cle) do update set donnees = excluded.donnees, supprime = false;
    end if;
    new.donnees := new.donnees - 'prixAchat';
  end if;

  if new.tbl = 'ventes' then
    if tg_op = 'UPDATE' then
      -- Renvoyer une vente identique est permis ; la modifier ou l'annuler demande le droit « annuler ».
      if (new.donnees is distinct from old.donnees or new.supprime <> old.supprime)
         and not public.a_droit('annuler') then
        raise exception 'Annulation ou modification de vente non autorisée pour ce compte.';
      end if;
      if not old.supprime and new.supprime then
        perform public.bouger_stock(old.donnees, 1);   -- annulation : les produits reviennent en stock
      elsif old.supprime and not new.supprime then
        perform public.bouger_stock(new.donnees, -1);
      end if;
    -- Attention : avec « insert … on conflict », ce contrôle d'ajout passe AVANT que Postgres ne voie
    -- que la vente existe déjà. Une vente renvoyée (après une coupure réseau) est traitée comme une modification.
    elsif not exists (select 1 from public.enregistrements e where e.tbl = new.tbl and e.cle = new.cle) then
      if not new.supprime then
        if coalesce((new.donnees ->> 'remise')::numeric, 0) > 0 and not public.a_droit('remise') then
          raise exception 'Remise non autorisée pour ce compte.';
        end if;
        -- La vente est signée par le compte connecté (impossible de vendre au nom d'un autre).
        if public.mon_email() <> '' then
          select coalesce(nullif(nom, ''), split_part(email, '@', 1)) into mon_nom
            from public.membres where lower(email) = public.mon_email();
          new.donnees := new.donnees
            || jsonb_build_object('vendeurEmail', public.mon_email(), 'vendeurNom', coalesce(mon_nom, public.mon_email()));
        end if;
        perform public.bouger_stock(new.donnees, -1);  -- vente : les produits sortent du stock
      end if;
    end if;
  end if;

  return new;
end $$;

drop trigger if exists controler_enregistrement on public.enregistrements;
create trigger controler_enregistrement before insert or update on public.enregistrements
for each row execute function public.controler_enregistrement();

-- Anciennes données : les prix d'achat quittent les fiches produits.
insert into public.enregistrements (tbl, cle, donnees, supprime)
select 'couts', cle, jsonb_build_object('id', donnees -> 'id', 'prixAchat', donnees -> 'prixAchat'), false
from public.enregistrements
where tbl = 'produits' and donnees ? 'prixAchat'
on conflict (tbl, cle) do update set donnees = excluded.donnees, supprime = false;

update public.enregistrements set donnees = donnees - 'prixAchat'
where tbl = 'produits' and donnees ? 'prixAchat';

-- ============================================================================
-- 5. Premier administrateur : remplacez l'adresse puis exécutez cette ligne (une seule fois).
-- ============================================================================
-- insert into public.membres (email, nom, role) values ('votre.email@exemple.com', 'Votre nom', 'admin')
--   on conflict (email) do update set role = 'admin', actif = true;
