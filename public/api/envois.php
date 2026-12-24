<?php
/*
 * Envoi d'e-mails (SMTP) et de SMS (API web d'un fournisseur), réglés dans config.local.php.
 * Voir config.php pour des exemples de réglages.
 */
declare(strict_types=1);

final class EnvoiIndisponible extends ErreurApi
{
    public function __construct(string $canal)
    {
        parent::__construct(
            503,
            $canal === 'whatsapp'
                ? 'L’envoi automatique par WhatsApp n’est pas encore activé.'
                : ($canal === 'email'
                ? 'L’envoi par e-mail n’est pas encore activé. Contactez-nous sur WhatsApp, nous vous renverrons votre code.'
                : 'L’envoi par SMS n’est pas encore activé. Contactez-nous sur WhatsApp, nous vous renverrons votre code.'),
            'indisponible',
        );
    }
}

/** Mode essai : les messages sont écrits dans api/envois-essai.log au lieu d'être envoyés. */
function envoi_essai(string $canal, string $a, string $texte, ?string $html = null): bool
{
    if (empty(config()['envoi_essai'])) {
        return false;
    }
    file_put_contents(__DIR__ . '/envois-essai.log', date('c') . " [$canal] $a : $texte\n", FILE_APPEND | LOCK_EX);
    if ($html !== null) {
        // Aperçu du dernier e-mail mis en page (le logo pointe vers le fichier du site).
        file_put_contents(__DIR__ . '/envois-essai-dernier.html', str_replace('cid:logo@cyberlink', '../logo-email.png', $html));
    }
    return true;
}

/** Coordonnées de l'entreprise (pied des e-mails), comme sur les factures. */
const ENTREPRISE = [
    'raison_sociale' => 'CYBERLINK AFRIQUE SARL',
    'activite' => 'Solutions Numériques & Services Informatiques',
    'siege' => 'Bobo 2010, Burkina Faso',
    'contacts' => '(+226) 05 54 65 44 / 03 90 64 60 / 79 72 11 43',
    'email' => 'cyberlinkafrique0@gmail.com',
    'ifu' => '00290512Z',
    'rccm' => 'BF-OHG-01-2025-B12-00469',
    'devise' => 'Partenaire d’une Afrique connectée et sécurisée',
];

function h(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

/** Texte simple → paragraphes HTML (les adresses web deviennent des liens). */
function texte_en_html(string $texte): string
{
    $html = '';
    foreach (preg_split("/\n{2,}/", trim($texte)) as $bloc) {
        $ligne = nl2br(h($bloc), false);
        $ligne = preg_replace('~(https?://[^\s<]+)~', '<a href="$1" style="color:#2b3990">$1</a>', $ligne);
        $html .= '<p style="margin:0 0 16px">' . $ligne . '</p>';
    }
    return $html;
}

/**
 * Mise en page des e-mails : en-tête avec le logo, bandeau de couleur, contenu, bouton éventuel,
 * pied de page avec les coordonnées légales. Tableaux et styles en ligne : lisible dans Gmail,
 * Outlook et sur téléphone.
 */
function mise_en_page(string $titre, string $contenu, ?array $bouton = null): string
{
    $e = ENTREPRISE;
    $btn = $bouton
        ? '<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 24px"><tr><td style="border-radius:999px;background:#2b3990">'
            . '<a href="' . h($bouton[1]) . '" style="display:inline-block;padding:14px 28px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px">'
            . h($bouton[0]) . '</a></td></tr></table>'
        : '';
    $logo = is_file(fichier_logo())
        ? '<img src="cid:logo@cyberlink" width="180" alt="Cyberlink Afrique" style="display:block;width:180px;height:auto;border:0">'
        : '<b style="font-size:20px;color:#2b3990">CYBERLINK AFRIQUE</b>';
    return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<title>' . h($titre) . '</title></head>'
        . '<body style="margin:0;padding:0;background:#eef1f7;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#14161a">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef1f7"><tr><td align="center" style="padding:24px 12px">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden">'
        . '<tr><td style="padding:24px 32px 18px">' . $logo . '</td></tr>'
        . '<tr><td style="height:6px;background:#2b3990;background-image:linear-gradient(90deg,#2b3990,#29abe2);font-size:0;line-height:0">&nbsp;</td></tr>'
        . '<tr><td style="padding:32px 32px 8px;font-size:16px;line-height:1.6">'
        . '<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#0d1647">' . h($titre) . '</h1>'
        . $contenu . $btn
        . '<p style="margin:8px 0 24px">Cordialement,<br><b>L’équipe Cyberlink Afrique</b></p>'
        . '</td></tr>'
        . '<tr><td style="padding:20px 32px;background:#0d1647;color:#c9d1e8;font-size:12px;line-height:1.6">'
        . '<b style="color:#ffffff;font-size:13px">' . h($e['raison_sociale']) . '</b> — ' . h($e['activite']) . '<br>'
        . h($e['siege']) . ' · Tél. ' . h($e['contacts']) . '<br>'
        . h($e['email']) . ' · IFU ' . h($e['ifu']) . ' · RCCM ' . h($e['rccm']) . '<br>'
        . '<i style="color:#29abe2">' . h($e['devise']) . '</i>'
        . '</td></tr></table>'
        . '<p style="max-width:600px;margin:14px auto 0;font-size:11px;color:#7a8290;line-height:1.5">'
        . 'Vous recevez cet e-mail car votre adresse a été utilisée sur le site de Cyberlink Afrique. '
        . 'Si vous n’êtes pas à l’origine de cette démarche, ignorez ce message ou écrivez-nous.</p>'
        . '</td></tr></table></body></html>';
}

function fichier_logo(): string
{
    return dirname(__DIR__) . '/logo-email.png';
}

/** L'envoi d'e-mails est-il réglé (ou en mode essai) ? */
function email_actif(): bool
{
    return !empty(config()['envoi_essai']) || !empty(config()['smtp']['hote']);
}

/**
 * Adresse publique du site, mise dans les liens des e-mails. En ligne, elle DOIT être réglée
 * (« adresse_site » dans config.local.php) : sinon un pirate pourrait envoyer une fausse adresse
 * (en-tête Host) et faire partir de vrais e-mails Cyberlink pointant vers son site. Sans réglage,
 * elle n'est déduite que sur un poste local (localhost, réseau de la maison).
 */
function adresse_site(): string
{
    $reglee = trim((string) (config()['adresse_site'] ?? ''));
    if ($reglee !== '') {
        return rtrim($reglee, '/') . '/';
    }
    $hote = strtolower((string) ($_SERVER['HTTP_HOST'] ?? 'localhost'));
    $nom = preg_replace('/:\d+$/', '', $hote);
    // Poste local : localhost, 127.0.0.1 ou adresse du réseau de la maison (192.168…, 10…).
    $ip = filter_var($nom, FILTER_VALIDATE_IP) !== false;
    $local = $nom === 'localhost'
        || ($ip && filter_var($nom, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false);
    if (!$local || !preg_match('/^[a-z0-9.\-]+(:\d+)?$/', $hote)) {
        error_log('[api cyberlink] réglage « adresse_site » manquant dans config.local.php.');
        throw new ErreurApi(503, 'Le serveur n’est pas encore complètement réglé (adresse du site) : prévenez l’administrateur.', 'indisponible');
    }
    $https = ($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off';
    $dossier = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/api/index.php', 2)), '/');
    return ($https ? 'https' : 'http') . '://' . $hote . $dossier . '/';
}

/**
 * E-mail d'information (bienvenue, confirmation…) : envoyé après la réponse, sans jamais faire
 * échouer l'action si l'envoi n'est pas réglé ou rate (l'erreur est notée dans le journal PHP).
 */
function email_plus_tard(string $a, string $sujet, string $texte, ?string $html = null, ?array $bouton = null): void
{
    if (destinataire_valide($a) && email_actif()) {
        $GLOBALS['emails_en_attente'][] = [$a, $sujet, $texte, $html, $bouton];
    }
}

/** Message WhatsApp automatique, envoyé après la réponse (seulement si l'API WhatsApp est réglée). */
function whatsapp_plus_tard(string $numero, string $texte): void
{
    if (preg_replace('/\D/', '', $numero) !== '' && whatsapp_actif()) {
        $GLOBALS['whatsapp_en_attente'][] = [$numero, $texte];
    }
}

/** L'envoi WhatsApp automatique (API WhatsApp Business de Meta) est-il réglé (ou en mode essai) ? */
function whatsapp_actif(): bool
{
    $c = config()['whatsapp'] ?? [];
    return !empty(config()['envoi_essai']) || (!empty($c['jeton']) && !empty($c['numero_id']));
}

/** Travail à faire après la réponse (alertes vers des services extérieurs). */
function apres_reponse(callable $tache): void
{
    $GLOBALS['apres_reponse'][] = $tache;
}

/**
 * Nouvelle commande de la boutique en ligne : alerte WhatsApp de l'entreprise (CallMeBot).
 * La clé reste sur le serveur : les visiteurs ne la voient jamais.
 */
function alerte_commande(object $commande): void
{
    $v = lire_ligne('vitrine', '"site"') ?? lire_ligne('vitrine', 'site');
    $site = $v && !$v['supprime'] ? $v['donnees'] : null;
    $cle = trim((string) (champ($site, 'alerteWhatsappCle') ?? ''));
    $numero = preg_replace('/\D/', '', (string) (champ($site, 'whatsapp') ?? ''));
    if ($cle === '' || $numero === '') {
        return;
    }
    $texte = mb_substr("Nouvelle commande en ligne de {$commande->nom} ({$commande->telephone})\n\n{$commande->message}", 0, 1500);
    apres_reponse(static function () use ($cle, $numero, $texte): void {
        if (envoi_essai('callmebot', $numero, $texte)) {
            return;
        }
        $ch = curl_init('https://api.callmebot.com/whatsapp.php?' . http_build_query(['phone' => $numero, 'text' => $texte, 'apikey' => $cle]));
        $options = [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20];
        if ($ca = certificats()) {
            $options[CURLOPT_CAINFO] = $ca;
        }
        curl_setopt_array($ch, $options);
        curl_exec($ch);
        curl_close($ch);
    });
}

/** Envoie les e-mails et messages WhatsApp mis en attente pendant l'action. */
function envoyer_messages_en_attente(): void
{
    foreach ($GLOBALS['apres_reponse'] ?? [] as $tache) {
        try {
            $tache();
        } catch (Throwable $e) {
            error_log('[api cyberlink] tâche après réponse : ' . $e->getMessage());
        }
    }
    $GLOBALS['apres_reponse'] = [];
    envoyer_emails_en_attente();
    foreach ($GLOBALS['whatsapp_en_attente'] ?? [] as [$numero, $texte]) {
        try {
            envoyer_whatsapp($numero, $texte);
        } catch (Throwable $e) {
            error_log("[api cyberlink] WhatsApp à $numero non envoyé : " . $e->getMessage());
        }
    }
    $GLOBALS['whatsapp_en_attente'] = [];
}

function envoyer_emails_en_attente(): void
{
    foreach ($GLOBALS['emails_en_attente'] ?? [] as [$a, $sujet, $texte, $html, $bouton]) {
        try {
            envoyer_email($a, $sujet, $texte, $html, $bouton);
        } catch (Throwable $e) {
            error_log("[api cyberlink] e-mail à $a non envoyé : " . $e->getMessage());
        }
    }
    $GLOBALS['emails_en_attente'] = [];
}

/** Fichier des autorités de certification (Laragon en fournit un). */
function certificats(): ?string
{
    $f = config()['certificats'] ?? (ini_get('curl.cainfo') ?: 'C:\\laragon\\etc\\ssl\\cacert.pem');
    return $f && is_file($f) ? $f : null;
}

/**
 * E-mail par SMTP (Gmail, Brevo, Outlook, l'hébergeur…) : version texte + version mise en page
 * (avec le logo joint). Sans `$html`, le texte est mis en page automatiquement.
 */
/** Adresse utilisable comme destinataire (refuse tout retour à la ligne : pas d'injection SMTP). */
function destinataire_valide(string $a): bool
{
    return $a !== '' && strlen($a) <= 191 && !preg_match('/[\r\n<>]/', $a) && filter_var($a, FILTER_VALIDATE_EMAIL) !== false;
}

function envoyer_email(string $a, string $sujet, string $texte, ?string $html = null, ?array $bouton = null): void
{
    if (!destinataire_valide($a)) {
        throw new RuntimeException('Adresse du destinataire invalide.');
    }
    $html ??= mise_en_page($sujet, texte_en_html($texte), $bouton);
    if (envoi_essai('email', $a, $texte, $html)) {
        return;
    }
    $c = config()['smtp'] ?? [];
    if (empty($c['hote']) || empty($c['utilisateur'])) {
        throw new EnvoiIndisponible('email');
    }
    $securite = $c['securite'] ?? 'ssl';
    $ssl = ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $c['hote']];
    if ($ca = certificats()) {
        $ssl['cafile'] = $ca;
    }
    $f = @stream_socket_client(
        ($securite === 'ssl' ? 'ssl://' : 'tcp://') . $c['hote'] . ':' . (int) ($c['port'] ?? 465),
        $no,
        $erreur,
        15,
        STREAM_CLIENT_CONNECT,
        stream_context_create(['ssl' => $ssl]),
    );
    if (!$f) {
        throw new RuntimeException("SMTP injoignable : $erreur");
    }
    stream_set_timeout($f, 20);
    $lire = static function () use ($f): string {
        $r = '';
        while (($l = fgets($f, 1024)) !== false) {
            $r .= $l;
            if (strlen($l) < 4 || $l[3] === ' ') {
                break;
            }
        }
        return $r;
    };
    $cmd = static function (?string $ligne, array $attendus) use ($f, $lire): void {
        if ($ligne !== null) {
            fwrite($f, $ligne . "\r\n");
        }
        $r = $lire();
        if (!in_array((int) substr($r, 0, 3), $attendus, true)) {
            throw new RuntimeException('SMTP : ' . trim($r));
        }
    };
    try {
        $cmd(null, [220]);
        $cmd('EHLO cyberlink-afrique', [250]);
        if ($securite === 'tls') {
            $cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($f, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new RuntimeException('SMTP : chiffrement impossible.');
            }
            $cmd('EHLO cyberlink-afrique', [250]);
        }
        $cmd('AUTH LOGIN', [334]);
        $cmd(base64_encode($c['utilisateur']), [334]);
        $cmd(base64_encode((string) ($c['mot_de_passe'] ?? '')), [235]);
        $de = $c['expediteur'] ?? $c['utilisateur'];
        $nom = '=?UTF-8?B?' . base64_encode($c['nom_expediteur'] ?? 'Cyberlink Afrique') . '?=';
        $cmd("MAIL FROM:<$de>", [250]);
        $cmd("RCPT TO:<$a>", [250, 251]);
        $cmd('DATA', [354]);
        $message = "From: $nom <$de>\r\n"
            . "To: <$a>\r\n"
            . 'Subject: =?UTF-8?B?' . base64_encode($sujet) . "?=\r\n"
            . 'Date: ' . date('r') . "\r\n"
            . 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . explode('@', $de)[1] . ">\r\n"
            . "MIME-Version: 1.0\r\n"
            . corps_mime($texte, $html)
            . '.';
        $cmd($message, [250]);
        fwrite($f, "QUIT\r\n");
    } finally {
        fclose($f);
    }
}

/** Corps MIME : texte + HTML (au choix du logiciel de messagerie), logo joint dans le HTML. */
function corps_mime(string $texte, string $html): string
{
    $alt = 'alt-' . bin2hex(random_bytes(8));
    $rel = 'rel-' . bin2hex(random_bytes(8));
    $partie = static fn (string $type, string $contenu): string => "Content-Type: $type; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($contenu));
    $alternative = "--$alt\r\n" . $partie('text/plain', $texte) . "--$alt\r\n" . $partie('text/html', $html) . "--$alt--\r\n";
    $logo = fichier_logo();
    if (!str_contains($html, 'cid:logo@cyberlink') || !is_file($logo)) {
        return "Content-Type: multipart/alternative; boundary=\"$alt\"\r\n\r\n" . $alternative;
    }
    return "Content-Type: multipart/related; boundary=\"$rel\"\r\n\r\n"
        . "--$rel\r\nContent-Type: multipart/alternative; boundary=\"$alt\"\r\n\r\n" . $alternative
        . "--$rel\r\nContent-Type: image/png; name=\"logo.png\"\r\nContent-Transfer-Encoding: base64\r\n"
        . "Content-ID: <logo@cyberlink>\r\nContent-Disposition: inline; filename=\"logo.png\"\r\n\r\n"
        . chunk_split(base64_encode((string) file_get_contents($logo)))
        . "--$rel--\r\n";
}

/** Numéro au format international sans « + » (226XXXXXXXX pour un numéro du Burkina à 8 chiffres). */
function numero_international(string $numero): string
{
    $n = preg_replace('/\D/', '', $numero);
    if (str_starts_with($n, '00')) {
        $n = substr($n, 2);
    }
    return strlen($n) === 8 ? (config()['indicatif'] ?? '226') . $n : $n;
}

/**
 * SMS par l'API web du fournisseur choisi (Orange, un agrégateur local, Twilio…).
 * L'adresse et le corps contiennent {numero}, {message} et {expediteur}, remplacés à l'envoi.
 */
function envoyer_sms(string $numero, string $texte): void
{
    $num = numero_international($numero);
    if (envoi_essai('sms', $num, $texte)) {
        return;
    }
    $c = config()['sms'] ?? [];
    if (empty($c['url'])) {
        throw new EnvoiIndisponible('sms');
    }
    $json = ($c['format'] ?? '') === 'json';
    $valeurs = ['{numero}' => $num, '{message}' => $texte, '{expediteur}' => $c['expediteur'] ?? 'CYBERLINK'];
    $remplir = static function (string $modele, callable $encoder) use ($valeurs): string {
        return strtr($modele, array_map($encoder, $valeurs));
    };
    $url = $remplir($c['url'], 'rawurlencode');
    $methode = strtoupper($c['methode'] ?? 'GET');
    $ch = curl_init($url);
    $options = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_CUSTOMREQUEST => $methode,
        CURLOPT_HTTPHEADER => $c['entetes'] ?? [],
    ];
    if (!empty($c['utilisateur'])) {
        $options[CURLOPT_USERPWD] = $c['utilisateur'] . ':' . ($c['mot_de_passe'] ?? '');
    }
    if ($methode !== 'GET' && isset($c['corps'])) {
        $options[CURLOPT_POSTFIELDS] = $remplir(
            $c['corps'],
            $json ? static fn ($v) => substr(json_encode($v, JSON_UNESCAPED_UNICODE), 1, -1) : 'rawurlencode',
        );
    }
    if ($ca = certificats()) {
        $options[CURLOPT_CAINFO] = $ca;
    }
    curl_setopt_array($ch, $options);
    $reponse = curl_exec($ch);
    $statut = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $erreur = curl_error($ch);
    curl_close($ch);
    if ($reponse === false || $statut < 200 || $statut >= 300) {
        throw new RuntimeException("SMS refusé par le fournisseur ($statut) : " . ($erreur ?: substr((string) $reponse, 0, 300)));
    }
}

/**
 * Message WhatsApp par l'API WhatsApp Business (Cloud API de Meta), réglée dans config.local.php :
 *   'whatsapp' => ['jeton' => '…', 'numero_id' => '…', 'modele' => 'annonce_intervention', 'langue' => 'fr']
 * Hors d'une conversation ouverte par la personne depuis moins de 24 h, Meta n'accepte qu'un
 * « modèle » approuvé : avec 'modele', le texte est envoyé comme paramètre {{1}} de ce modèle.
 */
function envoyer_whatsapp(string $numero, string $texte): void
{
    $num = numero_international($numero);
    if (envoi_essai('whatsapp', $num, $texte)) {
        return;
    }
    $c = config()['whatsapp'] ?? [];
    if (empty($c['jeton']) || empty($c['numero_id'])) {
        throw new EnvoiIndisponible('whatsapp');
    }
    $message = ['messaging_product' => 'whatsapp', 'to' => $num];
    if (!empty($c['modele'])) {
        // Les paramètres de modèle n'acceptent ni retour à la ligne ni tabulation.
        $param = mb_substr(trim(preg_replace('/\s*\n+\s*/u', ' · ', $texte)), 0, 1000);
        $message += ['type' => 'template', 'template' => [
            'name' => $c['modele'],
            'language' => ['code' => $c['langue'] ?? 'fr'],
            'components' => [['type' => 'body', 'parameters' => [['type' => 'text', 'text' => $param]]]],
        ]];
    } else {
        $message += ['type' => 'text', 'text' => ['body' => mb_substr($texte, 0, 4000), 'preview_url' => true]];
    }
    $ch = curl_init('https://graph.facebook.com/' . ($c['version'] ?? 'v21.0') . '/' . rawurlencode((string) $c['numero_id']) . '/messages');
    $options = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $c['jeton'], 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($message, JSON_UNESCAPED_UNICODE),
    ];
    if ($ca = certificats()) {
        $options[CURLOPT_CAINFO] = $ca;
    }
    curl_setopt_array($ch, $options);
    $reponse = curl_exec($ch);
    $statut = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $erreur = curl_error($ch);
    curl_close($ch);
    if ($reponse === false || $statut < 200 || $statut >= 300) {
        throw new RuntimeException("WhatsApp refusé ($statut) : " . ($erreur ?: substr((string) $reponse, 0, 300)));
    }
}
