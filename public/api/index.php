<?php
/*
 * Point d'entrée de l'API : l'application envoie ici toutes ses demandes (POST, JSON).
 *   ?action=google | connexion | inscription | deconnexion   comptes et sessions
 *   ?action=table                                   lire / enregistrer (enregistrements, membres)
 *   ?action=rpc                                     espace client, espace membre, boutique publique
 */
declare(strict_types=1);

// Jamais de message d'erreur PHP affiché au visiteur (il dévoilerait des chemins et du code) :
// les erreurs vont dans le journal du serveur.
ini_set('display_errors', '0');
ini_set('log_errors', '1');

require __DIR__ . '/noyau.php';
require __DIR__ . '/envois.php';
require __DIR__ . '/google.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
header('Referrer-Policy: no-referrer');

/** Taille maximale d'une demande (photos de produits et signatures comprises). */
const TAILLE_MAX = 12 * 1024 * 1024;

try {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        throw new ErreurApi(405, 'Méthode non autorisée.', 'requete');
    }
    $brut = file_get_contents('php://input', false, null, 0, TAILLE_MAX + 1) ?: '{}';
    if (strlen($brut) > TAILLE_MAX) {
        throw new ErreurApi(413, 'Envoi trop volumineux.', 'requete');
    }
    $corps = json_decode($brut, false, 512, JSON_BIGINT_AS_STRING);
    if (!$corps instanceof stdClass) {
        throw new ErreurApi(400, 'Demande illisible.', 'requete');
    }
    $donnees = match ($_GET['action'] ?? '') {
        'google' => connexion_google($corps),
        'connexion' => connexion($corps),
        'inscription' => inscription($corps),
        'deconnexion' => deconnexion(),
        'table' => table($corps),
        'rpc' => rpc((string) ($corps->nom ?? ''), $corps->args ?? new stdClass()),
        // Identifiant client Google : public par nature (il figure dans la page de connexion).
        // « installation » : aucun administrateur encore, le premier compte créé le deviendra.
        'etat' => [
            'ok' => true,
            'base' => (bool) bd(),
            'google' => google_client_id(),
            'installation' => !req("SELECT 1 FROM membres WHERE role = 'admin' AND actif = 1")->fetchColumn(),
            // Envois automatiques réglés (l'écran adapte ses explications).
            'email' => email_actif(),
            'whatsapp' => whatsapp_actif(),
        ],
        default => throw new ErreurApi(404, 'Action inconnue.', 'requete'),
    };
    echo json_encode(['data' => $donnees], JSON_SORTIE);
    // E-mails de confirmation : après la réponse, pour ne pas faire attendre l'écran.
    if (!empty($GLOBALS['emails_en_attente']) || !empty($GLOBALS['whatsapp_en_attente']) || !empty($GLOBALS['apres_reponse'])) {
        ignore_user_abort(true);
        if (function_exists('fastcgi_finish_request')) {
            fastcgi_finish_request();
        } else {
            flush();
        }
        envoyer_messages_en_attente();
    }
} catch (ErreurApi $e) {
    annuler_transaction();
    http_response_code($e->statut);
    echo json_encode(['erreur' => $e->getMessage(), 'code' => $e->codeApi], JSON_SORTIE);
} catch (Throwable $e) {
    annuler_transaction();
    error_log('[api cyberlink] ' . $e);
    http_response_code(500);
    echo json_encode(['erreur' => 'Erreur du serveur, réessayez plus tard.'], JSON_SORTIE);
}

function annuler_transaction(): void
{
    try {
        if (bd()->inTransaction()) {
            bd()->rollBack();
        }
    } catch (Throwable) {
        // Base injoignable : rien à annuler.
    }
}

// ---------------------------------------------------------------------------
// Lecture et écriture des tables (mêmes appels que l'ancien client Supabase).
// ---------------------------------------------------------------------------

/** Colonnes demandées (« tbl, donnees », « * »…), limitées à celles qui existent. */
function colonnes(string $table, string $demande): array
{
    $toutes = COLONNES[$table];
    if (trim($demande) === '' || trim($demande) === '*') {
        return $toutes;
    }
    $choix = array_values(array_intersect($toutes, array_map('trim', explode(',', $demande))));
    return $choix ?: $toutes;
}

/** Filtres eq / ilike / gt / in traduits en SQL (colonnes vérifiées, valeurs préparées). */
function filtres(string $table, array $filtres): array
{
    $sql = [];
    $params = [];
    foreach ($filtres as $f) {
        [$col, $op, $val] = array_pad((array) $f, 3, null);
        if (!in_array($col, COLONNES[$table], true) || in_array($col, ['donnees', 'droits'], true)) {
            throw new ErreurApi(400, "Filtre impossible sur « $col ».", 'requete');
        }
        if (is_bool($val)) {
            $val = $val ? 1 : 0;
        }
        switch ($op) {
            case 'eq':
                $sql[] = "`$col` = ?";
                $params[] = $val;
                break;
            case 'ilike':
                $sql[] = "LOWER(`$col`) = LOWER(?)";
                $params[] = $val;
                break;
            case 'gt':
                $sql[] = "`$col` > ?";
                $params[] = $val;
                break;
            case 'in':
                $liste = array_values((array) $val);
                if (!$liste) {
                    $sql[] = '0';
                    break;
                }
                $sql[] = "`$col` IN (" . implode(',', array_fill(0, count($liste), '?')) . ')';
                array_push($params, ...$liste);
                break;
            default:
                throw new ErreurApi(400, 'Filtre inconnu.', 'requete');
        }
    }
    return [$sql ? ' WHERE ' . implode(' AND ', $sql) : '', $params];
}

function table(object $c): mixed
{
    $table = (string) ($c->table ?? '');
    if (!isset(COLONNES[$table])) {
        throw new ErreurApi(400, 'Table inconnue.', 'requete');
    }
    $op = (string) ($c->op ?? 'select');
    $filtres = (array) ($c->filtres ?? []);
    $ordre = isset($c->ordre) && in_array($c->ordre, COLONNES[$table], true) ? (string) $c->ordre : null;
    $limite = isset($c->limite) ? max(1, min(1000, (int) $c->limite)) : null;
    $valeurs = $c->valeurs ?? null;

    if ($table === 'enregistrements') {
        return match ($op) {
            'select' => lire_enregistrements(colonnes($table, (string) ($c->colonnes ?? '*')), $filtres, $ordre, $limite),
            'upsert', 'insert' => enregistrer(is_array($valeurs) ? $valeurs : [$valeurs], $op === 'insert'),
            default => throw new ErreurApi(400, 'Opération non prise en charge.', 'requete'),
        };
    }
    return membres($op, colonnes($table, (string) ($c->colonnes ?? '*')), $filtres, $ordre, $valeurs);
}

/** Lecture : chaque ligne n'est rendue que si le compte (ou le visiteur) a le droit de la voir. */
function lire_enregistrements(array $cols, array $filtres, ?string $ordre, ?int $limite): array
{
    // Visiteur (ou compte pas encore autorisé) : seules les tables publiques sont parcourues.
    if (!est_membre()) {
        $filtres[] = ['tbl', 'in', ['vitrine', 'realisations', 'retours']];
    }
    [$where, $params] = filtres('enregistrements', $filtres);
    $sql = 'SELECT tbl, cle, donnees, supprime, seq FROM enregistrements' . $where . ' ORDER BY ' . ($ordre ? "`$ordre`" : 'seq');
    $resultat = [];
    $page = 300;
    // Lecture par paquets : on s'arrête dès qu'on a assez de lignes visibles.
    for ($decalage = 0; ; $decalage += $page) {
        $lignes = req("$sql LIMIT $page OFFSET $decalage", $params)->fetchAll();
        foreach ($lignes as $l) {
            $l = decoder($l);
            if (!peut_lire($l['tbl'], $l['donnees']) && !visible_par_tous($l['tbl'], $l['donnees'], $l['supprime'])) {
                continue;
            }
            $l['donnees'] = expurger($l['tbl'], $l['donnees']);
            $resultat[] = array_intersect_key($l, array_flip($cols));
            if ($limite && count($resultat) >= $limite) {
                return $resultat;
            }
        }
        if (count($lignes) < $page) {
            return $resultat;
        }
    }
}

/** Envoi groupé : tout passe ou rien (l'application isole alors les lignes refusées une par une). */
function enregistrer(array $lignes, bool $ajoutSeul): array
{
    if (count($lignes) > 500) {
        throw new ErreurApi(400, 'Trop de lignes en une fois.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    foreach ($lignes as $l) {
        if (!$l instanceof stdClass) {
            throw new ErreurApi(400, 'Enregistrement invalide.', 'requete');
        }
        ecrire_ligne($l, $ajoutSeul);
    }
    $pdo->commit();
    return [];
}

/** Comptes autorisés : chacun lit sa fiche, seul l'administrateur gère les comptes. */
function membres(string $op, array $cols, array $filtres, ?string $ordre, mixed $valeurs): array
{
    if ($op === 'select') {
        // Adresse pas encore prouvée : le compte n'est pas reconnu comme membre.
        if (!moi() || !moi()['verifie']) {
            return [];
        }
        if (!a_droit('admin')) {
            $filtres[] = ['email', 'eq', mon_email()];
        }
        [$where, $params] = filtres('membres', $filtres);
        $lignes = req('SELECT * FROM membres' . $where . ($ordre ? " ORDER BY `$ordre`" : ''), $params)->fetchAll();
        return array_map(static function (array $m) use ($cols) {
            $m['droits'] = json_decode($m['droits'] ?? '[]', true) ?: [];
            $m['actif'] = (bool) $m['actif'];
            return array_intersect_key($m, array_flip($cols));
        }, $lignes);
    }

    if (!a_droit('admin')) {
        refus('Réservé à l’administrateur.');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    if ($op === 'upsert' || $op === 'insert') {
        foreach (is_array($valeurs) ? $valeurs : [$valeurs] as $v) {
            $m = (array) $v;
            $email = email_valide($m['email'] ?? '');
            $existe = (bool) req('SELECT 1 FROM membres WHERE email = ?', [$email])->fetchColumn();
            if ($existe && $op === 'insert') {
                refus('Ce compte est déjà autorisé.');
            }
            // Une adresse = un seul compte : pas de deuxième autorisation pour la même boîte écrite autrement.
            if (!$existe) {
                foreach (req('SELECT email FROM membres')->fetchAll(PDO::FETCH_COLUMN) as $autre) {
                    if (email_canonique($autre) === email_canonique($email)) {
                        $pdo->rollBack();
                        throw new ErreurApi(409, "Cette adresse est déjà autorisée sous la forme $autre.", 'existe');
                    }
                }
            }
            $actuel = $existe ? req('SELECT * FROM membres WHERE email = ?', [$email])->fetch() : [];
            $role = ($m['role'] ?? $actuel['role'] ?? 'membre') === 'admin' ? 'admin' : 'membre';
            req(
                'INSERT INTO membres (email, nom, role, droits, actif, employe) VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE nom = VALUES(nom), role = VALUES(role), droits = VALUES(droits),
                   actif = VALUES(actif), employe = VALUES(employe)',
                [
                    $email,
                    mb_substr((string) ($m['nom'] ?? $actuel['nom'] ?? ''), 0, 191),
                    $role,
                    json_encode(array_values(array_filter((array) ($m['droits'] ?? json_decode($actuel['droits'] ?? '[]', true) ?? []), 'is_string'))),
                    array_key_exists('actif', $m) ? (vrai($m['actif']) ? 1 : 0) : (int) ($actuel['actif'] ?? 1),
                    array_key_exists('employe', $m) ? ($m['employe'] === null ? null : (string) $m['employe']) : ($actuel['employe'] ?? null),
                ],
            );
        }
    } elseif ($op === 'update') {
        [$where, $params] = filtres('membres', $filtres);
        if ($where === '') {
            throw new ErreurApi(400, 'Précisez le compte à modifier.', 'requete');
        }
        $sets = [];
        $vals = [];
        foreach ((array) $valeurs as $k => $v) {
            if (!in_array($k, ['nom', 'role', 'droits', 'actif', 'employe'], true)) {
                continue;
            }
            $sets[] = "`$k` = ?";
            $vals[] = match ($k) {
                'droits' => json_encode(array_values((array) $v)),
                'actif' => vrai($v) ? 1 : 0,
                'role' => $v === 'admin' ? 'admin' : 'membre',
                default => $v === null ? null : (string) $v,
            };
        }
        if ($sets) {
            req('UPDATE membres SET ' . implode(', ', $sets) . $where, [...$vals, ...$params]);
        }
    } elseif ($op === 'delete') {
        [$where, $params] = filtres('membres', $filtres);
        if ($where === '') {
            throw new ErreurApi(400, 'Précisez le compte à retirer.', 'requete');
        }
        req('DELETE FROM membres' . $where, $params);
    } else {
        throw new ErreurApi(400, 'Opération non prise en charge.', 'requete');
    }
    // Sécurité : il reste toujours au moins un administrateur actif.
    if (!req("SELECT 1 FROM membres WHERE role = 'admin' AND actif = 1")->fetchColumn()) {
        refus('Il doit rester au moins un administrateur actif.');
    }
    $pdo->commit();
    return [];
}

// ---------------------------------------------------------------------------
// Fonctions des espaces client et membre, et de la boutique publique.
// ---------------------------------------------------------------------------

function rpc(string $nom, object $a): mixed
{
    return match ($nom) {
        'boutique_publique' => boutique_publique(),
        'espace_client' => espace_client((string) ($a->code ?? '')),
        'inscription_client' => inscription_client($a),
        'code_perdu' => code_perdu((string) ($a->contact ?? '')),
        'verifier_code' => verifier_code((string) ($a->contact ?? ''), (string) ($a->code ?? '')),
        'demande_client' => demande_client($a),
        'repondre_devis' => repondre_devis($a),
        'demander_inscription' => demander_inscription($a),
        'code_connexion' => code_connexion($a),
        'connexion_client' => connexion_client($a),
        'position_client' => position_client($a),
        'mdp_client' => mdp_client($a),
        'envoyer_otp' => envoyer_otp((string) ($a->contact ?? ''), (string) ($a->objet ?? '')),
        'mot_de_passe_oublie' => mot_de_passe_oublie($a),
        'changer_mot_de_passe' => changer_mot_de_passe($a),
        'deconnecter_autres' => deconnecter_autres(),
        'etat_compte' => etat_compte(),
        'mon_espace' => mon_espace(),
        'maj_tache' => maj_tache($a),
        'maj_intervention' => maj_intervention($a),
        'constat_intervention' => constat_intervention($a),
        'compte_rendu_intervention' => compte_rendu_intervention($a),
        'valider_fin' => valider_fin($a),
        'confirmer_arrivee' => suivi_travaux($a, 'en_cours'),
        'suivi_travaux' => suivi_travaux($a, (string) ($a->etape ?? '')),
        'evaluer_technicien' => evaluer_technicien($a),
        'suivi_demande' => suivi_demande($a),
        'evaluer_demande' => evaluer_demande($a),
        'demander_contrat' => demander_contrat($a),
        'signer_contrat' => signer_contrat($a),
        default => throw new ErreurApi(404, 'Fonction inconnue.', 'requete'),
    };
}

/** Toutes les lignes (non supprimées) d'une table, décodées. */
function lignes_de(string $tbl): array
{
    return array_map('decoder', req('SELECT cle, donnees, supprime FROM enregistrements WHERE tbl = ? AND supprime = 0', [$tbl])->fetchAll());
}

/** Garde seulement certaines clés d'une fiche. */
function extrait(?object $d, array $cles): array
{
    $r = [];
    foreach ($cles as $k) {
        $r[$k] = champ($d, $k);
    }
    return $r;
}

function sans(?object $d, string $cle): ?object
{
    if (!$d) {
        return $d;
    }
    $copie = clone $d;
    unset($copie->$cle);
    return $copie;
}

/** Boutique en ligne : prix de vente et disponibilité seulement (jamais le stock exact ni le prix d'achat). */
function boutique_publique(): array
{
    $r = [];
    foreach (lignes_de('produits') as $p) {
        $d = $p['donnees'];
        if (!vrai(champ($d, 'enBoutique'))) {
            continue;
        }
        $r[] = [
            'id' => champ($d, 'id'),
            'nom' => champ($d, 'nom'),
            'categorie' => champ($d, 'categorie') ?? '',
            'prixVente' => champ($d, 'prixVente'),
            'image' => champ($d, 'image'),
            'description' => champ($d, 'description') ?? '',
            'disponible' => (float) (champ($d, 'stock') ?? 0) > 0,
        ];
    }
    return $r;
}

function code_propre(string $code): string
{
    return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code));
}

/** Fiche client correspondant au code (aucune si le code est trop court ou inconnu). */
function client_du_code(string $code): ?array
{
    $c = code_propre($code);
    if (strlen($c) < 10) {
        return null;
    }
    foreach (lignes_de('clients') as $l) {
        if (code_propre((string) champ($l['donnees'], 'codeAcces')) === $c) {
            return $l;
        }
    }
    return null;
}

/** Lignes d'une table liées à un client. */
function du_client(string $tbl, string $cleClient): array
{
    return array_values(array_filter(lignes_de($tbl), static fn ($l) => (string) champ($l['donnees'], 'clientId') === $cleClient));
}

/** Fiche d'un employé montrée au client : nom, prénom, contact et qualité (jamais le salaire). */
function intervenant(?object $e): array
{
    $prenom = (string) (champ($e, 'prenom') ?? '');
    return [
        'nom' => (string) (champ($e, 'nomFamille') ?? ($prenom === '' ? champ($e, 'nom') : '') ?? ''),
        'prenom' => $prenom,
        'telephone' => (string) (champ($e, 'telephone') ?? ''),
        'poste' => (string) (champ($e, 'poste') ?? ''),
    ];
}

/** Fiches des employés désignés (dans l'ordre, sans doublon). */
function equipe(array $employes, array $ids): array
{
    $r = [];
    foreach (array_unique(array_map('strval', array_filter($ids, static fn ($x) => $x !== null && $x !== ''))) as $id) {
        if (isset($employes[$id])) {
            $r[] = intervenant($employes[$id]);
        }
    }
    return $r;
}

/** Espace client : le client ne voit que SES dossiers, sans les notes internes de l'équipe. */
function espace_client(string $code): ?array
{
    $c = client_du_code($code);
    if (!$c) {
        return null;
    }
    $cle = $c['cle'];
    $employes = [];
    foreach (lignes_de('employes') as $e) {
        $employes[$e['cle']] = $e['donnees'];
    }
    $interventions = du_client('interventions', $cle);
    $parId = [];
    $parDevis = [];
    foreach ($interventions as $i) {
        $parId[$i['cle']] = $i['donnees'];
        if (champ($i['donnees'], 'devisId') !== null) {
            $parDevis[(string) champ($i['donnees'], 'devisId')] = $i['donnees'];
        }
    }
    // Les demandes du client et leur avancement (même calcul que src/lib/espaceClient.ts).
    $demandes = [];
    foreach (du_client('demandes', $cle) as $l) {
        $d = $l['donnees'];
        if (champ($d, 'type') === 'avis') {
            continue;
        }
        $inter = $parId[(string) champ($d, 'interventionId')] ?? null;
        $statut = (string) (champ($d, 'statut') ?? (vrai(champ($d, 'traitee')) ? 'Prise en charge' : 'Reçue'));
        if ($inter && $statut !== 'Annulée') {
            $statut = DEPUIS_INTERVENTION[(string) champ($inter, 'statut')] ?? $statut;
        }
        $demandes[] = [
            'id' => champ($d, 'id'),
            'type' => champ($d, 'type'),
            'date' => champ($d, 'date'),
            'message' => champ($d, 'message') ?? '',
            'dateSouhaitee' => champ($d, 'dateSouhaitee'),
            'statut' => $statut,
            'datePrevue' => champ($d, 'datePrevue') ?: (champ($inter, 'date') ?: null),
            'reponse' => champ($d, 'reponse'),
            'intervenants' => equipe($employes, [champ($d, 'employeId'), ...(array) (champ($inter, 'technicienIds') ?? [])]),
            'interventionId' => $inter ? champ($d, 'interventionId') : null,
            'debutLe' => champ($inter, 'arriveeLe') ?? champ($d, 'debutLe'),
            'finLe' => champ($inter, 'valideeLe') ?? champ($d, 'finLe'),
            'evaluation' => champ($inter, 'evaluation') ?? champ($d, 'evaluation'),
        ];
    }
    return [
        'client' => extrait($c['donnees'], ['nom', 'telephone', 'email', 'adresse', 'position']),
        'demandes' => $demandes,
        'projets' => array_map(static fn ($l) => sans($l['donnees'], 'note'), du_client('projets', $cle)),
        'rendezvous' => array_map(static fn ($l) => sans($l['donnees'], 'note'), du_client('rendezvous', $cle)),
        // Devis envoyés au client, avec le technicien affecté une fois le devis accepté.
        'devis' => array_values(array_map(
            static fn ($l) => (object) ((array) $l['donnees'] + [
                'intervenants' => equipe($employes, (array) (champ($parDevis[$l['cle']] ?? null, 'technicienIds') ?? [])),
                // Avancement du travail lancé par ce devis (En cours, Terminée…).
                // « À valider » : le technicien a signalé la fin, le client ne l'a pas encore validée.
                'travail' => champ($parDevis[$l['cle']] ?? null, 'finSignaleeLe')
                    && !in_array(champ($parDevis[$l['cle']] ?? null, 'statut'), ['Terminée', 'Annulée'], true)
                    ? 'À valider' : champ($parDevis[$l['cle']] ?? null, 'statut'),
            ]),
            array_filter(du_client('devis', $cle), static fn ($l) => (string) (champ($l['donnees'], 'statut') ?? '') !== 'Brouillon'),
        )),
        // Contrat pas encore validé : le client ne voit que sa demande (pas les conditions en préparation).
        'contrats' => array_map(
            static fn ($l) => in_array(champ($l['donnees'], 'etat'), ['Demandé', 'Refusé'], true)
                ? extrait($l['donnees'], ['id', 'equipement', 'equipements', 'frequenceMois', 'etat', 'demandeLe', 'adresseSite', 'motifRefus', 'actif', 'prochaineDate', 'messageClient'])
                : sans($l['donnees'], 'note'),
            du_client('contrats', $cle),
        ),
        'interventions' => array_map(
            static fn ($l) => extrait($l['donnees'], ['id', 'titre', 'type', 'date', 'heure', 'statut', 'rapport', 'finSignaleeLe', 'valideeLe', 'annonceLe', 'arriveeLe', 'evaluation'])
                + ['intervenants' => equipe($employes, (array) (champ($l['donnees'], 'technicienIds') ?? []))],
            $interventions,
        ),
    ];
}

/** Nouveau code d'accès : 10 caractères tirés au hasard (sans 0/O ni 1/I). */
function nouveau_code(): string
{
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $code = '';
    for ($i = 0; $i < 10; $i++) {
        $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    }
    return $code;
}

/**
 * Le client crée lui-même son espace depuis le site : une fiche client est ouverte
 * et son code personnel lui est renvoyé. Limité à 3 inscriptions par quart d'heure et par adresse.
 */
function inscription_client(object $a): array
{
    $prenom = trim((string) ($a->prenom ?? ''));
    $nom = trim((string) ($a->nom ?? ''));
    $tel = trim((string) ($a->telephone ?? ''));
    $email = strtolower(trim((string) ($a->email ?? '')));
    $adresse = trim((string) ($a->adresse ?? ''));
    if (mb_strlen($prenom) < 2 || mb_strlen($prenom) > 60 || mb_strlen($nom) < 2 || mb_strlen($nom) > 60) {
        throw new ErreurApi(400, 'Indiquez votre prénom et votre nom.', 'requete');
    }
    if (strlen(preg_replace('/\D/', '', $tel)) < 8 || mb_strlen($tel) > 30) {
        throw new ErreurApi(400, 'Numéro de téléphone invalide.', 'requete');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120) {
        throw new ErreurApi(400, 'Adresse e-mail invalide.', 'requete');
    }
    if (mb_strlen($adresse) > 200) {
        throw new ErreurApi(400, 'Adresse trop longue.', 'requete');
    }
    // Mot de passe : demandé par l'écran actuel. Une ancienne page encore ouverte peut ne pas l'envoyer :
    // l'espace est alors créé quand même, le client choisira son mot de passe avec « Mot de passe oublié ».
    $mdp = trim((string) ($a->motDePasse ?? '')) === '' ? null : mot_de_passe_valide($a->motDePasse);
    $ip = 'inscription-client:' . ip_client();
    req('DELETE FROM tentatives WHERE quand < NOW() - INTERVAL 15 MINUTE');
    if ((int) req('SELECT COUNT(*) FROM tentatives WHERE cle = ?', [$ip])->fetchColumn() >= 3) {
        throw new ErreurApi(429, 'Trop d’inscriptions depuis cet appareil : réessayez dans 15 minutes.', 'tentatives');
    }

    $pdo = bd();
    $pdo->beginTransaction();
    // Le code OTP reçu prouve que l'adresse (ou plus tard le téléphone) appartient bien au client.
    $verifie = (string) ($a->contactOtp ?? $email);
    if (!in_array(contact_normalise($verifie), [contact_normalise($email), contact_normalise($tel)], true)) {
        throw new ErreurApi(400, 'Le code doit être envoyé à votre e-mail ou à votre téléphone.', 'requete');
    }
    consommer_otp($verifie, (string) ($a->otp ?? ''));

    // Règle : une adresse e-mail = un seul espace, un numéro de téléphone = un seul espace.
    // L'adresse est comparée sous sa forme canonique (points Gmail, +étiquette), le numéro sur ses 8 derniers chiffres.
    $parEmail = contact_normalise($verifie)[0] === 'email';
    $canon = email_canonique($email);
    $telC = tel_canonique($tel);
    $memeEmail = null;
    $memeTel = [];
    foreach (lignes_de('clients') as $l) {
        $e = (string) (champ($l['donnees'], 'email') ?? '');
        // Une fiche déjà ouverte (avec un code) passe avant une fiche sans espace.
        if ($e !== '' && email_canonique($e) === $canon && (!$memeEmail || (!champ($memeEmail['donnees'], 'codeAcces') && champ($l['donnees'], 'codeAcces')))) {
            $memeEmail = $l;
        }
        if ($telC !== '' && tel_canonique((string) (champ($l['donnees'], 'telephone') ?? '')) === $telC) {
            $memeTel[] = $l;
        }
    }
    // Numéro déjà pris par un autre espace : refusé (le code reçu reste valable pour corriger le numéro).
    $telPris = static function (?array $sauf) use ($memeTel, $pdo): void {
        foreach ($memeTel as $l) {
            if (!$sauf || $l['cle'] !== $sauf['cle']) {
                $pdo->rollBack();
                throw new ErreurApi(
                    409,
                    'Ce numéro de téléphone est déjà utilisé par un autre espace client. Si c’est le vôtre, utilisez '
                    . '« J’ai perdu mon code » avec ce numéro, ou contactez-nous sur WhatsApp.',
                    'existe',
                );
            }
        }
    };

    // Fiche liée au téléphone prouvé par le code, sans adresse e-mail : on y ajoute l'adresse.
    if (!$memeEmail && !$parEmail && $memeTel && trim((string) (champ($memeTel[0]['donnees'], 'email') ?? '')) === '') {
        $memeEmail = $memeTel[0];
        $memeEmail['donnees']->email = $email;
    }

    if ($memeEmail) {
        // Seul un code reçu SUR CETTE ADRESSE (ou sur le téléphone de la fiche) peut ouvrir l'espace.
        if (!$parEmail && tel_canonique((string) (champ($memeEmail['donnees'], 'telephone') ?? '')) !== tel_canonique($verifie)) {
            $pdo->commit();
            throw new ErreurApi(409, 'Cette adresse e-mail a déjà un espace : recevez le code sur votre e-mail pour le retrouver.', 'existe');
        }
        $telPris($memeEmail);
        req('INSERT INTO tentatives (cle, quand) VALUES (?, NOW())', [$ip]);
        $d = $memeEmail['donnees'];
        $retrouve = (bool) champ($d, 'codeAcces');
        $d->codeAcces = $retrouve ? $d->codeAcces : nouveau_code();
        if (trim((string) (champ($d, 'telephone') ?? '')) === '') {
            $d->telephone = $tel;
        }
        ecrire_interne('clients', $memeEmail['cle'], $d, false);
        // Les identifiants suivent l'adresse de la fiche, telle qu'elle est écrite.
        $emailFiche = strtolower(trim((string) $d->email));
        $mdp !== null && enregistrer_mdp_client($emailFiche, $mdp, $memeEmail['cle']);
        $pdo->commit();
        email_espace_client($emailFiche, (string) champ($d, 'nom'), (string) $d->codeAcces, true, $mdp !== null);
        return ['code' => (string) $d->codeAcces, 'existant' => true];
    }
    $telPris(null);
    req('INSERT INTO tentatives (cle, quand) VALUES (?, NOW())', [$ip]);

    $code = nouveau_code();
    $id = (int) (microtime(true) * 1000) * 1000 + random_int(0, 999);
    ecrire_interne('clients', (string) $id, (object) [
        'id' => $id,
        'nom' => "$prenom $nom",
        'telephone' => $tel,
        'email' => $email,
        'adresse' => $adresse,
        'note' => 'Inscrit depuis l’espace clients',
        'creeLe' => date('Y-m-d'),
        'codeAcces' => $code,
    ], false);
    $mdp !== null && enregistrer_mdp_client($email, $mdp, (string) $id);
    $pdo->commit();
    email_espace_client($email, "$prenom $nom", $code, false, $mdp !== null);
    return ['code' => $code];
}

/**
 * Technicien choisi automatiquement : parmi les employés dont le poste contient « technicien »,
 * celui qui a le moins d'interventions en cours (à planifier, planifiées ou en cours).
 * À égalité, l'ordre alphabétique. Même calcul que src/lib/affectation.ts.
 */
function technicien_auto(): ?object
{
    $charge = [];
    foreach (lignes_de('interventions') as $l) {
        if (in_array(champ($l['donnees'], 'statut'), ['À planifier', 'Planifiée', 'En cours'], true)) {
            foreach ((array) (champ($l['donnees'], 'technicienIds') ?? []) as $id) {
                $charge[(string) $id] = ($charge[(string) $id] ?? 0) + 1;
            }
        }
    }
    $choix = null;
    $meilleur = null;
    foreach (lignes_de('employes') as $l) {
        $e = $l['donnees'];
        if (!preg_match('/techni/iu', (string) (champ($e, 'poste') ?? ''))) {
            continue;
        }
        $rang = [$charge[(string) champ($e, 'id')] ?? 0, mb_strtolower((string) champ($e, 'nom'))];
        if ($meilleur === null || $rang < $meilleur) {
            [$choix, $meilleur] = [$e, $rang];
        }
    }
    return $choix;
}

/**
 * Le client accepte ou refuse un devis depuis son espace. Accepté : l'intervention est créée
 * et confiée tout de suite à un technicien (voir technicien_auto), que le client voit aussitôt.
 */
function repondre_devis(object $a): array
{
    $c = client_du_code((string) ($a->code ?? ''));
    $decision = (string) ($a->decision ?? '');
    $message = trim((string) ($a->message ?? ''));
    $cle = (string) ($a->devis ?? '');
    if (!$c || !in_array($decision, ['Accepté', 'Refusé'], true) || mb_strlen($message) > 1000 || !preg_match('/^\d{1,18}$/', $cle)) {
        throw new ErreurApi(400, 'Réponse invalide.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    $l = lire_ligne('devis', $cle, true);
    $d = $l && !$l['supprime'] ? $l['donnees'] : null;
    if (!$d || (string) champ($d, 'clientId') !== $c['cle']) {
        throw new ErreurApi(404, 'Devis introuvable.', 'requete');
    }
    if (champ($d, 'statut') !== 'Envoyé') {
        throw new ErreurApi(409, 'Ce devis a déjà reçu une réponse.', 'requete');
    }
    if ((string) champ($d, 'validite') !== '' && (string) champ($d, 'validite') < date('Y-m-d')) {
        throw new ErreurApi(409, 'Ce devis n’est plus valable : demandez-nous une mise à jour sur WhatsApp.', 'requete');
    }
    $d->statut = $decision;
    $d->reponseClient = (object) array_filter(
        ['decision' => $decision, 'le' => date('Y-m-d\TH:i'), 'message' => $message],
        static fn ($v) => $v !== '',
    );
    ecrire_interne('devis', $cle, $d, false);

    $intervenants = [];
    if ($decision === 'Accepté') {
        $existante = null;
        foreach (lignes_de('interventions') as $i) {
            if ((string) champ($i['donnees'], 'devisId') === $cle) {
                $existante = $i['donnees'];
            }
        }
        if ($existante) {
            $ids = (array) (champ($existante, 'technicienIds') ?? []);
        } else {
            $tech = technicien_auto();
            $ids = $tech ? [(int) champ($tech, 'id')] : [];
            $id = (int) (microtime(true) * 1000) * 1000 + random_int(0, 999);
            ecrire_interne('interventions', (string) $id, (object) [
                'id' => $id,
                'clientId' => champ($d, 'clientId'),
                'titre' => (string) (champ($d, 'objet') ?: 'Devis ' . champ($d, 'numero')),
                'type' => 'Installation',
                'date' => '',
                'heure' => '',
                'technicienIds' => $ids,
                // Devis validé par le client : le travail est lancé tout de suite.
                'statut' => 'En cours',
                'adresse' => (string) (champ($c['donnees'], 'adresse') ?? ''),
                'rapport' => '',
                'devisId' => champ($d, 'id'),
            ], false);
        }
        $employes = [];
        foreach (lignes_de('employes') as $e) {
            $employes[$e['cle']] = $e['donnees'];
        }
        $intervenants = equipe($employes, $ids);
    }
    $pdo->commit();
    return ['statut' => $decision, 'intervenants' => $intervenants];
}

/** Demande envoyée depuis l'espace client : liée à la fiche, nom et téléphone repris de la fiche. */
function demande_client(object $a): bool
{
    $c = client_du_code((string) ($a->code ?? ''));
    $type = (string) ($a->type_demande ?? '');
    $message = (string) ($a->message ?? '');
    $date = (string) ($a->date_souhaitee ?? '');
    $quand = (string) ($a->quand ?? '');
    $ident = (string) ($a->ident ?? '');
    if (
        !$c || !in_array($type, ['devis', 'maintenance', 'service', 'assistance'], true)
        || mb_strlen($message) > 2000
        || !preg_match('/^(\d{4}-\d{2}-\d{2})?$/', $date)
        || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/', $quand)
        || !preg_match('/^\d{1,18}$/', $ident)
    ) {
        return false;
    }
    $pdo = bd();
    $pdo->beginTransaction();
    if (lire_ligne('demandes', $ident, true)) {
        $pdo->rollBack();
        return false;
    }
    $d = (object) array_filter([
        'id' => (int) $ident,
        'type' => $type,
        'date' => $quand,
        'traitee' => false,
        'nom' => (string) (champ($c['donnees'], 'nom') ?? ''),
        'telephone' => (string) (champ($c['donnees'], 'telephone') ?? ''),
        'email' => (string) (champ($c['donnees'], 'email') ?? ''),
        'message' => $message,
        'dateSouhaitee' => $date === '' ? null : $date,
        'clientId' => champ($c['donnees'], 'id'),
        // Localisation jointe : gardée sur la demande et sur la fiche du client.
        'position' => isset($a->position) ? position_valide($a->position) : null,
    ] + lieu_demande($a), static fn ($v) => $v !== null);
    $fiche = $c['donnees'];
    $change = false;
    if (isset($d->position)) {
        $fiche->position = $d->position;
        $change = true;
    }
    // Fiche sans adresse : on reprend le quartier et la ville de la demande.
    $adresse = implode(', ', array_filter([$d->quartier ?? '', $d->ville ?? '']));
    if ($adresse !== '' && trim((string) (champ($fiche, 'adresse') ?? '')) === '') {
        $fiche->adresse = $adresse;
        $change = true;
    }
    if ($change) {
        ecrire_interne('clients', $c['cle'], $fiche, false);
    }
    ecrire_interne('demandes', $ident, $d, false);
    $pdo->commit();
    return true;
}

/** Lieu d'intervention d'une demande : pays, ville, quartier et type d'espace (textes courts, facultatifs). */
function lieu_demande(object $a): array
{
    $lieu = [];
    foreach (['pays' => 'pays', 'ville' => 'ville', 'quartier' => 'quartier', 'typeEspace' => 'type_espace'] as $cle => $arg) {
        $v = trim(preg_replace('/\s+/u', ' ', (string) ($a->$arg ?? '')));
        if (mb_strlen($v) > 120) {
            throw new ErreurApi(400, 'Lieu trop long : raccourcissez-le.', 'requete');
        }
        $lieu[$cle] = $v === '' ? null : $v;
    }
    return $lieu;
}

/** Inscription à l'espace membre : nom, téléphone et poste souhaité, liés au compte connecté. */
function demander_inscription(object $a): bool
{
    $moi = mon_email();
    $nom = trim((string) ($a->nom ?? ''));
    $tel = trim((string) ($a->telephone ?? ''));
    $poste = (string) ($a->poste ?? '');
    $quand = (string) ($a->quand ?? '');
    if (
        $moi === '' || mb_strlen($nom) < 2 || mb_strlen($nom) > 120 || mb_strlen($tel) > 40
        || !in_array($poste, ['Technicien', 'Commercial', 'Stagiaire', 'Autre'], true)
        || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/', $quand)
    ) {
        return false;
    }
    $cle = json_encode($moi);
    $pdo = bd();
    $pdo->beginTransaction();
    // Un numéro = un seul compte : pas déjà donné par une autre inscription ni par la fiche d'un autre membre.
    $telC = tel_canonique($tel);
    if ($telC !== '') {
        $lies = req('SELECT employe, email FROM membres WHERE employe IS NOT NULL')->fetchAll(PDO::FETCH_KEY_PAIR);
        $pris = false;
        foreach (lignes_de('inscriptions') as $l) {
            $pris = $pris || ($l['cle'] !== $cle && tel_canonique((string) (champ($l['donnees'], 'telephone') ?? '')) === $telC);
        }
        foreach (lignes_de('employes') as $l) {
            $lie = $lies[(string) champ($l['donnees'], 'id')] ?? null;
            $pris = $pris || ($lie !== null && $lie !== $moi && tel_canonique((string) (champ($l['donnees'], 'telephone') ?? '')) === $telC);
        }
        if ($pris) {
            $pdo->rollBack();
            throw new ErreurApi(409, 'Ce numéro de téléphone est déjà utilisé par un autre compte. Indiquez votre propre numéro.', 'existe');
        }
    }
    $existante = lire_ligne('inscriptions', $cle, true);
    // Une inscription déjà acceptée ne repasse pas « en attente ».
    if (!$existante || $existante['supprime'] || champ($existante['donnees'], 'statut') !== 'Acceptée') {
        ecrire_interne('inscriptions', $cle, (object) [
            'email' => $moi, 'nom' => $nom, 'telephone' => $tel, 'poste' => $poste, 'date' => $quand, 'statut' => 'En attente',
        ], false);
        email_plus_tard(
            $moi,
            'Votre demande d’inscription est bien reçue',
            "Bonjour $nom,\n\nNous avons bien reçu votre demande d’inscription à l’espace membre de Cyberlink Afrique "
            . "(poste : $poste).\nL’administrateur va la vérifier : vous recevrez un e-mail dès que votre accès sera validé.\n\n"
            . 'Votre espace : ' . adresse_site() . '#/membre',
        );
    }
    $pdo->commit();
    return true;
}

/** Tout ce qui concerne le membre connecté : sa fiche, son inscription, ses tâches et son planning. */
function mon_espace(): ?array
{
    $moi = mon_email();
    if ($moi === '') {
        return null;
    }
    $emp = mon_employe();
    if ($emp === null) {
        $i = lire_ligne('inscriptions', json_encode($moi));
        return ['inscription' => $i && !$i['supprime'] ? $i['donnees'] : null];
    }
    $fiche = lire_ligne('employes', $emp);
    $clients = [];
    foreach (lignes_de('clients') as $c) {
        $clients[$c['cle']] = $c['donnees'];
    }
    $client = static fn (?object $d) => $clients[(string) champ($d, 'clientId')] ?? null;

    $interventions = [];
    foreach (lignes_de('interventions') as $l) {
        $d = $l['donnees'];
        if (!in_array($emp, array_map('strval', (array) (champ($d, 'technicienIds') ?? [])), true)) {
            continue;
        }
        $interventions[] = extrait($d, ['id', 'titre', 'type', 'date', 'heure', 'statut', 'adresse', 'rapport', 'finSignaleeLe', 'valideeLe', 'retourClient', 'annonceLe', 'arriveeLe', 'evaluation', 'constat', 'compteRendu'])
            + ['client' => champ($client($d), 'nom'), 'telephoneClient' => champ($client($d), 'telephone'),
                'adresseClient' => champ($client($d), 'adresse'), 'position' => champ($client($d), 'position')];
    }
    $rendezvous = [];
    foreach (lignes_de('rendezvous') as $l) {
        $d = $l['donnees'];
        if ((string) champ($d, 'technicienId') !== $emp) {
            continue;
        }
        $rendezvous[] = extrait($d, ['id', 'objet', 'date', 'heure', 'lieu', 'statut'])
            + ['client' => champ($client($d), 'nom'), 'telephoneClient' => champ($client($d), 'telephone'),
                'adresseClient' => champ($client($d), 'adresse'), 'position' => champ($client($d), 'position')];
    }
    return [
        'membre' => extrait($fiche && !$fiche['supprime'] ? $fiche['donnees'] : null, ['nom', 'poste', 'telephone']),
        'taches' => array_values(array_map(
            static fn ($l) => $l['donnees'],
            array_filter(lignes_de('taches'), static fn ($l) => (string) champ($l['donnees'], 'employeId') === $emp),
        )),
        'interventions' => $interventions,
        'rendezvous' => $rendezvous,
    ];
}

/** Le membre fait avancer SA tâche (statut et compte rendu seulement). */
function maj_tache(object $a): bool
{
    $emp = mon_employe();
    $statut = (string) ($a->statut ?? '');
    $compteRendu = (string) ($a->compte_rendu ?? '');
    if ($emp === null || !in_array($statut, ['À faire', 'En cours', 'Terminée'], true) || mb_strlen($compteRendu) > 4000) {
        return false;
    }
    $pdo = bd();
    $pdo->beginTransaction();
    $t = lire_ligne('taches', (string) ($a->ident ?? ''), true);
    if (!$t || $t['supprime'] || (string) champ($t['donnees'], 'employeId') !== $emp) {
        $pdo->rollBack();
        return false;
    }
    $t['donnees']->statut = $statut;
    $t['donnees']->compteRendu = $compteRendu;
    ecrire_interne('taches', $t['cle'], $t['donnees'], false);
    $pdo->commit();
    return true;
}

/**
 * Le technicien fait avancer SON intervention. « Terminée » ne la clôt pas : la fin est signalée
 * au client, qui doit la valider (fonction valider_fin) pour qu'elle passe Terminée.
 */
function maj_intervention(object $a): bool
{
    $emp = mon_employe();
    $statut = (string) ($a->statut ?? '');
    $rapport = (string) ($a->rapport ?? '');
    if ($emp === null || !in_array($statut, ['En cours', 'Terminée'], true) || mb_strlen($rapport) > 8000) {
        return false;
    }
    $pdo = bd();
    $pdo->beginTransaction();
    $i = lire_ligne('interventions', (string) ($a->ident ?? ''), true);
    $d = $i && !$i['supprime'] ? $i['donnees'] : null;
    if (!$d || !in_array($emp, array_map('strval', (array) (champ($d, 'technicienIds') ?? [])), true)
        || in_array(champ($d, 'statut'), ['Annulée', 'Terminée'], true)) {
        $pdo->rollBack();
        return false;
    }
    $d->statut = 'En cours';
    if ($statut === 'Terminée') {
        $d->finSignaleeLe = date('Y-m-d\TH:i');
        unset($d->retourClient);
    } else {
        unset($d->finSignaleeLe);
    }
    $d->rapport = $rapport;
    ecrire_interne('interventions', $i['cle'], $d, false);
    $pdo->commit();
    return true;
}

/** Intervention confiée au technicien connecté, verrouillée, encore ouverte ; sinon erreur. */
function mon_intervention_ouverte(object $a): array
{
    $emp = mon_employe();
    $l = $emp === null ? null : lire_ligne('interventions', (string) ($a->ident ?? ''), true);
    $d = $l && !$l['supprime'] ? $l['donnees'] : null;
    if (!$d || !in_array($emp, array_map('strval', (array) (champ($d, 'technicienIds') ?? [])), true)) {
        throw new ErreurApi(404, 'Intervention introuvable.', 'requete');
    }
    if (in_array(champ($d, 'statut'), ['Annulée', 'Terminée'], true)) {
        throw new ErreurApi(409, 'Cette intervention est déjà close.', 'requete');
    }
    $e = lire_ligne('employes', $emp);
    $nom = $e && !$e['supprime'] ? (string) (champ($e['donnees'], 'nom') ?? '') : '';
    return [$l['cle'], $d, $nom];
}

/** À son arrivée, le technicien consigne le constat (état trouvé) avant de commencer. */
function constat_intervention(object $a): bool
{
    $etat = trim((string) ($a->etat ?? ''));
    $anomalies = trim((string) ($a->anomalies ?? ''));
    if (mb_strlen($etat) < 3 || mb_strlen($etat) > 4000 || mb_strlen($anomalies) > 4000) {
        throw new ErreurApi(400, 'Décrivez l’état constaté à votre arrivée.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    [$cle, $d, $nom] = mon_intervention_ouverte($a);
    $d->constat = (object) ['le' => date('Y-m-d\TH:i'), 'etat' => $etat, 'anomalies' => $anomalies, 'technicien' => $nom];
    $d->statut = 'En cours';
    ecrire_interne('interventions', $cle, $d, false);
    $pdo->commit();
    return true;
}

/**
 * Fin de l'intervention : compte rendu du technicien, signé par le client sur l'écran.
 * La signature vaut validation des travaux : l'intervention passe Terminée et part chez l'administrateur.
 */
function compte_rendu_intervention(object $a): bool
{
    $txt = static fn (string $k, int $max) => trim(mb_substr((string) ($a->$k ?? ''), 0, $max));
    $travaux = $txt('travaux', 8000);
    $signataire = $txt('signataire', 120);
    $signature = (string) ($a->signature ?? '');
    $etatFinal = (string) ($a->etatFinal ?? '');
    if (mb_strlen($travaux) < 3) {
        throw new ErreurApi(400, 'Décrivez les travaux réalisés.', 'requete');
    }
    if (!in_array($etatFinal, ['Fonctionnel', 'Partiellement fonctionnel', 'Non fonctionnel'], true)) {
        throw new ErreurApi(400, 'Indiquez l’état de l’installation à la fin.', 'requete');
    }
    if (mb_strlen($signataire) < 2 || strlen($signature) > 300000 || !preg_match('#^data:image/png;base64,[A-Za-z0-9+/=]+$#', $signature)) {
        throw new ErreurApi(400, 'Le client doit indiquer son nom et signer sur l’écran.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    [$cle, $d, $nom] = mon_intervention_ouverte($a);
    if (!champ($d, 'constat')) {
        throw new ErreurApi(409, 'Remplissez d’abord le constat d’arrivée.', 'requete');
    }
    $quand = date('Y-m-d\TH:i');
    $d->compteRendu = (object) [
        'le' => $quand,
        'travaux' => $travaux,
        'pieces' => $txt('pieces', 2000),
        'recommandations' => $txt('recommandations', 2000),
        'etatFinal' => $etatFinal,
        'signataire' => $signataire,
        'signature' => $signature,
        'technicien' => $nom,
    ];
    $d->rapport = $travaux;
    $d->statut = 'Terminée';
    $d->finSignaleeLe = $quand;
    $d->valideeLe = $quand;
    unset($d->retourClient);
    ecrire_interne('interventions', $cle, $d, false);
    $pdo->commit();
    return true;
}

/**
 * Le client valide la fin des travaux signalée par le technicien (l'intervention passe Terminée),
 * ou signale un problème : l'intervention revient au technicien avec son message.
 */
function valider_fin(object $a): bool
{
    $c = client_du_code((string) ($a->code ?? ''));
    $decision = (string) ($a->decision ?? '');
    $message = trim((string) ($a->message ?? ''));
    $cle = (string) ($a->ident ?? '');
    if (!$c || !in_array($decision, ['valider', 'probleme'], true) || mb_strlen($message) > 1000 || !preg_match('/^\d{1,18}$/', $cle)) {
        throw new ErreurApi(400, 'Réponse invalide.', 'requete');
    }
    if ($decision === 'probleme' && $message === '') {
        throw new ErreurApi(400, 'Décrivez ce qui ne va pas : le technicien le lira.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    $l = lire_ligne('interventions', $cle, true);
    $d = $l && !$l['supprime'] ? $l['donnees'] : null;
    if (!$d || (string) champ($d, 'clientId') !== $c['cle']) {
        throw new ErreurApi(404, 'Intervention introuvable.', 'requete');
    }
    if (!champ($d, 'finSignaleeLe') || in_array(champ($d, 'statut'), ['Terminée', 'Annulée'], true)) {
        throw new ErreurApi(409, 'Rien à valider pour cette intervention.', 'requete');
    }
    $quand = date('Y-m-d\TH:i');
    if ($decision === 'valider') {
        $d->statut = 'Terminée';
        $d->valideeLe = $quand;
        unset($d->retourClient);
    } else {
        unset($d->finSignaleeLe);
        $d->retourClient = (object) ['le' => $quand, 'message' => $message];
    }
    ecrire_interne('interventions', $cle, $d, false);
    $pdo->commit();
    return true;
}

/**
 * Le client indique où en est le travail chez lui :
 *  - « en_cours » : le technicien est arrivé et travaille (l'heure d'arrivée est notée) ;
 *  - « termine »  : le travail est fini, l'intervention passe Terminée (validée par le client).
 */
function suivi_travaux(object $a, string $etape): bool
{
    $c = client_du_code((string) ($a->code ?? ''));
    $cle = (string) ($a->ident ?? '');
    if (!$c || !in_array($etape, ['en_cours', 'termine'], true) || !preg_match('/^\d{1,18}$/', $cle)) {
        throw new ErreurApi(400, 'Réponse invalide.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    $l = lire_ligne('interventions', $cle, true);
    $d = $l && !$l['supprime'] ? $l['donnees'] : null;
    if (!$d || (string) champ($d, 'clientId') !== $c['cle']) {
        throw new ErreurApi(404, 'Intervention introuvable.', 'requete');
    }
    if (!(array) (champ($d, 'technicienIds') ?? []) || in_array(champ($d, 'statut'), ['Terminée', 'Annulée'], true)) {
        throw new ErreurApi(409, 'Aucun technicien attendu pour cette intervention.', 'requete');
    }
    $quand = date('Y-m-d\TH:i');
    if ($etape === 'en_cours') {
        if (champ($d, 'arriveeLe')) {
            throw new ErreurApi(409, 'Le travail est déjà indiqué en cours.', 'requete');
        }
        $d->arriveeLe = $quand;
        $d->statut = 'En cours';
    } else {
        if (!champ($d, 'arriveeLe')) {
            $d->arriveeLe = $quand;
        }
        $d->statut = 'Terminée';
        $d->valideeLe = $quand;
        unset($d->retourClient);
    }
    ecrire_interne('interventions', $cle, $d, false);
    $pdo->commit();
    return true;
}

/** Le client note le technicien (1 à 5 étoiles) une fois le travail terminé, une seule fois. */
function evaluer_technicien(object $a): bool
{
    $c = client_du_code((string) ($a->code ?? ''));
    $cle = (string) ($a->ident ?? '');
    $note = (int) ($a->note ?? 0);
    $commentaire = trim((string) ($a->commentaire ?? ''));
    if (!$c || $note < 1 || $note > 5 || mb_strlen($commentaire) > 1000 || !preg_match('/^\d{1,18}$/', $cle)) {
        throw new ErreurApi(400, 'Choisissez une note de 1 à 5 étoiles.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    $l = lire_ligne('interventions', $cle, true);
    $d = $l && !$l['supprime'] ? $l['donnees'] : null;
    if (!$d || (string) champ($d, 'clientId') !== $c['cle']) {
        throw new ErreurApi(404, 'Intervention introuvable.', 'requete');
    }
    if (champ($d, 'statut') !== 'Terminée') {
        throw new ErreurApi(409, 'Vous pourrez évaluer le technicien une fois le travail terminé.', 'requete');
    }
    if (champ($d, 'evaluation')) {
        throw new ErreurApi(409, 'Vous avez déjà évalué cette intervention. Merci !', 'requete');
    }
    $d->evaluation = (object) ['note' => $note, 'commentaire' => $commentaire, 'le' => date('Y-m-d\TH:i')];
    ecrire_interne('interventions', $cle, $d, false);
    $pdo->commit();
    return true;
}

/** Avancement d'une demande vu par le client (même calcul que dans espace_client). */
function statut_demande_client(object $d, ?object $inter): string
{
    $statut = (string) (champ($d, 'statut') ?? (vrai(champ($d, 'traitee')) ? 'Prise en charge' : 'Reçue'));
    if ($inter && $statut !== 'Annulée') {
        $statut = DEPUIS_INTERVENTION[(string) champ($inter, 'statut')] ?? $statut;
    }
    return $statut;
}

/** Demande du client (verrouillée) et son intervention liée, ou erreur 404. */
function demande_du_client(object $a): array
{
    $c = client_du_code((string) ($a->code ?? ''));
    $cle = (string) ($a->ident ?? '');
    if (!$c || !preg_match('/^\d{1,18}$/', $cle)) {
        throw new ErreurApi(400, 'Réponse invalide.', 'requete');
    }
    $l = lire_ligne('demandes', $cle, true);
    $d = $l && !$l['supprime'] ? $l['donnees'] : null;
    if (!$d || (string) champ($d, 'clientId') !== $c['cle'] || champ($d, 'type') === 'avis') {
        throw new ErreurApi(404, 'Demande introuvable.', 'requete');
    }
    $li = champ($d, 'interventionId') !== null ? lire_ligne('interventions', (string) champ($d, 'interventionId'), true) : null;
    $inter = $li && !$li['supprime'] && (string) champ($li['donnees'], 'clientId') === $c['cle'] ? $li['donnees'] : null;
    return [$cle, $d, $li ? $li['cle'] : null, $inter];
}

/**
 * Depuis « Mes demandes », le client confirme le début (« en_cours ») ou la fin (« termine ») des travaux.
 * Si la demande a une intervention, c'est elle qui avance (la demande reprend son avancement).
 */
function suivi_demande(object $a): bool
{
    $etape = (string) ($a->etape ?? '');
    if (!in_array($etape, ['en_cours', 'termine'], true)) {
        throw new ErreurApi(400, 'Réponse invalide.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    [$cle, $d, $cleInter, $inter] = demande_du_client($a);
    $statut = statut_demande_client($d, $inter);
    if (in_array($statut, ['Terminée', 'Annulée'], true)) {
        throw new ErreurApi(409, 'Cette demande est déjà close.', 'requete');
    }
    $personne = champ($d, 'employeId') !== null || ($inter && (array) (champ($inter, 'technicienIds') ?? []));
    if (!$personne) {
        throw new ErreurApi(409, 'Personne n’est encore désigné pour cette demande.', 'requete');
    }
    if ($etape === 'en_cours' && $statut === 'En cours') {
        throw new ErreurApi(409, 'Le début des travaux est déjà confirmé.', 'requete');
    }
    $quand = date('Y-m-d\TH:i');
    if ($inter) {
        if (!champ($inter, 'arriveeLe')) {
            $inter->arriveeLe = $quand;
        }
        $inter->statut = $etape === 'en_cours' ? 'En cours' : 'Terminée';
        if ($etape === 'termine') {
            $inter->valideeLe = $quand;
            unset($inter->retourClient);
        }
        ecrire_interne('interventions', $cleInter, $inter, false);
    }
    if (!champ($d, 'debutLe')) {
        $d->debutLe = $quand;
    }
    $d->statut = $etape === 'en_cours' ? 'En cours' : 'Terminée';
    $d->traitee = true;
    if ($etape === 'termine') {
        $d->finLe = $quand;
    }
    ecrire_interne('demandes', $cle, $d, false);
    $pdo->commit();
    return true;
}

/** Le client note la personne qui a traité sa demande (sur l'intervention liée s'il y en a une). */
function evaluer_demande(object $a): bool
{
    $note = (int) ($a->note ?? 0);
    $commentaire = trim((string) ($a->commentaire ?? ''));
    if ($note < 1 || $note > 5 || mb_strlen($commentaire) > 1000) {
        throw new ErreurApi(400, 'Choisissez une note de 1 à 5 étoiles.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    [$cle, $d, $cleInter, $inter] = demande_du_client($a);
    if (statut_demande_client($d, $inter) !== 'Terminée') {
        throw new ErreurApi(409, 'Vous pourrez évaluer une fois le travail terminé.', 'requete');
    }
    if (champ($d, 'evaluation') || ($inter && champ($inter, 'evaluation'))) {
        throw new ErreurApi(409, 'Vous avez déjà donné votre avis. Merci !', 'requete');
    }
    $evaluation = (object) ['note' => $note, 'commentaire' => $commentaire, 'le' => date('Y-m-d\TH:i')];
    if ($inter) {
        $inter->evaluation = $evaluation;
        ecrire_interne('interventions', $cleInter, $inter, false);
    } else {
        $d->evaluation = $evaluation;
        ecrire_interne('demandes', $cle, $d, false);
    }
    $pdo->commit();
    return true;
}

/**
 * Le client demande l'établissement d'un contrat de maintenance depuis son espace.
 * La demande attend la vérification de l'équipe, qui complète les conditions puis la valide.
 */
function demander_contrat(object $a): array
{
    $c = client_du_code((string) ($a->code ?? ''));
    if (!$c) {
        throw new ErreurApi(400, 'Espace introuvable.', 'requete');
    }
    $texte = static fn (string $k, int $max) => trim(mb_substr((string) ($a->$k ?? ''), 0, $max));
    $equipement = $texte('equipement', 120);
    $equipements = $texte('equipements', 2000);
    $frequence = (int) ($a->frequenceMois ?? 0);
    if (mb_strlen($equipement) < 2 || !in_array($frequence, [1, 2, 3, 4, 6, 12], true)) {
        throw new ErreurApi(400, 'Indiquez les équipements à entretenir et la fréquence souhaitée.', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    $enAttente = array_filter(du_client('contrats', $c['cle']), static fn ($l) => champ($l['donnees'], 'etat') === 'Demandé');
    if (count($enAttente) >= 3) {
        throw new ErreurApi(429, 'Vous avez déjà des demandes de contrat en cours de vérification.', 'requete');
    }
    $id = (int) (microtime(true) * 1000) * 1000 + random_int(0, 999);
    $d = (object) array_filter([
        'id' => $id,
        'clientId' => champ($c['donnees'], 'id'),
        'equipement' => $equipement,
        'equipements' => $equipements,
        'frequenceMois' => $frequence,
        'prochaineDate' => date('Y-m-d'),
        'actif' => false,
        'note' => '',
        'etat' => 'Demandé',
        'demandeLe' => date('Y-m-d\TH:i'),
        'adresseSite' => $texte('adresseSite', 200),
        'representant' => $texte('representant', 120),
        'qualiteRepresentant' => $texte('qualiteRepresentant', 80),
        'ifuClient' => $texte('ifuClient', 40),
        'rccmClient' => $texte('rccmClient', 60),
        'messageClient' => $texte('message', 1000),
    ], static fn ($v) => $v !== '' && $v !== null);
    ecrire_interne('contrats', (string) $id, $d, false);
    $pdo->commit();
    return ['id' => $id];
}

/**
 * Le client signe son contrat dans son espace, après la signature du Prestataire.
 * Le contrat passe « Signé » et revient chez l'administrateur.
 */
function signer_contrat(object $a): bool
{
    $c = client_du_code((string) ($a->code ?? ''));
    $cle = (string) ($a->ident ?? '');
    $nom = trim(mb_substr((string) ($a->nom ?? ''), 0, 120));
    $qualite = trim(mb_substr((string) ($a->qualite ?? ''), 0, 80));
    $image = (string) ($a->image ?? '');
    if (!$c || !preg_match('/^\d{1,18}$/', $cle)) {
        throw new ErreurApi(400, 'Réponse invalide.', 'requete');
    }
    if (mb_strlen($nom) < 2 || strlen($image) > 300000 || !preg_match('#^data:image/png;base64,[A-Za-z0-9+/=]+$#', $image)) {
        throw new ErreurApi(400, 'Indiquez votre nom et signez dans le cadre.', 'requete');
    }
    if (!vrai($a->lu ?? false)) {
        throw new ErreurApi(400, 'Cochez la case « Lu et approuvé ».', 'requete');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    $l = lire_ligne('contrats', $cle, true);
    $d = $l && !$l['supprime'] ? $l['donnees'] : null;
    if (!$d || (string) champ($d, 'clientId') !== $c['cle']) {
        throw new ErreurApi(404, 'Contrat introuvable.', 'requete');
    }
    if (champ($d, 'etat') === 'Signé' || champ($d, 'signatureClient')) {
        throw new ErreurApi(409, 'Ce contrat est déjà signé.', 'requete');
    }
    if (champ($d, 'etat') !== 'Validé' || !champ($d, 'signatureAdmin')) {
        throw new ErreurApi(409, 'Ce contrat n’est pas encore prêt à être signé.', 'requete');
    }
    $d->signatureClient = (object) array_filter(
        ['nom' => $nom, 'qualite' => $qualite, 'image' => $image, 'le' => date('Y-m-d\TH:i')],
        static fn ($v) => $v !== '',
    );
    $d->etat = 'Signé';
    ecrire_interne('contrats', $cle, $d, false);
    $pdo->commit();
    return true;
}

// ---------------------------------------------------------------------------
// Code perdu : le client reçoit un code à 6 chiffres par SMS ou e-mail, puis un nouveau code d'accès.
// ---------------------------------------------------------------------------

/** Téléphone (8 derniers chiffres) ou e-mail, tel que comparé aux fiches clients. */
function contact_normalise(string $contact): array
{
    $contact = trim($contact);
    if (str_contains($contact, '@')) {
        $email = strtolower($contact);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120) {
            throw new ErreurApi(400, 'Adresse e-mail invalide.', 'requete');
        }
        return ['email', $email];
    }
    $chiffres = preg_replace('/\D/', '', $contact);
    if (strlen($chiffres) < 8 || strlen($chiffres) > 15) {
        throw new ErreurApi(400, 'Numéro de téléphone invalide.', 'requete');
    }
    return ['sms', substr($chiffres, -8)];
}

/** Fiches clients ouvertes (avec un code) qui correspondent à ce téléphone ou cet e-mail. */
function clients_du_contact(string $canal, string $valeur): array
{
    return array_values(array_filter(lignes_de('clients'), static function ($l) use ($canal, $valeur) {
        $d = $l['donnees'];
        if (!champ($d, 'codeAcces')) {
            return false;
        }
        return $canal === 'email'
            ? email_canonique((string) champ($d, 'email')) === email_canonique($valeur)
            : tel_canonique((string) champ($d, 'telephone')) === $valeur;
    }));
}

function masquer(string $canal, string $contact): string
{
    if ($canal === 'email') {
        [$nom, $domaine] = explode('@', $contact);
        return mb_substr($nom, 0, 1) . str_repeat('•', max(2, mb_strlen($nom) - 1)) . '@' . $domaine;
    }
    return '•• •• •• ' . substr(preg_replace('/\D/', '', $contact), -2);
}

/**
 * Étape 1 : envoie un code à 6 chiffres au téléphone ou à l'e-mail de la fiche client.
 * La réponse est la même que la fiche existe ou non (on ne dévoile pas qui est client).
 */
function code_perdu(string $contact): array
{
    [$canal, $valeur] = contact_normalise($contact);
    $ip = 'code-perdu-ip:' . ip_client();
    $cle = "code-perdu:$canal:$valeur";
    req('DELETE FROM tentatives WHERE quand < NOW() - INTERVAL 15 MINUTE');
    $parContact = (int) req('SELECT COUNT(*) FROM tentatives WHERE cle = ?', [$cle])->fetchColumn();
    $parIp = (int) req('SELECT COUNT(*) FROM tentatives WHERE cle = ?', [$ip])->fetchColumn();
    if ($parContact >= 3 || $parIp >= 6) {
        throw new ErreurApi(429, 'Trop de demandes : réessayez dans 15 minutes.', 'tentatives');
    }
    req('INSERT INTO tentatives (cle, quand) VALUES (?, NOW()), (?, NOW())', [$cle, $ip]);

    $clients = clients_du_contact($canal, $valeur);
    if ($clients) {
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        req(
            'INSERT INTO codes_verification (contact, empreinte, expire_le, essais) VALUES (?, ?, NOW() + INTERVAL 10 MINUTE, 0)
             ON DUPLICATE KEY UPDATE empreinte = VALUES(empreinte), expire_le = VALUES(expire_le), essais = 0',
            ["$canal:$valeur", hash('sha256', $code)],
        );
        $texte = "Cyberlink Afrique : votre code de vérification est $code. Il est valable 10 minutes. "
            . 'Ne le communiquez à personne.';
        $d = $clients[0]['donnees'];
        if ($canal === 'email') {
            envoyer_email(
                (string) champ($d, 'email'),
                "Votre code de vérification : $code",
                "Bonjour,\n\n$texte\n\nSi vous n'avez rien demandé, ignorez ce message : votre espace reste protégé.\n\nCyberlink Afrique",
            );
        } else {
            envoyer_sms((string) champ($d, 'telephone'), $texte);
        }
    } elseif ($canal === 'email' ? empty(config()['smtp']['hote']) && empty(config()['envoi_essai']) : empty(config()['sms']['url']) && empty(config()['envoi_essai'])) {
        // Pas de fiche, mais l'envoi n'est pas réglé : même message que si la fiche existait.
        throw new EnvoiIndisponible($canal);
    }
    return ['canal' => $canal, 'masque' => masquer($canal, $canal === 'email' ? $valeur : $contact)];
}

/** Étape 2 : le bon code à 6 chiffres donne un nouveau code d'accès (l'ancien ne marche plus). */
function verifier_code(string $contact, string $code): array
{
    [$canal, $valeur] = contact_normalise($contact);
    $cle = "$canal:$valeur";
    $pdo = bd();
    $pdo->beginTransaction();
    $v = req('SELECT empreinte, essais FROM codes_verification WHERE contact = ? AND expire_le > NOW() FOR UPDATE', [$cle])->fetch();
    if (!$v || $v['essais'] >= 5) {
        $pdo->commit();
        throw new ErreurApi(400, 'Code expiré : demandez-en un nouveau.', 'code');
    }
    if (!hash_equals($v['empreinte'], hash('sha256', preg_replace('/\D/', '', $code)))) {
        req('UPDATE codes_verification SET essais = essais + 1 WHERE contact = ?', [$cle]);
        $pdo->commit();
        throw new ErreurApi(400, $v['essais'] >= 4 ? 'Code expiré : demandez-en un nouveau.' : 'Code incorrect.', 'code');
    }
    req('DELETE FROM codes_verification WHERE contact = ?', [$cle]);
    $espaces = [];
    foreach (clients_du_contact($canal, $valeur) as $l) {
        $d = $l['donnees'];
        $d->codeAcces = nouveau_code();
        ecrire_interne('clients', $l['cle'], $d, false);
        $espaces[] = ['nom' => (string) champ($d, 'nom'), 'code' => $d->codeAcces];
    }
    $pdo->commit();
    return ['espaces' => $espaces];
}

// ---------------------------------------------------------------------------
// Codes de connexion et mots de passe.
// ---------------------------------------------------------------------------

/**
 * L'administrateur crée un code de connexion pour un compte autorisé (valable 3 jours).
 * La personne s'en sert pour sa première connexion, ou pour choisir un nouveau mot de passe.
 */
function code_connexion(object $a): array
{
    if (!a_droit('admin')) {
        refus('Réservé à l’administrateur.');
    }
    $email = email_valide($a->email ?? '');
    if (!req('SELECT 1 FROM membres WHERE email = ?', [$email])->fetchColumn()) {
        throw new ErreurApi(400, 'Autorisez d’abord cette adresse.', 'requete');
    }
    $code = creer_code_connexion($email, 3 * 24 * 60);
    $m = req('SELECT nom, role, droits FROM membres WHERE email = ?', [$email])->fetch();
    $droits = json_decode($m['droits'] ?? '[]', true) ?: [];
    $lien = adresse_site() . ($m['role'] !== 'admin' && $droits === ['technicien'] ? '#/membre' : '#gestion');
    email_plus_tard(
        $email,
        "Votre code de connexion : $code",
        'Bonjour' . ($m['nom'] ? ' ' . $m['nom'] : '') . ",\n\nVoici votre accès Cyberlink Afrique.\n"
        . "1. Ouvrez $lien\n2. Touchez « J’ai un code de connexion »\n3. Adresse : $email — Code : $code\n"
        . "4. Choisissez votre mot de passe.\n\nLe code est valable 72 heures et ne sert qu’une fois. Ne le transmettez à personne.",
    );
    return ['code' => $code, 'heures' => 72, 'email' => email_actif()];
}

/**
 * Mot de passe oublié : un code valable 30 minutes est envoyé par e-mail, si l'envoi d'e-mails est réglé.
 * La réponse est la même que l'adresse soit connue ou non (on ne dévoile pas qui a un compte).
 */
function mot_de_passe_oublie(object $a): array
{
    $email = email_valide($a->email ?? '');
    $parEmail = !empty(config()['envoi_essai']) || !empty(config()['smtp']['hote']);
    if (!$parEmail) {
        return ['email' => false];
    }
    $cle = "oubli:$email";
    verifier_tentatives($cle);
    noter_echec($cle); // chaque demande compte : 8 au plus par quart d'heure
    $connu = req(
        'SELECT 1 FROM comptes c JOIN membres m ON m.email = c.email WHERE c.email = ? AND m.actif = 1',
        [$email],
    )->fetchColumn();
    if ($connu) {
        $code = creer_code_connexion($email, 30);
        envoyer_email(
            $email,
            "Votre code de connexion : $code",
            "Bonjour,\n\nVoici votre code pour choisir un nouveau mot de passe : $code\n"
            . "Il est valable 30 minutes. Ne le communiquez à personne.\n\n"
            . "Si vous n'avez rien demandé, ignorez ce message : votre mot de passe actuel reste valable.\n\nCyberlink Afrique",
        );
    }
    return ['email' => true];
}

/** Changer son mot de passe (en connaissant l'actuel) ; les autres appareils sont déconnectés. */
function changer_mot_de_passe(object $a): array
{
    $moi = moi();
    if (!$moi) {
        throw new ErreurApi(401, 'Session expirée : reconnectez-vous.', 'jeton');
    }
    $nouveau = mot_de_passe_valide($a->nouveau ?? '');
    verifier_tentatives($moi['email']);
    $actuel = req('SELECT mot_de_passe FROM comptes WHERE id = ?', [$moi['id']])->fetchColumn();
    if (!password_verify((string) ($a->actuel ?? ''), (string) $actuel)) {
        noter_echec($moi['email']);
        throw new ErreurApi(400, 'Mot de passe actuel incorrect.', 'identifiants');
    }
    req('UPDATE comptes SET mot_de_passe = ? WHERE id = ?', [password_hash($nouveau, PASSWORD_DEFAULT), $moi['id']]);
    return deconnecter_autres();
}

/** Ferme les sessions ouvertes sur les autres appareils (celle-ci reste ouverte). */
function deconnecter_autres(): array
{
    $moi = moi();
    if (!$moi) {
        throw new ErreurApi(401, 'Session expirée : reconnectez-vous.', 'jeton');
    }
    $n = req('DELETE FROM jetons WHERE compte_id = ? AND empreinte <> ?', [$moi['id'], $moi['empreinte']])->rowCount();
    return ['fermees' => $n];
}

/** État du compte connecté : adresse prouvée ou non (pour expliquer quoi faire à l'écran). */
function etat_compte(): array
{
    $moi = moi();
    return ['connecte' => (bool) $moi, 'verifie' => (bool) ($moi['verifie'] ?? false)];
}

// ---------------------------------------------------------------------------
// Code OTP d'inscription (6 chiffres, 10 minutes) : par e-mail, puis par SMS quand l'API sera branchée.
// ---------------------------------------------------------------------------

/** Envoie un code OTP à cet e-mail (ou ce téléphone) pour créer un espace client ou membre. */
function envoyer_otp(string $contact, string $objet): array
{
    [$canal, $valeur] = contact_normalise($contact);
    $config = config();
    $pret = !empty($config['envoi_essai']) || ($canal === 'email' ? !empty($config['smtp']['hote']) : !empty($config['sms']['url']));
    if (!$pret) {
        throw new ErreurApi(
            503,
            $canal === 'email'
                ? 'L’envoi du code par e-mail n’est pas encore activé. Contactez-nous sur WhatsApp.'
                : 'L’envoi du code par SMS n’est pas encore activé : utilisez votre adresse e-mail.',
            'envoi',
        );
    }
    $cle = "otp:$canal:$valeur";
    $ip = 'otp-ip:' . ip_client();
    req('DELETE FROM tentatives WHERE quand < NOW() - INTERVAL 15 MINUTE');
    $parContact = (int) req('SELECT COUNT(*) FROM tentatives WHERE cle = ?', [$cle])->fetchColumn();
    $parIp = (int) req('SELECT COUNT(*) FROM tentatives WHERE cle = ?', [$ip])->fetchColumn();
    if ($parContact >= 3 || $parIp >= 10) {
        throw new ErreurApi(429, 'Trop de codes demandés : réessayez dans 15 minutes.', 'tentatives');
    }
    req('INSERT INTO tentatives (cle, quand) VALUES (?, NOW()), (?, NOW())', [$cle, $ip]);

    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    req(
        'INSERT INTO codes_verification (contact, empreinte, expire_le, essais) VALUES (?, ?, NOW() + INTERVAL 10 MINUTE, 0)
         ON DUPLICATE KEY UPDATE empreinte = VALUES(empreinte), expire_le = VALUES(expire_le), essais = 0',
        [$cle, hash('sha256', $code)],
    );
    $pour = match ($objet) {
        'membre' => 'créer votre espace membre',
        'mdp' => 'choisir le mot de passe de votre espace client',
        default => 'créer votre espace client',
    };
    $texte = "Cyberlink Afrique : votre code de vérification est $code. Il sert à $pour "
        . 'et reste valable 10 minutes. Ne le communiquez à personne.';
    if ($canal === 'email') {
        $titre = 'Votre code de vérification';
        envoyer_email(
            $valeur,
            "$code est votre code de vérification Cyberlink Afrique",
            "Bonjour,\n\n$texte\n\nSi vous n'avez rien demandé, ignorez ce message.",
            mise_en_page(
                $titre,
                '<p style="margin:0 0 16px">Bonjour,</p><p style="margin:0 0 20px">Voici votre code pour ' . h($pour) . ' :</p>'
                . '<p style="margin:0 0 20px;padding:18px;background:#eceffa;border-radius:12px;text-align:center;font-family:Consolas,monospace;'
                . 'font-size:34px;font-weight:bold;letter-spacing:.35em;color:#0d1647">' . $code . '</p>'
                . '<p style="margin:0 0 16px">Il est valable <b>10 minutes</b> et ne sert qu’une fois. Ne le communiquez à personne, '
                . 'même à quelqu’un qui se présente comme membre de notre équipe.</p>'
                . '<p style="margin:0 0 16px;font-size:14px;color:#5d6670">Si vous n’avez rien demandé, ignorez simplement ce message.</p>',
            ),
        );
    } else {
        envoyer_sms($contact, $texte);
    }
    return ['canal' => $canal, 'masque' => masquer($canal, $canal === 'email' ? $valeur : $contact)];
}

/** Vérifie le code OTP de ce contact et le consomme (5 essais). À appeler dans une transaction. */
function consommer_otp(string $contact, string $code): void
{
    if (trim($code) === '') {
        throw new ErreurApi(400, 'Entrez le code de vérification reçu par e-mail.', 'code');
    }
    [$canal, $valeur] = contact_normalise($contact);
    $cle = "otp:$canal:$valeur";
    $v = req('SELECT empreinte, essais FROM codes_verification WHERE contact = ? AND expire_le > NOW() FOR UPDATE', [$cle])->fetch();
    if (!$v || $v['essais'] >= 5) {
        throw new ErreurApi(400, 'Code expiré : demandez un nouveau code.', 'code');
    }
    if (!hash_equals($v['empreinte'], hash('sha256', preg_replace('/\D/', '', $code)))) {
        req('UPDATE codes_verification SET essais = essais + 1 WHERE contact = ?', [$cle]);
        bd()->commit();
        bd()->beginTransaction(); // l'appelant termine sa transaction comme prévu
        throw new ErreurApi(400, $v['essais'] >= 4 ? 'Code expiré : demandez un nouveau code.' : 'Code incorrect.', 'code');
    }
    req('DELETE FROM codes_verification WHERE contact = ?', [$cle]);
}

/** Identifiants du client : son e-mail et son mot de passe ouvrent l'espace de sa fiche. */
function enregistrer_mdp_client(string $email, string $mdp, string $cle): void
{
    req(
        'INSERT INTO comptes_clients (email, mot_de_passe, client_cle) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE mot_de_passe = VALUES(mot_de_passe), client_cle = VALUES(client_cle)',
        [$email, password_hash($mdp, PASSWORD_DEFAULT), $cle],
    );
}

/** Fiche client reliée à ces identifiants (avec un code d'accès : on en crée un s'il manque). */
function fiche_du_compte_client(string $cle): ?array
{
    $l = lire_ligne('clients', $cle, true);
    if (!$l || $l['supprime'] || !$l['donnees']) {
        return null;
    }
    if (!champ($l['donnees'], 'codeAcces')) {
        $l['donnees']->codeAcces = nouveau_code();
        ecrire_interne('clients', $cle, $l['donnees'], false);
    }
    return $l;
}

/** Connexion du client avec son e-mail et son mot de passe : renvoie son code d'espace. */
function connexion_client(object $a): array
{
    $email = email_valide($a->email ?? '');
    $cle = "client:$email";
    verifier_tentatives($cle);
    $c = req('SELECT mot_de_passe, client_cle FROM comptes_clients WHERE email = ?', [$email])->fetch();
    if (!$c || !password_verify((string) ($a->motDePasse ?? ''), $c['mot_de_passe'])) {
        noter_echec($cle);
        throw new ErreurApi(400, 'E-mail ou mot de passe incorrect.', 'identifiants');
    }
    $pdo = bd();
    $pdo->beginTransaction();
    $l = fiche_du_compte_client($c['client_cle']);
    $pdo->commit();
    if (!$l) {
        throw new ErreurApi(404, 'Votre espace a été fermé. Contactez-nous sur WhatsApp.', 'requete');
    }
    oublier_echecs($cle);
    return ['code' => (string) champ($l['donnees'], 'codeAcces')];
}

/**
 * Mot de passe oublié, ou premier mot de passe d'un client déjà inscrit : le code OTP reçu
 * à l'adresse de sa fiche prouve que c'est bien lui. Renvoie son code d'espace.
 */
function mdp_client(object $a): array
{
    $email = email_valide($a->email ?? '');
    $mdp = mot_de_passe_valide($a->motDePasse ?? '');
    $pdo = bd();
    $pdo->beginTransaction();
    consommer_otp($email, (string) ($a->otp ?? ''));
    $cle = req('SELECT client_cle FROM comptes_clients WHERE email = ?', [$email])->fetchColumn();
    if ($cle === false) {
        $fiche = clients_du_contact('email', $email)[0] ?? null;
        foreach ($fiche ? [] : lignes_de('clients') as $l) {
            if (strtolower(trim((string) champ($l['donnees'], 'email'))) === $email) {
                $fiche = $l;
                break;
            }
        }
        if (!$fiche) {
            $pdo->commit();
            throw new ErreurApi(404, 'Aucun espace client avec cette adresse : créez votre espace.', 'inconnu');
        }
        $cle = $fiche['cle'];
    }
    $l = fiche_du_compte_client((string) $cle);
    if (!$l) {
        $pdo->commit();
        throw new ErreurApi(404, 'Votre espace a été fermé. Contactez-nous sur WhatsApp.', 'requete');
    }
    enregistrer_mdp_client($email, $mdp, (string) $cle);
    $pdo->commit();
    email_plus_tard(
        $email,
        'Votre mot de passe a été changé',
        'Bonjour ' . champ($l['donnees'], 'nom') . ",\n\nLe mot de passe de votre espace client vient d’être changé.\n\n"
        . 'Si ce n’est pas vous, contactez-nous immédiatement.',
        null,
        ['Ouvrir mon espace', adresse_site() . '#/espace'],
    );
    return ['code' => (string) champ($l['donnees'], 'codeAcces')];
}

/** E-mail de bienvenue au client : ses identifiants, son code personnel et ce qu'il peut faire. */
function email_espace_client(string $email, string $nom, string $code, bool $retrouve, bool $avecMdp = true): void
{
    $lisible = substr($code, 0, 5) . '-' . substr($code, 5);
    $lien = adresse_site() . '#/espace';
    $titre = $retrouve ? 'Votre espace client est prêt' : 'Bienvenue chez Cyberlink Afrique';
    $texte = "Bonjour $nom,\n\n"
        . ($retrouve ? 'Votre espace client Cyberlink Afrique est prêt.' : 'Votre compte client Cyberlink Afrique est créé. Merci de votre confiance.')
        . "\n\nVos identifiants :\n- E-mail : $email\n- Mot de passe : "
        . ($avecMdp ? 'celui que vous avez choisi' : 'à choisir avec « Mot de passe oublié » sur la page de connexion') . "\n- Code personnel (accès rapide) : $lisible\n\n"
        . "Votre espace : $lien\n\nVous pouvez y suivre vos demandes, vos devis, vos rendez-vous et l’arrivée de votre technicien.\n\n"
        . 'Ne communiquez jamais votre mot de passe : notre équipe ne vous le demandera jamais.';
    $ligne = static fn (string $k, string $v): string => '<tr><td style="padding:6px 0;color:#5d6670;width:150px">' . h($k)
        . '</td><td style="padding:6px 0;font-weight:bold">' . $v . '</td></tr>';
    $contenu = '<p style="margin:0 0 16px">Bonjour <b>' . h($nom) . '</b>,</p>'
        . '<p style="margin:0 0 20px">' . ($retrouve
            ? 'Votre espace client Cyberlink Afrique est prêt. Vous pouvez désormais vous connecter avec vos identifiants.'
            : 'Votre compte client est créé. Merci de votre confiance : nous sommes heureux de vous compter parmi nos clients.') . '</p>'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px;background:#eceffa;border-radius:12px">'
        . '<tr><td style="padding:18px 22px"><p style="margin:0 0 8px;font-size:13px;font-weight:bold;letter-spacing:.06em;color:#2b3990;text-transform:uppercase">Vos identifiants</p>'
        . '<table role="presentation" cellspacing="0" cellpadding="0" style="font-size:15px">'
        . $ligne('E-mail', h($email))
        . $ligne('Mot de passe', '<span style="font-weight:normal">' . ($avecMdp
            ? 'celui que vous avez choisi'
            : 'à choisir avec « Mot de passe oublié » sur la page de connexion') . '</span>')
        . $ligne('Code personnel', '<span style="font-family:Consolas,monospace;font-size:18px;letter-spacing:.12em;color:#0d1647">' . h($lisible) . '</span>')
        . '</table></td></tr></table>'
        . '<p style="margin:0 0 10px"><b>Dans votre espace, vous pouvez :</b></p>'
        . '<ul style="margin:0 0 20px;padding-left:20px">'
        . '<li>demander un devis, une maintenance ou une assistance ;</li>'
        . '<li>suivre vos demandes, vos devis et vos rendez-vous ;</li>'
        . '<li>savoir quel technicien vient chez vous et valider la fin des travaux ;</li>'
        . '<li>signer et télécharger vos contrats de maintenance.</li></ul>'
        . '<p style="margin:0 0 16px;font-size:14px;color:#5d6670">Le code personnel permet d’ouvrir votre espace en un instant depuis n’importe quel téléphone. '
        . 'Ne communiquez jamais votre mot de passe : notre équipe ne vous le demandera jamais.</p>';
    email_plus_tard($email, $titre, $texte, mise_en_page($titre, $contenu, ['Ouvrir mon espace client', $lien]));
}

// ---------------------------------------------------------------------------
// Localisation du client (GPS de son téléphone), transmise au technicien et à l'équipe.
// ---------------------------------------------------------------------------

/** Point GPS vérifié : latitude, longitude, précision et repère facultatif. */
function position_valide(mixed $p): object
{
    $lat = is_numeric($p->lat ?? null) ? (float) $p->lat : null;
    $lng = is_numeric($p->lng ?? null) ? (float) $p->lng : null;
    if ($lat === null || $lng === null || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180 || ($lat == 0 && $lng == 0)) {
        throw new ErreurApi(400, 'Position invalide : réessayez.', 'requete');
    }
    $precision = is_numeric($p->precision ?? null) ? (int) round(min(100000, max(0, (float) $p->precision))) : null;
    $repere = mb_substr(trim((string) ($p->repere ?? '')), 0, 200);
    return (object) array_filter([
        'lat' => round($lat, 6),
        'lng' => round($lng, 6),
        'precision' => $precision,
        'repere' => $repere === '' ? null : $repere,
        'le' => date('c'),
    ], static fn ($v) => $v !== null);
}

/** Le client enregistre sa localisation : elle apparaît chez le technicien affecté et dans la gestion. */
function position_client(object $a): array
{
    $pdo = bd();
    $pdo->beginTransaction();
    $c = client_du_code((string) ($a->code ?? ''));
    if (!$c) {
        $pdo->rollBack();
        throw new ErreurApi(404, 'Espace introuvable : reconnectez-vous.', 'requete');
    }
    $position = position_valide($a->position ?? null);
    $c['donnees']->position = $position;
    ecrire_interne('clients', $c['cle'], $c['donnees'], false);
    $pdo->commit();
    return ['position' => $position];
}
