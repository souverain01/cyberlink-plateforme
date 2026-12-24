<?php
/*
 * Connexion avec Google (Google Identity Services).
 * Le bouton Google du site renvoie un jeton d'identité signé par Google (JWT RS256) ;
 * on vérifie ici sa signature avec les certificats publics de Google, puis son contenu
 * (émetteur, application, expiration, e-mail vérifié) avant d'ouvrir une session.
 */
declare(strict_types=1);

/** Identifiant client OAuth (public) : réglage « google_client_id » de config.local.php. */
function google_client_id(): string
{
    return trim((string) (config()['google_client_id'] ?? ''));
}

function b64url(string $s): string|false
{
    return base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true);
}

/** Certificats publics de Google (gardés en cache le temps indiqué par Google). */
function certificats_google(bool $forcer = false): array
{
    $url = (string) (config()['google_certificats'] ?? 'https://www.googleapis.com/oauth2/v1/certs');
    $fichier = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'cyberlink-google-certs-' . md5(__DIR__ . $url) . '.json';
    if (!$forcer && is_file($fichier)) {
        $c = json_decode((string) file_get_contents($fichier), true);
        if (is_array($c) && ($c['expire'] ?? 0) > time() && is_array($c['certs'] ?? null)) {
            return $c['certs'];
        }
    }
    $ch = curl_init($url);
    $options = [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_HEADER => true];
    if (($ca = certificats()) !== null) {
        $options[CURLOPT_CAINFO] = $ca;
    }
    curl_setopt_array($ch, $options);
    $reponse = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $taille = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);
    if (!is_string($reponse) || $code !== 200) {
        throw new ErreurApi(502, 'Google ne répond pas : vérifiez la connexion Internet du serveur.');
    }
    $certs = json_decode(substr($reponse, $taille), true);
    if (!is_array($certs) || !$certs) {
        throw new ErreurApi(502, 'Réponse de Google illisible.');
    }
    $duree = preg_match('/max-age=(\d+)/i', substr($reponse, 0, $taille), $m) ? (int) $m[1] : 3600;
    @file_put_contents($fichier, json_encode(['expire' => time() + min($duree, 86400), 'certs' => $certs]));
    return $certs;
}

/** Vérifie le jeton Google et renvoie l'e-mail (vérifié par Google) et le nom de la personne. */
function verifier_jeton_google(string $jwt): array
{
    $client = google_client_id();
    if ($client === '') {
        throw new ErreurApi(503, 'La connexion Google n’est pas encore configurée sur le serveur.', 'indisponible');
    }
    $invalide = static fn () => new ErreurApi(400, 'Connexion Google refusée : réessayez.', 'identifiants');
    $parts = explode('.', $jwt);
    if (count($parts) !== 3 || strlen($jwt) > 8000) {
        throw $invalide();
    }
    $entete = json_decode((string) b64url($parts[0]), true);
    $contenu = json_decode((string) b64url($parts[1]), true);
    $signature = b64url($parts[2]);
    if (!is_array($entete) || !is_array($contenu) || $signature === false || ($entete['alg'] ?? '') !== 'RS256') {
        throw $invalide();
    }
    $kid = (string) ($entete['kid'] ?? '');
    $certs = certificats_google();
    if (!isset($certs[$kid])) {
        $certs = certificats_google(true); // Google a changé de clé depuis la mise en cache.
    }
    $cle = isset($certs[$kid]) ? openssl_pkey_get_public($certs[$kid]) : false;
    if ($cle === false || openssl_verify("$parts[0].$parts[1]", $signature, $cle, OPENSSL_ALGO_SHA256) !== 1) {
        throw $invalide();
    }
    $maintenant = time();
    if (
        !in_array($contenu['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true)
        || ($contenu['aud'] ?? '') !== $client
        || (int) ($contenu['exp'] ?? 0) < $maintenant - 60
        || (int) ($contenu['iat'] ?? 0) > $maintenant + 300
    ) {
        throw $invalide();
    }
    if (($contenu['email_verified'] ?? false) !== true || !is_string($contenu['email'] ?? null)) {
        throw new ErreurApi(400, 'Ce compte Google n’a pas d’adresse e-mail vérifiée.', 'identifiants');
    }
    return ['email' => email_valide($contenu['email']), 'nom' => mb_substr(trim((string) ($contenu['name'] ?? '')), 0, 120)];
}

/**
 * Connexion avec Google : le compte est créé à la première connexion.
 * Comme pour un mot de passe, il ne voit rien tant que l'administrateur ne l'a pas autorisé,
 * sauf le tout premier compte quand il n'y a encore aucun administrateur.
 */
function connexion_google(object $c): array
{
    $cleIp = 'google:' . ip_client();
    verifier_tentatives($cleIp);
    try {
        $id = verifier_jeton_google((string) ($c->credential ?? ''));
    } catch (ErreurApi $e) {
        if ($e->codeApi === 'identifiants') {
            noter_echec($cleIp);
        }
        throw $e;
    }
    $email = $id['email'];
    $pdo = bd();
    $pdo->beginTransaction();
    $compte = req('SELECT id FROM comptes WHERE email = ? FOR UPDATE', [$email])->fetchColumn();
    // Même adresse déjà inscrite sous une autre écriture (points Gmail…) : c'est le même compte.
    if ($compte === false && ($jumeau = compte_jumeau($email))) {
        [$compte, $email] = [(int) $jumeau['id'], $jumeau['email']];
    }
    if ($compte === false) {
        // Pas de mot de passe : une empreinte au hasard que personne ne peut retrouver.
        req('INSERT INTO comptes (email, mot_de_passe) VALUES (?, ?)', [$email, password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT)]);
        $compte = (int) $pdo->lastInsertId();
        premier_administrateur($email, $id['nom']);
    }
    // Google a prouvé que la personne possède cette adresse.
    req('UPDATE comptes SET verifie = 1 WHERE id = ?', [$compte]);
    $pdo->commit();
    return ouvrir_session((int) $compte, $email);
}
