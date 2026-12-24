<?php
/*
 * Réglages de connexion à MySQL (Laragon).
 * Ne mettez pas de mot de passe ici : créez plutôt un fichier « config.local.php » à côté
 * (dans C:\laragon\www\gestion-boutique\api\), il remplace ces valeurs et n'est jamais écrasé
 * lors d'une mise à jour du site.
 */
return [
    'hote' => '127.0.0.1',
    'port' => 3306,
    'base' => 'cyberlink_boutique',
    'utilisateur' => 'root',
    'mot_de_passe' => '',
    // Seule cette adresse peut devenir le tout premier administrateur (base vide).
    'admin_initial' => 'cyberlinkafrique0@gmail.com',
    // EN LIGNE : code secret à taper pour créer ce premier administrateur. À mettre UNIQUEMENT dans
    // config.local.php sur le serveur, ex. 'code_installation' => 'une-phrase-longue-et-secrete'.
    'code_installation' => '',

    // Durée d'une session sur un appareil (prolongée à chaque utilisation).
    'duree_session_jours' => 60,

    // Connexion avec Google : l'« ID client » OAuth créé dans la console Google Cloud
    // (API et services > Identifiants > ID client OAuth > Application Web), du genre
    // '123456789-abc.apps.googleusercontent.com'. À mettre dans config.local.php.
    'google_client_id' => '',

    // EN LIGNE, OBLIGATOIRE : adresse publique du site, utilisée dans les liens des e-mails.
    // ex. 'adresse_site' => 'https://www.cyberlink-afrique.com/',
    // (sans ce réglage, les e-mails ne partent que depuis un poste local).

    // Derrière Cloudflare ou le proxy de l'hébergeur : adresses IP de ces proxys, pour lire la
    // vraie adresse des visiteurs (limites d'essais). Laisser vide sinon.
    'proxys' => [],

    // Indicatif ajouté aux numéros à 8 chiffres pour les SMS (Burkina Faso).
    'indicatif' => '226',

    // E-mails (code perdu de l'espace client). À copier dans config.local.php et à remplir. Exemple Gmail :
    // créez un « mot de passe d'application » (Compte Google > Sécurité > Validation en deux étapes).
    // 'smtp' => [
    //     'hote' => 'smtp.gmail.com', 'port' => 465, 'securite' => 'ssl',
    //     'utilisateur' => 'adresse@gmail.com', 'mot_de_passe' => 'mot-de-passe-application',
    //     'nom_expediteur' => 'Cyberlink Afrique',
    // ],

    // SMS : l'adresse de l'API de votre fournisseur. {numero}, {message} et {expediteur} sont remplacés.
    // Exemple d'API simple (GET) :
    // 'sms' => ['url' => 'https://fournisseur.example/api/send?login=XXX&key=YYY&to={numero}&text={message}&from={expediteur}'],
    // Exemple JSON (POST) :
    // 'sms' => [
    //     'url' => 'https://fournisseur.example/v1/sms', 'methode' => 'POST', 'format' => 'json',
    //     'entetes' => ['Content-Type: application/json', 'Authorization: Bearer VOTRE_CLE'],
    //     'corps' => '{"to":"{numero}","message":"{message}","sender":"{expediteur}"}',
    //     'expediteur' => 'CYBERLINK',
    // ],

    // WhatsApp automatique (API WhatsApp Business « Cloud API » de Meta) : prévient le client et les
    // techniciens quand une intervention est validée. Sans ce réglage, l'écran propose les boutons
    // WhatsApp (ouverture de WhatsApp avec le message déjà écrit).
    // 'whatsapp' => [
    //     'jeton' => 'JETON_D_ACCES_PERMANENT', 'numero_id' => 'IDENTIFIANT_DU_NUMERO',
    //     // Modèle approuvé par Meta, avec un seul paramètre {{1}} dans le corps (conseillé) :
    //     'modele' => 'annonce_intervention', 'langue' => 'fr',
    // ],

    // Essai : true = les SMS et e-mails sont écrits dans api/envois-essai.log au lieu d'être envoyés.
    'envoi_essai' => false,
];
