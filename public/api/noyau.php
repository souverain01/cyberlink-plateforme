<?php
/*
 * Base en ligne de Cyberlink Afrique : PHP + MySQL (Laragon).
 *
 * Reprend exactement les règles de l'ancienne base Supabase :
 *  - une seule table « enregistrements » qui contient toutes les données de l'application ;
 *  - un numéro d'ordre (seq) à chaque modification, pour que chaque appareil récupère ce qui a changé ;
 *  - les comptes autorisés et leurs droits (table « membres ») ;
 *  - qui peut lire et modifier quoi, les factures émises intouchables, le stock qui bouge avec les ventes,
 *    les prix d'achat jamais envoyés aux comptes sans ce droit.
 */
declare(strict_types=1);

const VERSION_BASE = 4;
const JSON_SORTIE = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE;
/** Avancement d'une demande repris de l'intervention liée (espace client). */
const DEPUIS_INTERVENTION = [
    'À planifier' => 'Prise en charge',
    'Planifiée' => 'Planifiée',
    'En cours' => 'En cours',
    'Terminée' => 'Terminée',
    'Annulée' => 'Annulée',
];

/** Colonnes que l'application peut lire ou filtrer, par table. */
const COLONNES = [
    'enregistrements' => ['tbl', 'cle', 'donnees', 'supprime', 'seq'],
    'membres' => ['email', 'nom', 'role', 'droits', 'actif', 'employe'],
];


/** Erreur renvoyée à l'application (statut HTTP + code). */
class ErreurApi extends Exception
{
    public function __construct(public int $statut, string $message, public string $codeApi = 'refus')
    {
        parent::__construct($message);
    }
}

function refus(string $message): never
{
    throw new ErreurApi(403, $message, 'refus');
}

function config(): array
{
    static $c = null;
    if ($c === null) {
        $c = require __DIR__ . '/config.php';
        $local = __DIR__ . '/config.local.php';
        if (is_file($local)) {
            $c = array_merge($c, require $local);
        }
    }
    return $c;
}

// ---------------------------------------------------------------------------
// Connexion et création des tables (automatique à la première utilisation).
// ---------------------------------------------------------------------------

function bd(): PDO
{
    static $pdo = null;
    if ($pdo) {
        return $pdo;
    }
    $c = config();
    $pdo = new PDO(
        "mysql:host={$c['hote']};port={$c['port']};charset=utf8mb4",
        $c['utilisateur'],
        $c['mot_de_passe'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ],
    );
    $base = str_replace('`', '', $c['base']);
    $marque = __DIR__ . '/.installe-v' . VERSION_BASE . '-' . md5($base);
    if (!is_file($marque)) {
        $pdo->exec("CREATE DATABASE IF NOT EXISTS `$base` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    }
    $pdo->exec("USE `$base`");
    if (!is_file($marque)) {
        installer($pdo);
        @file_put_contents($marque, date('c'));
    }
    return $pdo;
}

function installer(PDO $pdo): void
{
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS enregistrements (
          tbl        VARCHAR(40)  CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
          cle        VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
          donnees    JSON NULL,
          supprime   TINYINT(1) NOT NULL DEFAULT 0,
          seq        BIGINT UNSIGNED NOT NULL,
          modifie_le DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (tbl, cle),
          KEY enregistrements_seq (seq)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        SQL);
    $pdo->exec("CREATE TABLE IF NOT EXISTS compteurs (nom VARCHAR(40) PRIMARY KEY, valeur BIGINT UNSIGNED NOT NULL) ENGINE=InnoDB");
    $pdo->exec("INSERT IGNORE INTO compteurs (nom, valeur) VALUES ('seq', 0)");
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS membres (
          email   VARCHAR(191) NOT NULL PRIMARY KEY,
          nom     VARCHAR(191) NOT NULL DEFAULT '',
          role    VARCHAR(20)  NOT NULL DEFAULT 'membre',
          droits  JSON NULL,
          actif   TINYINT(1) NOT NULL DEFAULT 1,
          employe VARCHAR(40) NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        SQL);
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS comptes (
          id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          email        VARCHAR(191) NOT NULL UNIQUE,
          mot_de_passe VARCHAR(255) NOT NULL,
          verifie      TINYINT(1) NOT NULL DEFAULT 1,
          cree_le      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        SQL);
    // « verifie » : l'adresse e-mail est prouvée (Google, code de connexion de l'administrateur,
    // inscription acceptée). Les comptes créés avant ce contrôle sont considérés comme vérifiés.
    if (!$pdo->query("SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
                      AND table_name = 'comptes' AND column_name = 'verifie'")->fetchColumn()) {
        $pdo->exec('ALTER TABLE comptes ADD COLUMN verifie TINYINT(1) NOT NULL DEFAULT 1 AFTER mot_de_passe');
    }
    // Identifiants des clients (e-mail + mot de passe) : ouvrent l'espace client de leur fiche.
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS comptes_clients (
          email        VARCHAR(191) NOT NULL PRIMARY KEY,
          mot_de_passe VARCHAR(255) NOT NULL,
          client_cle   VARCHAR(191) NOT NULL,
          cree_le      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        SQL);
    // Codes de connexion : donnés par l'administrateur (première connexion, mot de passe perdu)
    // ou envoyés par e-mail (« Mot de passe oublié »). Seule l'empreinte est gardée.
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS codes_connexion (
          email     VARCHAR(191) NOT NULL PRIMARY KEY,
          empreinte CHAR(64) NOT NULL,
          expire_le DATETIME NOT NULL,
          essais    INT NOT NULL DEFAULT 0
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        SQL);
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS jetons (
          empreinte CHAR(64) NOT NULL PRIMARY KEY,
          compte_id INT UNSIGNED NOT NULL,
          expire_le DATETIME NOT NULL,
          KEY jetons_compte (compte_id),
          CONSTRAINT jetons_compte_fk FOREIGN KEY (compte_id) REFERENCES comptes (id) ON DELETE CASCADE
        ) ENGINE=InnoDB
        SQL);
    // Codes à 6 chiffres envoyés par SMS ou e-mail pour retrouver son espace client.
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS codes_verification (
          contact   VARCHAR(191) NOT NULL PRIMARY KEY,
          empreinte CHAR(64) NOT NULL,
          expire_le DATETIME NOT NULL,
          essais    INT NOT NULL DEFAULT 0
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        SQL);
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS tentatives (
          cle   VARCHAR(191) NOT NULL,
          quand DATETIME NOT NULL,
          KEY tentatives_cle (cle, quand)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        SQL);
}

/** Exécute une requête préparée. */
function req(string $sql, array $params = []): PDOStatement
{
    $s = bd()->prepare($sql);
    $s->execute($params);
    return $s;
}

// ---------------------------------------------------------------------------
// Comptes et sessions.
// ---------------------------------------------------------------------------

/** Compte connecté (d'après le jeton envoyé par l'application), ou null pour un visiteur. */
function moi(): ?array
{
    static $lu = false;
    static $compte = null;
    if ($lu) {
        return $compte;
    }
    $lu = true;
    $jeton = $_SERVER['HTTP_X_JETON'] ?? '';
    if ($jeton === '') {
        return null;
    }
    $empreinte = hash('sha256', $jeton);
    $ligne = req(
        'SELECT c.id, c.email, c.verifie, j.expire_le FROM jetons j JOIN comptes c ON c.id = j.compte_id
         WHERE j.empreinte = ? AND j.expire_le > NOW()',
        [$empreinte],
    )->fetch();
    if (!$ligne) {
        throw new ErreurApi(401, 'Session expirée : reconnectez-vous.', 'jeton');
    }
    // Session prolongée à chaque utilisation (au plus une fois par jour).
    $jours = (int) config()['duree_session_jours'];
    if (strtotime($ligne['expire_le']) < time() + ($jours - 1) * 86400) {
        req('UPDATE jetons SET expire_le = NOW() + INTERVAL ? DAY WHERE empreinte = ?', [$jours, $empreinte]);
    }
    $compte = [
        'id' => (string) $ligne['id'],
        'email' => strtolower($ligne['email']),
        'verifie' => (bool) $ligne['verifie'],
        'empreinte' => $empreinte,
    ];
    return $compte;
}

function mon_email(): string
{
    return moi()['email'] ?? '';
}

/** Droits du compte connecté (null si le compte n'est pas autorisé ou est bloqué). */
function mes_droits(): ?array
{
    static $cache = [];
    $email = mon_email();
    // Adresse pas encore prouvée : aucun droit, même si l'e-mail est autorisé (voir « verifie »).
    if ($email === '' || !moi()['verifie']) {
        return null;
    }
    if (!array_key_exists($email, $cache)) {
        $m = req('SELECT role, droits FROM membres WHERE email = ? AND actif = 1', [$email])->fetch();
        $cache[$email] = !$m ? null : ($m['role'] === 'admin' ? ['admin'] : (json_decode($m['droits'] ?? '[]', true) ?: []));
    }
    return $cache[$email];
}

function a_droit(string $d): bool
{
    $droits = mes_droits();
    return $droits !== null && (in_array('admin', $droits, true) || in_array($d, $droits, true));
}

function est_membre(): bool
{
    return mes_droits() !== null;
}

/** Fiche employé du compte connecté (null si pas encore validé ou bloqué). */
function mon_employe(): ?string
{
    $email = mon_email();
    if ($email === '' || !moi()['verifie']) {
        return null;
    }
    $e = req('SELECT employe FROM membres WHERE email = ? AND actif = 1', [$email])->fetchColumn();
    return $e === false || $e === null || $e === '' ? null : (string) $e;
}

/** Crée une session et renvoie ce que l'application garde sur l'appareil. */
function ouvrir_session(int $compteId, string $email): array
{
    $jeton = bin2hex(random_bytes(32));
    req('INSERT INTO jetons (empreinte, compte_id, expire_le) VALUES (?, ?, NOW() + INTERVAL ? DAY)', [
        hash('sha256', $jeton),
        $compteId,
        (int) config()['duree_session_jours'],
    ]);
    // Ménage : sessions expirées.
    req('DELETE FROM jetons WHERE expire_le < NOW()');
    return ['session' => ['access_token' => $jeton, 'user' => ['id' => (string) $compteId, 'email' => $email]]];
}

/**
 * Adresse IP du visiteur. Derrière un proxy de confiance (Cloudflare, hébergeur) réglé dans
 * « proxys », on lit X-Forwarded-For ; sinon l'en-tête est ignoré (il peut être inventé).
 */
function ip_client(): string
{
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    $proxys = (array) (config()['proxys'] ?? []);
    if ($proxys && in_array($ip, $proxys, true) && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $liste = array_map('trim', explode(',', (string) $_SERVER['HTTP_X_FORWARDED_FOR']));
        $vrai = end($liste);
        if (filter_var($vrai, FILTER_VALIDATE_IP)) {
            return $vrai;
        }
    }
    return $ip;
}

/**
 * Bloque temporairement après trop d'essais ratés. Le blocage vise surtout le couple
 * adresse + appareil (IP) : un inconnu ne peut pas bloquer l'accès du vrai propriétaire
 * en ratant exprès quelques essais ; un plafond plus haut par adresse arrête les attaques réparties.
 */
function verifier_tentatives(string $email): void
{
    $ip = 'ip:' . ip_client();
    req('DELETE FROM tentatives WHERE quand < NOW() - INTERVAL 15 MINUTE');
    $nombre = static fn (string $cle): int => (int) req('SELECT COUNT(*) FROM tentatives WHERE cle = ?', [$cle])->fetchColumn();
    if ($nombre(cle_couple($email)) >= 8 || $nombre($ip) >= 30 || $nombre($email) >= 60) {
        throw new ErreurApi(429, 'Trop d’essais : réessayez dans 15 minutes.', 'tentatives');
    }
}

function cle_couple(string $email): string
{
    return 'couple:' . hash('sha256', $email . '|' . ip_client());
}

function noter_echec(string $email): void
{
    req('INSERT INTO tentatives (cle, quand) VALUES (?, NOW()), (?, NOW()), (?, NOW())', [$email, 'ip:' . ip_client(), cle_couple($email)]);
}

/** Réussite : on efface les échecs de cette adresse depuis cet appareil. */
function oublier_echecs(string $email): void
{
    req('DELETE FROM tentatives WHERE cle IN (?, ?)', [$email, cle_couple($email)]);
}

function email_valide(mixed $email): string
{
    $email = strtolower(trim((string) $email));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 191) {
        throw new ErreurApi(400, 'Adresse e-mail invalide.', 'requete');
    }
    return $email;
}

/**
 * Forme de comparaison d'une adresse e-mail, pour la règle « une adresse = un seul compte » :
 * minuscules, sans « +étiquette », et pour Gmail sans les points (ils mènent à la même boîte).
 */
function email_canonique(string $email): string
{
    $email = strtolower(trim($email));
    if (!str_contains($email, '@')) {
        return $email;
    }
    [$nom, $domaine] = explode('@', $email, 2);
    $nom = explode('+', $nom, 2)[0];
    if (in_array($domaine, ['gmail.com', 'googlemail.com'], true)) {
        [$nom, $domaine] = [str_replace('.', '', $nom), 'gmail.com'];
    }
    return "$nom@$domaine";
}

/** Forme de comparaison d'un téléphone (« un numéro = un seul compte ») : ses 8 derniers chiffres, '' s'il en a moins. */
function tel_canonique(string $tel): string
{
    $chiffres = preg_replace('/\D/', '', $tel);
    return strlen($chiffres) >= 8 ? substr($chiffres, -8) : '';
}

/** Compte de l'équipe déjà créé pour la même adresse écrite autrement (points Gmail, +étiquette). */
function compte_jumeau(string $email): ?array
{
    $canon = email_canonique($email);
    foreach (req('SELECT id, email FROM comptes')->fetchAll() as $c) {
        if ($c['email'] !== $email && email_canonique($c['email']) === $canon) {
            return $c;
        }
    }
    return null;
}

function connexion(object $c): array
{
    $email = email_valide($c->email ?? '');
    verifier_tentatives($email);
    $compte = req('SELECT id, mot_de_passe FROM comptes WHERE email = ?', [$email])->fetch();
    if (!$compte || !password_verify((string) ($c->motDePasse ?? ''), $compte['mot_de_passe'])) {
        noter_echec($email);
        throw new ErreurApi(400, 'E-mail ou mot de passe incorrect.', 'identifiants');
    }
    if (password_needs_rehash($compte['mot_de_passe'], PASSWORD_DEFAULT)) {
        req('UPDATE comptes SET mot_de_passe = ? WHERE id = ?', [password_hash((string) $c->motDePasse, PASSWORD_DEFAULT), $compte['id']]);
    }
    oublier_echecs($email);
    return ouvrir_session((int) $compte['id'], $email);
}

/**
 * Création du compte (« Première connexion ») : la personne choisit son mot de passe.
 * Le compte ne voit rien tant que l'administrateur ne l'a pas autorisé (table membres),
 * sauf l'espace membre où il peut demander son inscription.
 * Le tout premier compte créé, quand il n'y a encore aucun administrateur, devient administrateur.
 */
function inscription(object $c): array
{
    $email = email_valide($c->email ?? '');
    $mdp = mot_de_passe_valide($c->motDePasse ?? '');
    $code = trim((string) ($c->code ?? ''));
    verifier_tentatives($email);
    $pdo = bd();
    $pdo->beginTransaction();
    $compte = req('SELECT id FROM comptes WHERE email = ? FOR UPDATE', [$email])->fetchColumn();
    // Une adresse = un seul compte, même écrite autrement (ex. prenom.nom@gmail.com et prenomnom@gmail.com).
    if ($compte === false && ($jumeau = compte_jumeau($email))) {
        $pdo->rollBack();
        throw new ErreurApi(
            409,
            "Cette adresse a déjà un compte, enregistré sous {$jumeau['email']} : connectez-vous avec cette adresse "
            . '(ou « Mot de passe oublié »).',
            'existe',
        );
    }

    // Avec le code donné par l'administrateur (ou reçu par e-mail) : l'adresse est prouvée.
    // Le mot de passe est créé, ou remplacé s'il existait (toutes les sessions sont fermées).
    if ($code !== '') {
        utiliser_code_connexion($email, $code);
        $empreinte = password_hash($mdp, PASSWORD_DEFAULT);
        if ($compte !== false) {
            req('UPDATE comptes SET mot_de_passe = ?, verifie = 1 WHERE id = ?', [$empreinte, $compte]);
            req('DELETE FROM jetons WHERE compte_id = ?', [$compte]);
        } else {
            req('INSERT INTO comptes (email, mot_de_passe, verifie) VALUES (?, ?, 1)', [$email, $empreinte]);
            $compte = (int) $pdo->lastInsertId();
        }
        $pdo->commit();
        oublier_echecs($email);
        return ouvrir_session((int) $compte, $email);
    }

    if ($compte !== false) {
        $pdo->rollBack();
        noter_echec($email);
        throw new ErreurApi(409, 'Ce compte existe déjà : utilisez « Se connecter » ou « Mot de passe oublié ».', 'existe');
    }
    // Tout premier compte (aucun administrateur) : seule l'adresse prévue (« admin_initial ») le devient.
    // Sur un site en ligne, il faut en plus le « code_installation » noté dans config.local.php du serveur :
    // sinon le premier visiteur à connaître l'adresse pourrait prendre la place de l'administrateur.
    // Sinon, le code OTP reçu par e-mail prouve que la personne possède l'adresse.
    $installation = !req("SELECT 1 FROM membres WHERE role = 'admin' AND actif = 1 FOR UPDATE")->fetchColumn()
        && admin_initial_permis($email);
    if ($installation && !requete_locale()) {
        $attendu = (string) (config()['code_installation'] ?? '');
        if ($attendu === '' || !hash_equals($attendu, trim((string) ($c->codeInstallation ?? '')))) {
            $pdo->rollBack();
            noter_echec($email);
            throw new ErreurApi(
                400,
                $attendu === ''
                    ? 'Installation fermée : ajoutez « code_installation » dans config.local.php sur le serveur.'
                    : 'Code d’installation incorrect.',
                'code',
            );
        }
    }
    if (!$installation) {
        if (trim((string) ($c->otp ?? '')) === '') {
            $pdo->rollBack();
            throw new ErreurApi(400, 'Entrez le code de vérification reçu par e-mail.', 'code');
        }
        try {
            consommer_otp($email, (string) $c->otp);
        } catch (ErreurApi $e) {
            $pdo->commit(); // garde le compteur d'essais
            noter_echec($email);
            throw $e;
        }
    }
    req('INSERT INTO comptes (email, mot_de_passe, verifie) VALUES (?, ?, 1)', [$email, password_hash($mdp, PASSWORD_DEFAULT)]);
    $id = (int) $pdo->lastInsertId();
    premier_administrateur($email);
    $pdo->commit();
    return ouvrir_session($id, $email);
}

function mot_de_passe_valide(mixed $mdp): string
{
    $mdp = (string) $mdp;
    if (mb_strlen($mdp) < 8) {
        throw new ErreurApi(400, 'Le mot de passe doit faire au moins 8 caractères.', 'requete');
    }
    if (strlen($mdp) > 200) {
        throw new ErreurApi(400, 'Mot de passe trop long.', 'requete');
    }
    return $mdp;
}

/** Vérifie le code de connexion de cette adresse et le consomme (5 essais, puis il ne marche plus). */
function utiliser_code_connexion(string $email, string $code): void
{
    $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code));
    $v = req('SELECT empreinte, essais FROM codes_connexion WHERE email = ? AND expire_le > NOW() FOR UPDATE', [$email])->fetch();
    if (!$v || $v['essais'] >= 5) {
        bd()->rollBack();
        noter_echec($email);
        throw new ErreurApi(400, 'Code expiré ou inconnu : demandez un nouveau code.', 'code');
    }
    if (!hash_equals($v['empreinte'], hash('sha256', $code))) {
        req('UPDATE codes_connexion SET essais = essais + 1 WHERE email = ?', [$email]);
        bd()->commit();
        noter_echec($email);
        throw new ErreurApi(400, 'Code incorrect.', 'code');
    }
    req('DELETE FROM codes_connexion WHERE email = ?', [$email]);
}

/** Nouveau code de connexion pour cette adresse (remplace le précédent). Format lisible : ABCD-EFGH. */
function creer_code_connexion(string $email, int $minutes): string
{
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O ni 1/I, faciles à confondre
    $code = '';
    for ($i = 0; $i < 8; $i++) {
        $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    }
    req(
        'INSERT INTO codes_connexion (email, empreinte, expire_le, essais) VALUES (?, ?, NOW() + INTERVAL ? MINUTE, 0)
         ON DUPLICATE KEY UPDATE empreinte = VALUES(empreinte), expire_le = VALUES(expire_le), essais = 0',
        [$email, hash('sha256', $code), $minutes],
    );
    return substr($code, 0, 4) . '-' . substr($code, 4);
}

/** Tant qu'il n'y a aucun administrateur actif, le compte qui vient d'être créé le devient. */
/** Seule l'adresse « admin_initial » (config.php) peut devenir le tout premier administrateur. */
function admin_initial_permis(string $email): bool
{
    $prevue = trim((string) (config()['admin_initial'] ?? ''));
    return $prevue === '' || email_canonique($prevue) === email_canonique($email);
}

/** Appel fait depuis le PC même qui héberge le serveur (Laragon) : pas besoin du code d'installation. */
function requete_locale(): bool
{
    return in_array((string) ($_SERVER['REMOTE_ADDR'] ?? ''), ['127.0.0.1', '::1'], true);
}

function premier_administrateur(string $email, string $nom = ''): bool
{
    if (req("SELECT 1 FROM membres WHERE role = 'admin' AND actif = 1 FOR UPDATE")->fetchColumn() || !admin_initial_permis($email)) {
        return false;
    }
    req(
        "INSERT INTO membres (email, nom, role, droits, actif) VALUES (?, ?, 'admin', JSON_ARRAY(), 1)
         ON DUPLICATE KEY UPDATE role = 'admin', actif = 1",
        [$email, $nom !== '' ? $nom : explode('@', $email)[0]],
    );
    return true;
}

function deconnexion(): array
{
    $jeton = $_SERVER['HTTP_X_JETON'] ?? '';
    if ($jeton !== '') {
        req('DELETE FROM jetons WHERE empreinte = ?', [hash('sha256', $jeton)]);
    }
    return ['ok' => true];
}

// ---------------------------------------------------------------------------
// Qui peut lire et modifier quoi.
// ---------------------------------------------------------------------------

function champ(?object $d, string $cle): mixed
{
    return $d !== null && property_exists($d, $cle) ? $d->$cle : null;
}

function vrai(mixed $v): bool
{
    return $v === true || $v === 'true' || $v === 1;
}

function peut_lire(string $t, ?object $d): bool
{
    return match (true) {
        $t === 'produits' => a_droit('vendre') || a_droit('produits') || a_droit('rapports') || a_droit('clients') || a_droit('factures') || a_droit('technicien'),
        // Prix d'achat : jamais envoyés aux comptes sans ce droit.
        $t === 'couts' => a_droit('prixAchat'),
        // Un vendeur ne voit que ses propres ventes.
        $t === 'ventes' => a_droit('rapports') || (a_droit('vendre') && strtolower((string) champ($d, 'vendeurEmail')) === mon_email()),
        $t === 'employes' => a_droit('personnel') || a_droit('clients') || a_droit('technicien'),
        // Le technicien voit toutes les tâches : celles des autres lui disent qu'une tâche libre est déjà prise.
        $t === 'taches' => a_droit('personnel') || a_droit('technicien'),
        in_array($t, ['presences', 'paiements', 'inscriptions'], true) => a_droit('personnel'),
        $t === 'depenses' => a_droit('depenses'),
        $t === 'clients' => a_droit('clients') || a_droit('factures') || a_droit('technicien'),
        $t === 'devis' => a_droit('clients') || a_droit('factures'),
        $t === 'factures' => a_droit('factures') || a_droit('rapports'),
        in_array($t, ['interventions', 'contrats', 'rendezvous', 'demandes'], true) => a_droit('clients') || a_droit('technicien'),
        in_array($t, ['retours', 'projets'], true) => a_droit('clients'),
        in_array($t, ['realisations', 'vitrine'], true) => est_membre(),
        default => a_droit('admin'),
    };
}

function peut_ecrire(string $t): bool
{
    return match (true) {
        $t === 'produits' => a_droit('produits'),
        $t === 'couts' => a_droit('prixAchat') && a_droit('produits'),
        $t === 'ventes' => a_droit('vendre'),
        in_array($t, ['employes', 'presences', 'paiements', 'taches'], true) => a_droit('personnel'),
        $t === 'depenses' => a_droit('depenses'),
        in_array($t, ['clients', 'devis'], true) => a_droit('clients') || a_droit('factures'),
        $t === 'factures' => a_droit('factures'),
        in_array($t, ['interventions', 'contrats', 'retours', 'demandes', 'projets', 'rendezvous'], true) => a_droit('clients'),
        in_array($t, ['realisations', 'vitrine'], true) => a_droit('vitrine'),
        default => a_droit('admin'),
    };
}

/** Champs retirés à la lecture selon les droits (salaires, codes d'accès des clients). */
function expurger(string $t, ?object $d): ?object
{
    if ($d === null) {
        return null;
    }
    $retirer = match (true) {
        $t === 'employes' && !a_droit('personnel') => ['salaire', 'dateEmbauche'],
        $t === 'clients' && !a_droit('clients') && !a_droit('factures') => ['codeAcces'],
        // Clé secrète de l'alerte WhatsApp des commandes : seulement pour qui gère le site.
        $t === 'vitrine' && !a_droit('vitrine') => ['alerteWhatsappCle'],
        default => [],
    };
    if (!$retirer) {
        return $d;
    }
    $copie = clone $d;
    if ($t === 'vitrine' && trim((string) champ($d, 'alerteWhatsappCle')) !== '') {
        $copie->alerteWhatsapp = true; // l'écran sait seulement que l'alerte est active
    }
    foreach ($retirer as $k) {
        unset($copie->$k);
    }
    return $copie;
}

/** Ce que tout visiteur du site peut voir : la vitrine publiée et les avis publiés. */
function visible_par_tous(string $t, ?object $d, bool $supprime): bool
{
    return !$supprime && ($t === 'vitrine' || (in_array($t, ['realisations', 'retours'], true) && vrai(champ($d, 'publie'))));
}

/** Un visiteur peut seulement AJOUTER une demande de devis ou un avis (ni lire, ni modifier). */
function demande_publique_permise(string $t, ?object $d, bool $supprime): bool
{
    return $t === 'demandes' && !$supprime && $d !== null
        && !vrai(champ($d, 'traitee'))
        // Le lien avec une fiche client n'est posé que par l'espace client (fonction demande_client).
        && !property_exists($d, 'clientId')
        && lieu_public_valide($d)
        && strlen(json_encode($d)) < 8000;
}

/**
 * Demande envoyée par un visiteur : on ne garde que les champs d'une demande neuve (le reste,
 * comme l'avancement, le technicien ou la réponse, n'est posé que par l'équipe), avec des
 * longueurs bornées, et au plus 10 envois par quart d'heure depuis une même adresse IP.
 */
function demande_publique_nettoyee(string $cle, object $d): object
{
    $ip = 'demande-ip:' . ip_client();
    req('DELETE FROM tentatives WHERE quand < NOW() - INTERVAL 15 MINUTE');
    if ((int) req('SELECT COUNT(*) FROM tentatives WHERE cle = ?', [$ip])->fetchColumn() >= 10) {
        throw new ErreurApi(429, 'Trop d’envois depuis cet appareil : réessayez dans 15 minutes ou écrivez-nous sur WhatsApp.', 'tentatives');
    }
    req('INSERT INTO tentatives (cle, quand) VALUES (?, NOW())', [$ip]);

    $type = (string) champ($d, 'type');
    if (!preg_match('/^\d{1,18}$/', $cle) || !in_array($type, ['devis', 'maintenance', 'service', 'assistance', 'avis', 'commande'], true)) {
        refus('Demande invalide.');
    }
    $texte = static function (string $k, int $max) use ($d): string {
        $v = champ($d, $k);
        return is_string($v) ? mb_substr(trim($v), 0, $max) : '';
    };
    $email = strtolower($texte('email', 120));
    $date = $texte('date', 16);
    $souhaitee = $texte('dateSouhaitee', 10);
    $propre = [
        'id' => (int) $cle,
        'type' => $type,
        'nom' => $texte('nom', 120),
        'telephone' => $texte('telephone', 40),
        'email' => filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : '',
        'message' => $texte('message', $type === 'commande' ? 6000 : 2000),
        'date' => preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/', $date) ? $date : date('Y-m-d\TH:i'),
        'traitee' => false,
    ];
    if ($propre['nom'] === '') {
        refus('Indiquez votre nom.');
    }
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $souhaitee)) {
        $propre['dateSouhaitee'] = $souhaitee;
    }
    if ($type === 'avis') {
        $propre['note'] = max(1, min(5, (int) champ($d, 'note')));
    }
    foreach (['pays', 'ville', 'quartier', 'typeEspace'] as $k) {
        if (($v = $texte($k, 120)) !== '') {
            $propre[$k] = $v;
        }
    }
    if (champ($d, 'position') !== null) {
        try {
            $propre['position'] = position_valide(champ($d, 'position'));
        } catch (ErreurApi) {
            // Position illisible : la demande part sans.
        }
    }
    return (object) $propre;
}

/** Demande publique : lieu en textes courts et localisation GPS plausible. */
function lieu_public_valide(object $d): bool
{
    foreach (['pays', 'ville', 'quartier', 'typeEspace'] as $k) {
        if (property_exists($d, $k) && (!is_string($d->$k) || mb_strlen($d->$k) > 120)) {
            return false;
        }
    }
    if (!property_exists($d, 'position')) {
        return true;
    }
    $p = $d->position;
    return is_object($p) && is_numeric($p->lat ?? null) && is_numeric($p->lng ?? null)
        && abs((float) $p->lat) <= 90 && abs((float) $p->lng) <= 180
        && (!isset($p->repere) || (is_string($p->repere) && mb_strlen($p->repere) <= 200));
}

// ---------------------------------------------------------------------------
// Écriture des enregistrements.
// ---------------------------------------------------------------------------

/** Forme canonique (clés triées) : MySQL range les clés JSON à sa façon, on compare le contenu. */
function canon(mixed $v): mixed
{
    if ($v instanceof stdClass) {
        $a = get_object_vars($v);
        ksort($a, SORT_STRING);
        return (object) array_map('canon', $a);
    }
    return is_array($v) ? array_map('canon', $v) : $v;
}

function identiques(mixed $a, mixed $b): bool
{
    return json_encode(canon($a)) === json_encode(canon($b));
}

function prochain_seq(): int
{
    // La ligne du compteur reste verrouillée jusqu'à la fin de la transaction : les numéros sont donnés dans l'ordre.
    bd()->exec("UPDATE compteurs SET valeur = LAST_INSERT_ID(valeur + 1) WHERE nom = 'seq'");
    return (int) bd()->query('SELECT LAST_INSERT_ID()')->fetchColumn();
}

function lire_ligne(string $tbl, string $cle, bool $verrou = false): ?array
{
    $l = req(
        'SELECT tbl, cle, donnees, supprime, seq FROM enregistrements WHERE tbl = ? AND cle = ?' . ($verrou ? ' FOR UPDATE' : ''),
        [$tbl, $cle],
    )->fetch();
    return $l ? decoder($l) : null;
}

function decoder(array $l): array
{
    if (array_key_exists('donnees', $l)) {
        $l['donnees'] = $l['donnees'] === null ? null : json_decode($l['donnees'], false, 512, JSON_BIGINT_AS_STRING);
    }
    if (array_key_exists('supprime', $l)) {
        $l['supprime'] = (bool) $l['supprime'];
    }
    if (array_key_exists('seq', $l)) {
        $l['seq'] = (int) $l['seq'];
    }
    return $l;
}

/** Écriture sans contrôle (automatismes du serveur : stock, prix d'achat, espaces client et membre). */
function ecrire_interne(string $tbl, string $cle, ?object $donnees, bool $supprime): void
{
    req(
        'INSERT INTO enregistrements (tbl, cle, donnees, supprime, seq) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE donnees = VALUES(donnees), supprime = VALUES(supprime), seq = VALUES(seq), modifie_le = NOW(3)',
        [$tbl, $cle, $donnees === null ? null : json_encode($donnees, JSON_SORTIE), $supprime ? 1 : 0, prochain_seq()],
    );
}

/** Retire (sens = -1) ou remet (sens = +1) en stock les quantités d'une vente. */
function bouger_stock(?object $vente, int $sens): void
{
    foreach ((array) (champ($vente, 'lignes') ?? []) as $l) {
        $produitId = champ($l, 'produitId');
        if ($produitId === null) {
            continue;
        }
        $p = lire_ligne('produits', (string) $produitId, true);
        if (!$p || $p['supprime'] || !$p['donnees']) {
            continue;
        }
        $d = $p['donnees'];
        $d->stock = (float) (champ($d, 'stock') ?? 0) + $sens * (float) (champ($l, 'quantite') ?? 0);
        if ($d->stock == (int) $d->stock) {
            $d->stock = (int) $d->stock;
        }
        ecrire_interne('produits', $p['cle'], $d, false);
    }
}

/**
 * Modification envoyée par un technicien : on repart de la fiche du serveur et on ne reprend
 * que ce qu'il a le droit de changer (avancement, compte rendu, prise d'une tâche libre).
 */
function travail_technicien(string $tbl, ?array $ancien, ?object $donnees, bool $supprime): object
{
    $emp = mon_employe();
    $a = $ancien && !$ancien['supprime'] ? $ancien['donnees'] : null;
    if ($emp === null) {
        refus("Compte technicien sans fiche employé : demandez à l'administrateur de la relier.");
    }
    if (!$a || !$donnees || $supprime) {
        refus("Un technicien ne peut ni créer ni supprimer ($tbl).");
    }
    $nouveau = clone $a;
    $texte = static function (string $k, int $max) use ($donnees): ?string {
        $v = champ($donnees, $k);
        if ($v === null) {
            return null;
        }
        if (!is_string($v) || mb_strlen($v) > $max) {
            refus('Texte trop long ou invalide.');
        }
        return $v;
    };
    $statut = static function (array $permis) use ($donnees, $a): mixed {
        $s = champ($donnees, 'statut');
        if ($s === champ($a, 'statut')) {
            return $s;
        }
        if (!in_array($s, $permis, true)) {
            refus('Avancement non autorisé pour un technicien.');
        }
        return $s;
    };

    if ($tbl === 'interventions') {
        if (!in_array($emp, array_map('strval', (array) (champ($a, 'technicienIds') ?? [])), true)) {
            refus("Cette intervention ne vous est pas confiée.");
        }
        // La fin du travail est validée par le client (espace client), pas par le technicien.
        $nouveau->statut = $statut(['En cours']);
        $rapport = $texte('rapport', 8000);
        if ($rapport !== null) {
            $nouveau->rapport = $rapport;
        }
        return $nouveau;
    }

    if ($tbl === 'rendezvous') {
        if ((string) champ($a, 'technicienId') !== $emp) {
            refus('Ce rendez-vous ne vous est pas confié.');
        }
        $nouveau->statut = $statut(['À confirmer', 'Confirmé', 'Effectué']);
        return $nouveau;
    }

    // Tâches : la sienne, ou une tâche libre qu'il prend pour lui.
    $proprio = (string) (champ($a, 'employeId') ?? '');
    $libre = $proprio === '' || $proprio === '0';
    if ($libre && (string) champ($donnees, 'employeId') === $emp) {
        $nouveau->employeId = (int) $emp;
    } elseif ($proprio !== $emp) {
        refus($libre ? 'Tâche libre : prenez-la pour vous.' : 'Cette tâche a déjà été prise par un autre membre.');
    } elseif ((string) champ($donnees, 'employeId') !== $emp) {
        refus("Seul le responsable peut confier la tâche à quelqu'un d'autre.");
    }
    $nouveau->statut = $statut(['À faire', 'En cours', 'Terminée']);
    $cr = $texte('compteRendu', 4000);
    if ($cr !== null) {
        $nouveau->compteRendu = $cr;
    }
    return $nouveau;
}

/**
 * Enregistre une ligne envoyée par l'application, avec tous les contrôles.
 * $ajoutSeul : refuse si la ligne existe déjà (demande envoyée depuis le site).
 */
function ecrire_ligne(object $l, bool $ajoutSeul = false): void
{
    $tbl = (string) ($l->tbl ?? '');
    $cle = (string) ($l->cle ?? '');
    if (!preg_match('/^[A-Za-z]{1,40}$/', $tbl) || $cle === '' || strlen($cle) > 191) {
        throw new ErreurApi(400, 'Enregistrement invalide.', 'requete');
    }
    $donnees = isset($l->donnees) && $l->donnees instanceof stdClass ? $l->donnees : null;
    $supprime = vrai($l->supprime ?? false);
    $ancien = lire_ligne($tbl, $cle, true);

    // Technicien : il fait avancer SES travaux, sans toucher au reste de la fiche.
    if (!peut_ecrire($tbl) && !$ajoutSeul && a_droit('technicien')
        && in_array($tbl, ['interventions', 'taches', 'rendezvous'], true)) {
        ecrire_interne($tbl, $cle, travail_technicien($tbl, $ancien, $donnees, $supprime), false);
        return;
    }

    if ($ancien) {
        if ($ajoutSeul) {
            refus('Cet enregistrement existe déjà.');
        }
        if (!peut_ecrire($tbl)) {
            refus("Modification non autorisée pour ce compte ($tbl).");
        }
    } elseif (!peut_ecrire($tbl)) {
        if (!demande_publique_permise($tbl, $donnees, $supprime)) {
            refus(moi() ? "Ajout non autorisé pour ce compte ($tbl)." : 'Connexion nécessaire.');
        }
        $donnees = demande_publique_nettoyee($cle, $donnees);
        if ($donnees->type === 'commande') {
            alerte_commande($donnees);
        }
    }

    // Inscription à l'espace membre acceptée par l'administrateur : il se porte garant de la personne
    // qui a fait la demande depuis son compte, dont l'adresse devient « vérifiée ».
    if ($tbl === 'inscriptions' && $donnees && champ($donnees, 'statut') === 'Acceptée' && a_droit('admin')
        && $ancien && !$ancien['supprime'] && champ($ancien['donnees'], 'email')) {
        $email = strtolower((string) champ($ancien['donnees'], 'email'));
        req('UPDATE comptes SET verifie = 1 WHERE email = ?', [$email]);
        if (champ($ancien['donnees'], 'statut') !== 'Acceptée') {
            email_plus_tard(
                $email,
                'Votre accès à l’espace membre est validé',
                'Bonjour ' . champ($ancien['donnees'], 'nom') . ",\n\nBonne nouvelle : l’administrateur a validé votre inscription.\n"
                . "Vous pouvez maintenant voir vos travaux, votre planning et faire vos comptes rendus.\n\n"
                . 'Votre espace : ' . adresse_site() . '#/membre',
            );
        }
    }

    // Intervention annoncée (prise en charge validée ou bouton « Envoyer ») : le client et les
    // techniciens sont prévenus par e-mail, et par WhatsApp si l'API WhatsApp est réglée.
    if ($tbl === 'interventions' && $donnees && !$supprime && peut_ecrire($tbl)
        && (string) champ($donnees, 'annonceLe') !== ''
        && champ($donnees, 'annonceLe') !== champ($ancien['donnees'] ?? null, 'annonceLe')
        && !in_array((string) champ($donnees, 'statut'), ['Terminée', 'Annulée'], true)) {
        annoncer_intervention($donnees);
    }

    // Fiche client modifiée par l'équipe : la localisation partagée par le client (plus récente
    // que celle de l'appareil) est gardée, pour qu'une modification ne l'efface pas.
    if ($tbl === 'clients' && $donnees && $ancien && !$ancien['supprime']) {
        $avant = champ($ancien['donnees'], 'position');
        $apres = champ($donnees, 'position');
        if ($avant && (!$apres || (string) champ($apres, 'le') < (string) champ($avant, 'le'))) {
            $donnees->position = $avant;
        }
    }

    // Prix d'achat envoyé avec la fiche produit : rangé à part dans « couts ».
    if ($tbl === 'produits' && $donnees && property_exists($donnees, 'prixAchat')) {
        if (a_droit('prixAchat')) {
            ecrire_interne('couts', $cle, (object) ['id' => champ($donnees, 'id'), 'prixAchat' => $donnees->prixAchat], false);
        }
        unset($donnees->prixAchat);
    }

    if ($tbl === 'ventes') {
        if ($ancien) {
            $avant = $ancien['donnees'];
            // La signature du vendeur posée par le serveur est gardée si l'appareil ne l'a pas encore reçue.
            if ($donnees && $avant) {
                foreach (['vendeurEmail', 'vendeurNom'] as $k) {
                    if (!property_exists($donnees, $k) && property_exists($avant, $k)) {
                        $donnees->$k = $avant->$k;
                    }
                }
            }
            // Renvoyer une vente identique est permis ; la modifier ou l'annuler demande le droit « annuler ».
            if ((!identiques($donnees, $avant) || $supprime !== $ancien['supprime']) && !a_droit('annuler')) {
                refus('Annulation ou modification de vente non autorisée pour ce compte.');
            }
            if (!$ancien['supprime'] && $supprime) {
                bouger_stock($avant, 1); // annulation : les produits reviennent en stock
            } elseif ($ancien['supprime'] && !$supprime) {
                bouger_stock($donnees, -1);
            }
        } elseif (!$supprime && $donnees) {
            if ((float) (champ($donnees, 'remise') ?? 0) > 0 && !a_droit('remise')) {
                refus('Remise non autorisée pour ce compte.');
            }
            // La vente est signée par le compte connecté (impossible de vendre au nom d'un autre).
            if (mon_email() !== '') {
                $nom = req('SELECT nom FROM membres WHERE email = ?', [mon_email()])->fetchColumn();
                $donnees->vendeurEmail = mon_email();
                $donnees->vendeurNom = $nom ?: explode('@', mon_email())[0];
            }
            bouger_stock($donnees, -1); // vente : les produits sortent du stock
        }
    }

    // Factures définitives : une fois émise, une facture garde son numéro, son client, ses lignes
    // et ses montants ; elle ne peut plus être supprimée. Seuls les paiements et l'annulation changent.
    if ($tbl === 'factures' && $ancien && $ancien['donnees']) {
        $a = $ancien['donnees'];
        $statut = (string) (champ($a, 'statut') ?? 'Brouillon');
        if ($statut !== 'Brouillon') {
            $change = static fn (string $k) => !identiques(champ($donnees, $k), champ($a, $k));
            if (
                $supprime || !$donnees
                || $change('numero') || $change('clientId') || $change('date') || $change('lignes') || $change('remise')
                || ($statut === 'Annulée' && champ($donnees, 'statut') !== 'Annulée')
                || champ($donnees, 'statut') === 'Brouillon'
            ) {
                refus('Facture ' . champ($a, 'numero') . ' émise : elle ne peut plus être modifiée ni supprimée (annulez-la).');
            }
        }
    }

    ecrire_interne($tbl, $cle, $supprime ? null : $donnees, $supprime);
}

/** « le mercredi 31/12/2026 à 09:30 » (ou « date à fixer »). */
function quand_lisible(string $date, string $heure): string
{
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $m)) {
        return 'date à fixer';
    }
    $jours = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    $j = $jours[(int) date('w', (int) mktime(12, 0, 0, (int) $m[2], (int) $m[3], (int) $m[1]))];
    return "le $j {$m[3]}/{$m[2]}/{$m[1]}" . ($heure !== '' ? " à $heure" : '');
}

/** Nom affiché d'une fiche employé (« Prénom Nom »). */
function nom_employe(?object $e): string
{
    $complet = trim(champ($e, 'prenom') . ' ' . champ($e, 'nomFamille'));
    return $complet !== '' ? $complet : (string) (champ($e, 'nom') ?? '');
}

/**
 * Prévient le client et les techniciens d'une intervention planifiée : e-mail (si l'adresse est
 * connue) et WhatsApp automatique (si l'API WhatsApp Business est réglée). Envoyés après la réponse.
 */
function annoncer_intervention(object $i): void
{
    $titre = (string) (champ($i, 'titre') ?? 'Intervention');
    $quand = quand_lisible((string) champ($i, 'date'), (string) champ($i, 'heure'));
    $adresse = trim((string) (champ($i, 'adresse') ?? ''));
    $ligneClient = lire_ligne('clients', (string) champ($i, 'clientId'));
    $client = $ligneClient && !$ligneClient['supprime'] ? $ligneClient['donnees'] : null;
    $position = champ($client, 'position');
    $itineraire = $position && is_numeric(champ($position, 'lat'))
        ? 'https://www.google.com/maps/dir/?api=1&destination=' . champ($position, 'lat') . ',' . champ($position, 'lng')
        : '';
    $repere = (string) (champ($position, 'repere') ?? '');

    $techs = [];
    foreach ((array) (champ($i, 'technicienIds') ?? []) as $id) {
        $l = lire_ligne('employes', (string) $id);
        if (!$l || $l['supprime']) {
            continue;
        }
        $email = (string) (req('SELECT email FROM membres WHERE employe = ? AND actif = 1 LIMIT 1', [(string) $id])->fetchColumn() ?: '');
        $techs[] = [
            'nom' => nom_employe($l['donnees']),
            'prenom' => (string) (champ($l['donnees'], 'prenom') ?: nom_employe($l['donnees'])),
            'telephone' => (string) (champ($l['donnees'], 'telephone') ?? ''),
            'email' => $email ?: (string) (champ($l['donnees'], 'email') ?? ''),
        ];
    }
    $equipe = implode(', ', array_map(
        static fn ($t) => $t['nom'] . ($t['telephone'] !== '' ? ' (' . $t['telephone'] . ')' : ''),
        $techs,
    ));

    // Client
    if ($client) {
        $nom = (string) (champ($client, 'nom') ?? '');
        $code = (string) (champ($client, 'codeAcces') ?? '');
        $lien = $code !== '' ? adresse_site() . '#/espace/' . $code : '';
        $texte = "Bonjour $nom,\n\nVotre demande est prise en charge.\n"
            . "• Intervention : $titre\n• Quand : $quand\n"
            . ($adresse !== '' ? "• Lieu : $adresse\n" : '')
            . ($equipe !== '' ? '• ' . (count($techs) > 1 ? 'Vos techniciens' : 'Votre technicien') . " : $equipe\n" : '')
            . "\nLe technicien vous appellera avant de passer."
            . ($lien !== '' ? "\nSuivez l’avancement et confirmez son arrivée dans votre espace client : $lien" : '');
        email_plus_tard(
            strtolower(trim((string) (champ($client, 'email') ?? ''))),
            'Votre intervention est planifiée : ' . $titre,
            $texte,
            null,
            $lien !== '' ? ['Suivre dans mon espace', $lien] : null,
        );
        whatsapp_plus_tard((string) (champ($client, 'telephone') ?? ''), $texte . "\n\n" . ENTREPRISE['raison_sociale']);
    }

    // Techniciens
    foreach ($techs as $t) {
        $avec = implode(', ', array_map(static fn ($x) => $x['nom'], array_filter($techs, static fn ($x) => $x !== $t)));
        $texte = 'Bonjour ' . $t['prenom'] . ",\n\nUne intervention vous est confiée.\n"
            . "• $titre\n• Quand : $quand\n"
            . '• Client : ' . (champ($client, 'nom') ?? '') . (champ($client, 'telephone') ? ' — ' . champ($client, 'telephone') : '') . "\n"
            . ($adresse !== '' ? "• Adresse : $adresse\n" : '')
            . ($repere !== '' ? "• Repère : $repere\n" : '')
            . ($itineraire !== '' ? "• Itinéraire : $itineraire\n" : '')
            . ($avec !== '' ? "• Avec : $avec\n" : '')
            . "\nDétails, constat et compte rendu dans votre espace membre : " . adresse_site() . '#/membre';
        email_plus_tard(
            strtolower(trim($t['email'])),
            'Nouvelle intervention confiée : ' . $titre,
            $texte,
            null,
            ['Ouvrir mon espace membre', adresse_site() . '#/membre'],
        );
        whatsapp_plus_tard($t['telephone'], $texte);
    }
}
