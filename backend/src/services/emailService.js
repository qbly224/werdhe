const { Resend } = require('resend');
const { PLANS } = require('../config/plans');

const resend = new Resend(process.env.RESEND_API_KEY);

// ─── BADGE DE MARQUE (table-based, fiable dans tous les clients mail) ──
function logoBadge() {
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;"><tr>
    <td style="width:40px;height:40px;"><img src="https://werdhe.com/logo192.png" width="40" height="40" alt="Werdhe" style="display:block;border-radius:11px;width:40px;height:40px;" /></td>
    <td style="padding-left:10px;vertical-align:middle;font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-weight:800;font-size:19px;color:#fff;letter-spacing:-0.3px;">Werdhe</td>
  </tr></table>`;
}

// ================================
// EMAIL RESET MOT DE PASSE
// ================================
const envoyerEmailReset = async (email, prenom, lienReset) => {
  try {
    await resend.emails.send({
      from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
      to: email,
      subject: 'Réinitialisation de votre mot de passe Werdhe',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin:0;padding:0;background:#F7F8F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
          <div style="max-width:480px;margin:0 auto;padding:40px 16px;">
            <div style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
              <div style="background:#14251A;padding:32px 24px;text-align:center;">
                ${logoBadge()}
              </div>
              <div style="padding:36px 32px;">
                <h1 style="margin:0 0 16px;font-size:20px;font-weight:800;color:#1B2B22;">Réinitialisation du mot de passe</h1>
                <p style="margin:0 0 8px;color:#444;line-height:1.6;font-size:15px;">Bonjour <strong>${prenom}</strong>,</p>
                <p style="margin:0 0 28px;color:#444;line-height:1.6;font-size:15px;">Vous avez demandé la réinitialisation de votre mot de passe. Cliquez sur le bouton ci-dessous pour en choisir un nouveau.</p>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 28px;">
                  <tr><td style="border-radius:10px;background:#1B6B3A;">
                    <a href="${lienReset}" style="display:inline-block;padding:14px 32px;color:#fff;text-decoration:none;font-weight:700;font-size:15px;border-radius:10px;">Réinitialiser mon mot de passe</a>
                  </td></tr>
                </table>
                <div style="background:#FFF8E1;border-left:3px solid #F5A623;border-radius:6px;padding:12px 16px;font-size:13px;color:#7A5B00;">Ce lien expire dans <strong>1 heure</strong>. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</div>
              </div>
              <div style="background:#FAFAFA;padding:20px;text-align:center;font-size:12px;color:#999;border-top:1px solid #F0F0F0;">© 2026 Werdhe · Guinée</div>
            </div>
          </div>
        </body>
        </html>
      `
    });
    return true;
  } catch (err) {
    console.error('Erreur email reset:', err);
    return false;
  }
};

// ================================
// EMAIL DOCUMENT (facture, quittance, contrat)
// ================================
const envoyerEmailDocument = async ({
  email, prenom, typeDocument, numeroDocument,
  htmlDocument, nomFichier
}) => {
  const titres = {
    facture: 'Votre facture Werdhe',
    quittance: 'Votre quittance de loyer Werdhe',
    contrat_bail: 'Votre contrat de bail Werdhe'
  };

  const descriptions = {
    facture: 'Veuillez trouver ci-joint votre facture de loyer.',
    quittance: 'Veuillez trouver ci-joint votre quittance de loyer mensuelle.',
    contrat_bail: 'Veuillez trouver ci-joint votre contrat de bail.'
  };

  const abreviations = {
    facture: 'FA',
    quittance: 'QT',
    contrat_bail: 'CB'
  };

  const libelles = {
    facture: 'Facture de loyer',
    quittance: 'Quittance de loyer',
    contrat_bail: 'Contrat de bail'
  };

  try {
    const envoi = await resend.emails.send({
      from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
      to: email,
      subject: `${titres[typeDocument] || 'Document Werdhe'} - ${numeroDocument}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin:0;padding:0;background:#F7F8F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
          <div style="max-width:520px;margin:0 auto;padding:40px 16px;">
            <div style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
              <div style="background:#14251A;padding:32px 24px;text-align:center;">
                ${logoBadge()}
              </div>
              <div style="padding:36px 32px;">
                <p style="margin:0 0 8px;color:#444;line-height:1.7;font-size:15px;">Bonjour <strong>${prenom}</strong>,</p>
                <p style="margin:0 0 24px;color:#444;line-height:1.7;font-size:15px;">${descriptions[typeDocument] || 'Veuillez trouver ci-joint votre document.'}</p>

                <div style="background:#F7F8F7;border-radius:12px;padding:24px;margin:0 0 24px;text-align:center;">
                  <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 10px;"><tr>
                    <td style="width:52px;height:52px;border-radius:14px;background:#1B6B3A;text-align:center;vertical-align:middle;font-weight:800;font-size:16px;color:#fff;font-family:-apple-system,'Segoe UI',Arial,sans-serif;">${abreviations[typeDocument] || 'DOC'}</td>
                  </tr></table>
                  <div style="font-size:19px;font-weight:800;color:#1B5E20;">${numeroDocument}</div>
                  <div style="font-size:13px;color:#777;margin-top:4px;">${libelles[typeDocument] || 'Document'}</div>
                </div>

                <p style="margin:0 0 20px;color:#444;line-height:1.7;font-size:14px;">Vous pouvez également retrouver ce document dans votre espace personnel Werdhe, dans la section <strong>« Factures »</strong>.</p>

                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 20px;">
                  <tr><td style="border-radius:10px;background:#1B6B3A;">
                    <a href="${process.env.FRONTEND_URL}/dashboard" style="display:inline-block;padding:13px 28px;color:#fff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">Voir mes documents</a>
                  </td></tr>
                </table>

                <div style="background:#FAFAFA;border-radius:8px;padding:14px;font-size:12px;color:#999;">Ce document est généré automatiquement par Werdhe et constitue une preuve officielle.</div>
              </div>
              <div style="background:#FAFAFA;padding:20px;text-align:center;font-size:12px;color:#999;border-top:1px solid #F0F0F0;">
                © 2026 Werdhe · Plateforme de location immobilière en Guinée<br>
                Transparence · Sécurité · Simplicité
              </div>
            </div>
          </div>
        </body>
        </html>
      `,
      // Pièce jointe HTML comme document
      attachments: [
        {
          filename: nomFichier || `${numeroDocument}.html`,
          content: Buffer.from(htmlDocument).toString('base64'),
          content_type: 'text/html'
        }
      ]
    });
    if (envoi && envoi.error) throw new Error(envoi.error.message || 'Envoi refusé');
    return true;
  } catch (err) {
    console.error('Erreur email document:', err);
    return false;
  }
};

// ================================
// EMAIL CONFIRMATION RÉSERVATION
// ================================
const envoyerEmailReservation = async ({ email, prenom, logement, dateDebut, montant }) => {
  try {
    await resend.emails.send({
      from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
      to: email,
      subject: 'Votre réservation Werdhe est confirmée !',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin:0;padding:0;background:#F7F8F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
          <div style="max-width:480px;margin:0 auto;padding:40px 16px;">
            <div style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
              <div style="background:#14251A;padding:32px 24px;text-align:center;">
                ${logoBadge()}
              </div>
              <div style="padding:32px;">
                <p style="margin:0 0 8px;color:#444;font-size:15px;line-height:1.7;">Bonjour <strong>${prenom}</strong>,</p>
                <p style="margin:0 0 20px;color:#1B6B3A;font-size:16px;font-weight:700;line-height:1.7;">Votre réservation a été confirmée !</p>
                <div style="background:#F7F8F7;border-radius:10px;padding:16px 18px;margin:0 0 20px;">
                  <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:0.5px solid #EEE;"><span style="font-size:13px;color:#888;">Logement</span><span style="font-size:13px;font-weight:600;color:#1B2B22;">${logement}</span></div>
                  <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:0.5px solid #EEE;"><span style="font-size:13px;color:#888;">Date d'entrée</span><span style="font-size:13px;font-weight:600;color:#1B2B22;">${dateDebut}</span></div>
                  <div style="display:flex;justify-content:space-between;padding:7px 0;"><span style="font-size:13px;color:#888;">Montant</span><span style="font-size:13px;font-weight:600;color:#1B2B22;">${Number(montant).toLocaleString()} GNF</span></div>
                </div>
                <p style="margin:0;color:#444;font-size:14px;line-height:1.7;">Connectez-vous à votre espace Werdhe pour effectuer votre paiement.</p>
              </div>
              <div style="background:#FAFAFA;padding:20px;text-align:center;font-size:12px;color:#999;border-top:1px solid #F0F0F0;">© 2026 Werdhe · Guinée</div>
            </div>
          </div>
        </body>
        </html>
      `
    });
    return true;
  } catch (err) {
    console.error('Erreur email réservation:', err);
    return false;
  }
};
// ─── TEMPLATE DE BASE ──────────────────────────────────────────────
function templateBase(contenu, titre) {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/><title>${titre || 'Werdhe'}</title></head>
  <body style="margin:0;padding:0;background:#F7F8F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <div style="max-width:580px;margin:0 auto;padding:24px 16px 48px;">
  <div style="background:#14251A;border-radius:14px;padding:16px;margin-bottom:16px;text-align:center;">
    ${logoBadge()}
  </div>
  <div style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">${contenu}</div>
  <div style="text-align:center;margin-top:24px;">
    <p style="font-size:12px;color:#aaa;margin:0 0 8px;">Werdhe · Plateforme immobilière Guinée</p>
    <p style="font-size:12px;color:#aaa;margin:0;">
      <a href="https://werdhe.com" style="color:#1B6B3A;text-decoration:none;">werdhe.com</a> &nbsp;·&nbsp;
      <a href="mailto:contact@werdhe.com" style="color:#1B6B3A;text-decoration:none;">contact@werdhe.com</a>
    </p>
  </div></div></body></html>`;
}
// ─── HEADER COLORÉ ────────────────────────────────────────────────
function hdr(couleur, emoji, titre, sous) {
  return `<div style="background:${couleur};padding:28px 24px;text-align:center;">
    <h1 style="color:#fff;font-size:19px;font-weight:800;margin:0 0 4px;">${titre}</h1>
    ${sous ? `<p style="color:rgba(255,255,255,0.75);font-size:13px;margin:0;">${sous}</p>` : ''}
  </div>`;
}
// ─── BOUTON CTA ───────────────────────────────────────────────────
function btn(texte, url, couleur) {
  var texteClean = String(texte).replace(/^[\p{Extended_Pictographic}‍️]+\s*/u, '').trim();
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px auto 8px;"><tr><td style="border-radius:10px;background:${couleur||'#1B6B3A'};">
    <a href="${url}" style="display:inline-block;padding:12px 26px;color:#fff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">${texteClean}</a>
  </td></tr></table>`;
}
// ─── LIGNE INFO ──────────────────────────────
function ligne(label, valeur) {
  return `<div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:0.5px solid #F0F0F0;">
    <span style="font-size:13px;color:#888;">${label}</span>
    <span style="font-size:13px;font-weight:600;color:#1B2B22;">${valeur}</span>
  </div>`;
}
// ══════════════════════════════════════════════════════════════════
// FONCTIONS D'ENVOI
// ══
async function envoyer(to, subject, html) {
  var sante = require('./santeService');
  try {
    var rep = await resend.emails.send({ from: process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>', to: Array.isArray(to) ? to : [to], subject, html });
    // Le SDK Resend ne lève pas d'exception en cas de refus : il renvoie { error }.
    if (rep && rep.error) { sante.noterEmail(false, rep.error.message || rep.error.name); console.warn('[Email]', rep.error.message || rep.error.name); return false; }
    sante.noterEmail(true);
    return true;
  } catch (err) { sante.noterEmail(false, err.message); console.warn('[Email]', err.message); return false; }
}
// ─── BIENVENUE ──────────────────────────────────
const emailBienvenue = async (user) => {
  var estProprio = user.role === 'proprietaire' || user.role === 'les_deux';
  return envoyer(user.email, 'Bienvenue sur Werdhe !', templateBase(`
    ${hdr('linear-gradient(135deg,#1B2B22,#1B6B3A)', '', 'Bienvenue sur Werdhe !', 'Compte créé avec succès')}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;">Bonjour <strong>${user.prenom}</strong>, ${estProprio ? 'publiez votre premier bien et recevez des candidatures.' : 'cherchez votre logement idéal parmi nos annonces.'}</p>
      <div style="background:#F7F8F7;border-radius:10px;padding:14px 18px;margin:16px 0;">
        ${ligne('Email', user.email)}${ligne('Rôle', estProprio ? 'Propriétaire' : 'Locataire')}
      </div>
      ${btn(estProprio ? 'Mon dashboard' : 'Chercher un logement', 'https://werdhe.com/dashboard', '#1B6B3A')}
    </div>`, 'Bienvenue'));
};
// ─── NOUVELLE CANDIDATURE (proprio) ─────────────
const emailNouvelleCandidature = async (proprio, locataire, logement, message) => {
  return envoyer(proprio.email, 'Nouvelle candidature pour ' + logement.titre, templateBase(`
    ${hdr('#1565C0', '', 'Nouvelle candidature !', logement.titre)}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;"><strong>${locataire.prenom} ${locataire.nom}</strong> vient de postuler pour votre logement.</p>
      <div style="background:#F7F8F7;border-radius:10px;padding:14px 18px;margin:16px 0;">
        ${ligne('Logement', logement.titre)}${ligne('Candidat', locataire.prenom + ' ' + locataire.nom)}${ligne('Email', locataire.email)}
      </div>
      ${message ? `<p style="font-size:12px;color:#888;margin:0 0 6px;">Son message</p><div style="background:#F0F7FF;border-radius:10px;padding:12px 16px;margin-bottom:16px;font-size:14px;color:#1B2B22;line-height:1.6;white-space:pre-wrap;">${echapperHtml(message)}</div>` : ''}
      ${btn('Voir la candidature', 'https://werdhe.com/dashboard/reservations', '#1565C0')}
    </div>`, 'Nouvelle candidature'));
};
// ─── CANDIDATURE ACCEPTÉE (locataire) ────────────
const emailCandidatureAcceptee = async (locataire, proprio, logement) => {
  return envoyer(locataire.email, 'Candidature acceptée pour ' + logement.titre, templateBase(`
    ${hdr('#1B6B3A', '', 'Candidature acceptée !', 'Félicitations ' + locataire.prenom + ' !')}
    <div style="padding:24px;">
      <div style="background:#E8F5E9;border-radius:10px;padding:14px 18px;margin:16px 0;border-left:4px solid #1B6B3A;">
        ${ligne('Logement', logement.titre)}${ligne('Loyer', new Intl.NumberFormat('fr-FR').format(logement.prix_mensuel) + ' GNF/mois')}${ligne('Propriétaire', proprio.prenom + ' ' + proprio.nom)}
      </div>
      ${btn('Soumettre mon dossier', 'https://werdhe.com/dashboard', '#1B6B3A')}
    </div>`, 'Candidature acceptée'));
};
// ─── CANDIDATURE REFUSÉE (locataire) ───────────────────────
const emailCandidatureRefusee = async (locataire, logement, motif) => {
  return envoyer(locataire.email, 'Candidature non retenue pour ' + logement.titre, templateBase(`
    ${hdr('#B71C1C', '', 'Candidature non retenue', logement.titre)}
    <div style="padding:24px;">
      ${motif ? `<div style="background:#FFEBEE;border-radius:10px;padding:12px 16px;margin-bottom:16px;font-size:13px;color:#B71C1C;"><strong>Motif :</strong> ${motif}</div>` : ''}
      ${btn('Voir d\'autres logements', 'https://werdhe.com/logements', '#1B6B3A')}
    </div>`, 'Candidature non retenue'));
};
// ─── RAPPEL LOYER (J-3) ──────────────────────────
const emailRappelLoyer = async (locataire, logement, montant) => {
  return envoyer(locataire.email, 'Rappel : loyer dû dans 3 jours', templateBase(`
    ${hdr('#E65100', '', 'Rappel de paiement', 'Dans 3 jours')}
    <div style="padding:24px;">
      <div style="background:#FFF3E0;border-radius:10px;padding:14px 18px;margin:16px 0;border-left:4px solid #E65100;">
        ${ligne('Logement', logement.titre)}${ligne('Montant', new Intl.NumberFormat('fr-FR').format(montant) + ' GNF')}
      </div>
      ${btn('Payer maintenant', 'https://werdhe.com/dashboard', '#E65100')}
    </div>`, 'Rappel loyer'));
};
// ─── LOYER EN RETARD (J+5) ────────────────────────
const emailLoyerEnRetard = async (locataire, proprio, logement, montant) => {
  return envoyer(locataire.email, 'Loyer en retard pour ' + logement.titre, templateBase(`
    ${hdr('#B71C1C', '', 'Loyer en retard', 'Action requise')}
    <div style="padding:24px;">
      <div style="background:#FFEBEE;border-radius:10px;padding:14px 18px;margin:16px 0;border-left:4px solid #B71C1C;">
        ${ligne('Logement', logement.titre)}${ligne('Montant', new Intl.NumberFormat('fr-FR').format(montant) + ' GNF')}${ligne('Retard', '5 jours')}
      </div>
      ${btn('Régulariser', 'https://werdhe.com/dashboard', '#B71C1C')}
    </div>`, 'Loyer en retard'));
};
// ─── NOUVEAU MESSAGE ────────────────────────
const emailNouveauMessage = async (destinataire, expediteur, apercu) => {
  return envoyer(destinataire.email, 'Nouveau message de ' + expediteur.prenom, templateBase(`
    ${hdr('#7B1FA2', '', 'Nouveau message', 'De ' + expediteur.prenom + ' ' + expediteur.nom)}
    <div style="padding:24px;">
      <div style="background:#F3E5F5;border-radius:10px;padding:14px 18px;margin:16px 0;border-left:4px solid #7B1FA2;font-size:14px;color:#333;font-style:italic;">
        "${(apercu||'').slice(0,120)}${(apercu||'').length>120?'...':''}"
      </div>
      ${btn('Répondre', 'https://werdhe.com/dashboard', '#7B1FA2')}
    </div>`, 'Nouveau message'));
};
// ─── BAIL BIENTÔT EXPIRANT (J-30) ──────────────────────────
const emailBailExpirant = async (locataire, proprio, logement, dateExpiration) => {
  return envoyer(locataire.email, 'Bail expirant pour ' + logement.titre, templateBase(`
    ${hdr('#1565C0', '', 'Bail expirant bientôt', 'Dans 30 jours')}
    <div style="padding:24px;">
      <div style="background:#E3F2FD;border-radius:10px;padding:14px 18px;margin:16px 0;border-left:4px solid #1565C0;">
        ${ligne('Logement', logement.titre)}${ligne('Expiration', new Date(dateExpiration).toLocaleDateString('fr-FR'))}${ligne('Propriétaire', proprio.prenom)}
      </div>
      ${btn('Contacter le proprio', 'https://werdhe.com/dashboard', '#1565C0')}
    </div>`, 'Bail expirant'));
};
// ─── PRÉAVIS REÇU ──────────────────────────
const emailPreavisRecu = async (destinataire, expediteur, logement, motif) => {
  return envoyer(destinataire.email, 'Préavis reçu pour ' + logement.titre, templateBase(`
    ${hdr('#37474F', '', 'Préavis reçu', logement.titre)}
    <div style="padding:24px;">
      <div style="background:#ECEFF1;border-radius:10px;padding:14px 18px;margin:16px 0;border-left:4px solid #37474F;">
        ${ligne('De', expediteur.prenom + ' ' + expediteur.nom)}${ligne('Date', new Date().toLocaleDateString('fr-FR'))}${motif ? ligne('Motif', motif) : ''}
      </div>
      ${btn('Voir le préavis', 'https://werdhe.com/dashboard', '#37474F')}
    </div>`, 'Préavis reçu'));
};
// ─── RÉCLAMATION D'UN LOCATAIRE ────────────────
const emailReclamationRecue = async (proprio, logement, reclamation) => {
  return envoyer(proprio.email, 'Nouvelle réclamation pour ' + logement.titre, templateBase(`
    ${hdr('#E65100', '', 'Nouvelle réclamation', echapperHtml(logement.titre))}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;">Bonjour <strong>${echapperHtml(proprio.prenom)}</strong>, votre locataire signale un problème.</p>
      <div style="background:#FFF3E0;border-radius:10px;padding:14px 18px;margin:16px 0;border-left:4px solid #E65100;">
        <div style="font-size:14px;font-weight:700;color:#1B2B22;">${echapperHtml(reclamation.titre)}</div>
        ${reclamation.description ? `<div style="font-size:13px;color:#555;line-height:1.6;margin-top:6px;">${echapperHtml(reclamation.description)}</div>` : ''}
      </div>
      ${btn('Voir la réclamation', 'https://werdhe.com/dashboard/reclamations', '#1B6B3A')}
    </div>`, 'Nouvelle réclamation'));
};
// ─── LOCATION TERMINÉE PAR LE PROPRIÉTAIRE ─────
const emailLocationTerminee = async (locataire, proprio, logement) => {
  return envoyer(locataire.email, 'Votre location est terminée : ' + logement.titre, templateBase(`
    ${hdr('#37474F', '', 'Location terminée', echapperHtml(logement.titre))}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;">Bonjour <strong>${echapperHtml(locataire.prenom)}</strong>, votre propriétaire a mis fin à la location sur Werdhe.</p>
      <div style="background:#ECEFF1;border-radius:10px;padding:14px 18px;margin:16px 0;border-left:4px solid #37474F;">
        ${ligne('Propriétaire', echapperHtml(proprio.prenom + ' ' + proprio.nom))}${ligne('Date', new Date().toLocaleDateString('fr-FR', { timeZone: 'Africa/Conakry' }))}
      </div>
      <p style="font-size:14px;color:#555;line-height:1.7;">Vos paiements, quittances et documents restent dans votre espace. Si vous n'êtes pas d'accord, écrivez à votre propriétaire depuis la messagerie.</p>
      ${btn('Voir mes documents', 'https://werdhe.com/dashboard/documents', '#1B6B3A')}
    </div>`, 'Location terminée'));
};
// ─── PAIEMENT ENREGISTRÉ ───────────────────────
const emailPaiementEnregistre = async (locataire, logement, paiement) => {
  return envoyer(locataire.email, 'Paiement enregistré pour ' + logement.titre, templateBase(`
    ${hdr('#1B6B3A', '', 'Paiement confirmé !', 'Quittance disponible')}
    <div style="padding:24px;">
      <div style="background:#E8F5E9;border-radius:10px;padding:14px 18px;margin:16px 0;border-left:4px solid #1B6B3A;">
        ${ligne('Logement', logement.titre)}${ligne('Montant', new Intl.NumberFormat('fr-FR').format(paiement.montant) + ' GNF')}${ligne('Mode', paiement.mode_paiement||'Espèces')}${ligne('Statut', 'Confirmé')}
      </div>
      ${btn('Voir ma quittance', 'https://werdhe.com/dashboard', '#1B6B3A')}
    </div>`, 'Paiement confirmé'));
};

// ─── INVITATION À UNE ÉQUIPE AGENCE ─────────────────────────────────
const emailInvitationEquipe = async (email, agence, lienInvitation) => {
  return envoyer(email, agence.prenom + ' ' + agence.nom + ' vous invite sur Werdhe', templateBase(`
    ${hdr('linear-gradient(135deg,#1B2B22,#1B6B3A)', '', 'Invitation à une équipe Werdhe', agence.prenom + ' ' + agence.nom)}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;"><strong>${agence.prenom} ${agence.nom}</strong> vous invite à rejoindre son équipe sur Werdhe (plan Agence). Vous aurez accès aux mêmes biens, réservations et paiements que le compte principal.</p>
      <p style="font-size:13px;color:#888;">Si vous n'avez pas encore de compte Werdhe avec l'adresse <strong>${email}</strong>, créez-en un d'abord, puis cliquez sur le lien ci-dessous pour rejoindre l'équipe.</p>
      ${btn('Rejoindre l\'équipe', lienInvitation, '#1B6B3A')}
    </div>`, 'Invitation équipe'));
};

// ─── RAPPORT FINANCIER MENSUEL (plan Agence) ────────────────────────
const emailRapportMensuel = async (proprietaire, periode, pdfBuffer) => {
  try {
    await resend.emails.send({
      from: process.env.EMAIL_FROM || 'Werdhe <onboarding@resend.dev>',
      to: [proprietaire.email],
      subject: 'Votre rapport financier Werdhe pour ' + periode,
      html: templateBase(`
        ${hdr('linear-gradient(135deg,#1B2B22,#1B6B3A)', '', 'Rapport financier mensuel', periode)}
        <div style="padding:24px;">
          <p style="font-size:14px;color:#555;line-height:1.7;">Bonjour <strong>${proprietaire.prenom}</strong>, voici votre rapport financier automatique du mois, en pièce jointe (PDF).</p>
          ${btn('Voir mon dashboard', 'https://werdhe.com/dashboard', '#1B6B3A')}
        </div>`, 'Rapport financier mensuel'),
      attachments: [{
        filename: 'werdhe-rapport-' + periode + '.pdf',
        content: pdfBuffer.toString('base64'),
      }],
    });
    return true;
  } catch (err) { console.warn('[Email rapport mensuel]', err.message); return false; }
};

// ─── CONTACT SUPPORT PRIORITAIRE (plan Agence) ──────────────────────
function echapperHtml(texte) {
  return String(texte)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const envoyerEmailSupport = async (compte, sujet, message) => {
  var supportEmail = process.env.SUPPORT_EMAIL || 'contact@werdhe.com';
  return envoyer(supportEmail, '[Support Agence] ' + echapperHtml(sujet), templateBase(`
    ${hdr('#1565C0', '', 'Demande de support prioritaire', 'Compte Agence')}
    <div style="padding:24px;">
      <div style="background:#F7F8F7;border-radius:10px;padding:14px 18px;margin-bottom:16px;">
        ${ligne('Nom', echapperHtml(compte.prenom + ' ' + compte.nom))}${ligne('Email', echapperHtml(compte.email))}${ligne('Téléphone', echapperHtml(compte.telephone || '-'))}${ligne('Plan', echapperHtml(compte.plan))}
      </div>
      <p style="font-size:13px;color:#888;margin:0 0 4px;font-weight:700;">Sujet</p>
      <p style="font-size:14px;color:#1B2B22;margin:0 0 16px;">${echapperHtml(sujet)}</p>
      <p style="font-size:13px;color:#888;margin:0 0 4px;font-weight:700;">Message</p>
      <p style="font-size:14px;color:#555;line-height:1.7;white-space:pre-wrap;">${echapperHtml(message)}</p>
    </div>`, 'Support Agence'));
};

// ─── ACCÈS OFFERTS (actions admin) ──────────────────────────────────
// Le motif interne choisi par l'admin n'apparaît jamais ici : seul le
// message facultatif « au propriétaire » est transmis.
function nomPlan(plan) { return plan === 'agence' ? 'Agence' : plan === 'pro' ? 'Pro' : 'Gratuit'; }
function dateFr(iso) { return String(iso).split('-').reverse().join('/'); }
function blocMessage(message) {
  if (!message) return '';
  return `<div style="border-left:3px solid #F5A623;background:#FFFBF0;padding:12px 16px;margin:16px 0;border-radius:0 8px 8px 0;">
    <p style="font-size:13px;color:#555;line-height:1.7;margin:0;white-space:pre-wrap;">${echapperHtml(message)}</p>
  </div>`;
}

const emailAccesOffert = async (user, infos) => {
  var plan = nomPlan(infos.plan);
  var duree = infos.jusquau ? 'jusqu\'au <strong>' + dateFr(infos.jusquau) + '</strong>' : 'sans limite de durée';
  return envoyer(user.email, 'Votre accès ' + plan + ' Werdhe vous est offert', templateBase(`
    ${hdr('linear-gradient(135deg,#1B2B22,#1B6B3A)', '', 'Un accès ' + plan + ' vous est offert', 'De la part de l\'équipe Werdhe')}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;">Bonjour <strong>${echapperHtml(user.prenom)}</strong>, l'équipe Werdhe vous offre l'accès au plan <strong>${plan}</strong>, ${duree}.</p>
      ${blocMessage(infos.message)}
      ${btn('Ouvrir mon tableau de bord', 'https://werdhe.com/dashboard', '#1B6B3A')}
    </div>`, 'Accès offert'));
};

const emailAccesOffertBientotTermine = async (user, infos) => {
  var plan = nomPlan(infos.plan);
  var jours = infos.jours + ' jour' + (infos.jours > 1 ? 's' : '');
  return envoyer(user.email, 'Votre accès offert Werdhe se termine dans ' + jours, templateBase(`
    ${hdr('#F5A623', '', 'Votre accès offert se termine bientôt', 'Plan ' + plan)}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;">Bonjour <strong>${echapperHtml(user.prenom)}</strong>, votre accès offert au plan <strong>${plan}</strong> se termine le <strong>${dateFr(infos.jusquau)}</strong> (dans ${jours}).</p>
      <p style="font-size:14px;color:#555;line-height:1.7;">Ensuite, votre compte repassera au plan Gratuit (${PLANS.gratuit.max_biens} logements). Aucune donnée ne sera supprimée ; les biens au-delà de cette limite seront simplement masqués. Pour garder toutes les fonctionnalités, choisissez un abonnement.</p>
      ${btn('Voir les abonnements', 'https://werdhe.com/pricing', '#1B6B3A')}
    </div>`, 'Fin d\'accès offert'));
};

const emailAccesRevoque = async (user, infos) => {
  var plan = nomPlan(infos.plan);
  var cause = infos.motifFin === 'echeance' ? 'est arrivé à échéance' : 'a pris fin';
  var masques = infos.nbMasques > 0
    ? `<p style="font-size:14px;color:#555;line-height:1.7;">${infos.nbMasques} bien${infos.nbMasques > 1 ? 's' : ''} au-delà de la limite du plan Gratuit (${PLANS.gratuit.max_biens} logements) ${infos.nbMasques > 1 ? 'sont masqués' : 'est masqué'} : ${infos.nbMasques > 1 ? 'ils' : 'il'} ne ${infos.nbMasques > 1 ? 'sont' : 'est'} pas supprimé${infos.nbMasques > 1 ? 's' : ''} et ${infos.nbMasques > 1 ? 'reviendront' : 'reviendra'} en ligne avec un abonnement.</p>`
    : '';
  return envoyer(user.email, 'Votre accès offert Werdhe est terminé', templateBase(`
    ${hdr('#1B2B22', '', 'Votre accès offert est terminé', 'Plan ' + plan)}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;">Bonjour <strong>${echapperHtml(user.prenom)}</strong>, votre accès offert au plan <strong>${plan}</strong> ${cause}. Votre compte repasse au plan Gratuit ; toutes vos données sont conservées.</p>
      ${masques}
      ${blocMessage(infos.message)}
      ${btn('Voir les abonnements', 'https://werdhe.com/pricing', '#1B6B3A')}
    </div>`, 'Accès offert terminé'));
};

// ─── PAIEMENT MOBILE DÉCLARÉ : à vérifier par le propriétaire ──────────────
// Envoyé au propriétaire à chaque nouvelle déclaration du locataire (aucun SMS).
const emailPaiementDeclare = async (proprio, locataire, d) => {
  var montant = new Intl.NumberFormat('fr-FR').format(d.montant) + ' GNF';
  var titre = d.especes ? 'Paiement en espèces à vérifier' : 'Paiement mobile à vérifier';
  var lignes = d.especes
    ? ligne('Bien', echapperHtml(d.logement_titre)) + ligne('Montant', montant) + ligne('Remis en', 'Espèces') + ligne('Référence', echapperHtml(d.code_transaction)) + ligne('Période', echapperHtml(d.periode_libelle))
    : ligne('Bien', echapperHtml(d.logement_titre)) + ligne('Montant', montant) + ligne('Reçu sur', echapperHtml(d.operateur_label)) + ligne('Code de transaction', echapperHtml(d.code_transaction)) + ligne('Période', echapperHtml(d.periode_libelle));
  var consigne = d.especes
    ? 'Vérifiez que ce montant vous a bien été remis en main propre avant de confirmer. Le loyer ne sera marqué payé qu\'après votre confirmation.'
    : 'Vérifiez sur votre téléphone que ce montant est bien arrivé avec ce code avant de confirmer. Le loyer ne sera marqué payé qu\'après votre confirmation.';
  return envoyer(proprio.email, titre + ' : ' + locataire.prenom, templateBase(`
    ${hdr('#1B6B3A', '', titre, echapperHtml(locataire.prenom + ' ' + locataire.nom) + ' déclare avoir payé')}
    <div style="padding:24px;">
      <div style="background:#F7F8F7;border-radius:10px;padding:14px 18px;margin:0 0 16px;">
        ${lignes}
      </div>
      <p style="font-size:14px;color:#555;line-height:1.7;margin:0;">${consigne}</p>
      ${btn('Vérifier le paiement', 'https://www.werdhe.com/dashboard/paiements', '#1B6B3A')}
    </div>`, titre));
};

// ─── ALERTE SANTÉ (vers l'administrateur : un service ne fonctionne plus, ou revient) ───
const emailAlerteSante = async (a) => {
  var cfgAbo = require('../config/paiementAbonnement');
  var libelle = { ok: 'Retour à la normale', degrade: 'Service dégradé', panne: 'Panne' }[a.statut] || a.statut;
  var couleur = a.statut === 'ok' ? '#1B6B3A' : (a.statut === 'panne' ? '#B3261E' : '#B26A00');
  var lignes = (a.problemes || []).map(function(p) { return ligne(echapperHtml(p.nom), echapperHtml(p.detail)); }).join('');
  return envoyer(cfgAbo.emailAdmin(), '[Werdhe] ' + libelle, templateBase(`
    ${hdr(couleur, '', libelle, 'Contrôle automatique du ' + new Date(a.date).toLocaleString('fr-FR', { timeZone: 'Africa/Conakry' }))}
    <div style="padding:24px;">
      ${a.statut === 'ok'
        ? '<p style="font-size:14px;color:#555;line-height:1.7;margin:0 0 16px;">Tous les services fonctionnent de nouveau.</p>'
        : '<p style="font-size:14px;color:#555;line-height:1.7;margin:0 0 16px;">Au moins un service ne fonctionne pas comme prévu :</p><div style="background:#F7F8F7;border-radius:10px;padding:14px 18px;margin:0 0 16px;">' + lignes + '</div>'}
      ${btn('Voir l’état des services', 'https://www.werdhe.com/admin', couleur)}
    </div>`, 'Alerte Werdhe'));
};

// ─── DEMANDES D'ABONNEMENT (paiement Orange Money manuel) ───────────────
const FRONT_URL = process.env.FRONTEND_URL || 'https://www.werdhe.com';
function gnf(n) { return new Intl.NumberFormat('fr-FR').format(Number(n)) + ' GNF'; }

// Vers l'administrateur : une demande à vérifier.
const emailDemandeAbonnementAdmin = async (user, d) => {
  var cfgAbo = require('../config/paiementAbonnement');
  return envoyer(cfgAbo.emailAdmin(), 'Abonnement à vérifier : ' + echapperHtml(user.prenom + ' ' + user.nom) + ' (' + d.code + ')', templateBase(`
    ${hdr('#1B6B3A', '', 'Nouvelle demande d’abonnement', 'Paiement Orange Money à vérifier')}
    <div style="padding:24px;">
      <div style="background:#F7F8F7;border-radius:10px;padding:14px 18px;margin:0 0 16px;">
        ${ligne('Demande', echapperHtml(d.code))}${ligne('Propriétaire', echapperHtml(user.prenom + ' ' + user.nom))}${ligne('E-mail', echapperHtml(user.email))}${ligne('Téléphone', echapperHtml(user.telephone || '-'))}
        ${ligne('Plan', nomPlan(d.plan))}${ligne('Durée', d.duree_mois + ' mois')}${ligne('Montant attendu', gnf(d.montant))}${d.code_promo ? ligne('Code promo', echapperHtml(d.code_promo)) : ''}
        ${ligne('Référence du paiement', echapperHtml(d.reference_paiement))}${d.numero_expediteur ? ligne('Payé depuis', echapperHtml(d.numero_expediteur)) : ''}
      </div>
      <p style="font-size:14px;color:#555;line-height:1.7;margin:0;">Vérifiez sur Orange Money que ce montant est bien arrivé avec cette référence, puis confirmez la demande dans l’espace admin : l’abonnement sera activé automatiquement.</p>
      ${btn('Ouvrir les demandes', FRONT_URL + '/admin', '#1B6B3A')}
    </div>`, 'Demande d’abonnement'));
};

// Vers un nouveau superviseur : invitation avec lien pour choisir son mot de passe (aucun mot de passe envoyé).
const emailInvitationSuperviseur = async (user, lien, expireHeures) => {
  return envoyer(user.email, 'Invitation : accès superviseur Werdhe', templateBase(`
    ${hdr('#1B6B3A', '', 'Accès superviseur Werdhe', 'Consultation seule')}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;margin:0 0 16px;">Bonjour ${echapperHtml(user.prenom)}, un compte superviseur Werdhe a été créé pour vous. Il permet de consulter l’espace d’administration, sans pouvoir rien modifier. Choisissez votre mot de passe avec le bouton ci-dessous.</p>
      ${btn('Choisir mon mot de passe', lien, '#1B6B3A')}
      <p style="font-size:13px;color:#777;line-height:1.6;margin:16px 0 0;">Ce lien expire dans ${expireHeures} heures et ne sert qu’une fois. À chaque connexion, un code de vérification vous sera envoyé par e-mail. Si vous n’attendiez pas ce message, ignorez-le.</p>
    </div>`, 'Invitation superviseur'));
};

// Vers le propriétaire : demande bien reçue (aucun délai promis).
const emailDemandeAbonnementRecue = async (user, d) => {
  return envoyer(user.email, 'Demande d’abonnement reçue (' + d.code + ')', templateBase(`
    ${hdr('#1B6B3A', '', 'Demande reçue', 'Nous vérifions votre paiement')}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;margin:0 0 16px;">Bonjour ${echapperHtml(user.prenom)}, nous avons bien reçu votre demande d’abonnement. Votre accès sera activé dès que nous aurons vérifié la réception de votre paiement Orange Money. Vous recevrez alors votre facture par e-mail.</p>
      <div style="background:#F7F8F7;border-radius:10px;padding:14px 18px;margin:0 0 16px;">
        ${ligne('Demande', echapperHtml(d.code))}${ligne('Plan', nomPlan(d.plan))}${ligne('Durée', d.duree_mois + ' mois')}${ligne('Montant', gnf(d.montant))}${ligne('Référence du paiement', echapperHtml(d.reference_paiement))}
      </div>
    </div>`, 'Demande d’abonnement reçue'));
};

// Vers le propriétaire : demande refusée, avec le motif.
const emailDemandeAbonnementRefusee = async (user, d) => {
  return envoyer(user.email, 'Votre demande d’abonnement n’a pas pu être validée (' + d.code + ')', templateBase(`
    ${hdr('#B3261E', '', 'Demande non validée', echapperHtml(d.code))}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;margin:0 0 12px;">Bonjour ${echapperHtml(user.prenom)}, nous n’avons pas pu valider votre demande d’abonnement.</p>
      <div style="background:#FDECEA;border-radius:10px;padding:14px 18px;margin:0 0 16px;"><p style="font-size:13px;color:#7A1A14;margin:0;white-space:pre-wrap;"><b>Motif :</b> ${echapperHtml(d.motif_refus || '')}</p></div>
      <p style="font-size:14px;color:#555;line-height:1.7;margin:0;">Vous pouvez refaire une demande depuis la page Tarifs, ou nous écrire à contact@werdhe.com.</p>
      ${btn('Voir les tarifs', FRONT_URL + '/pricing', '#1B6B3A')}
    </div>`, 'Demande non validée'));
};

// ─── RELANCE DU LOYER PAR LE PROPRIÉTAIRE ─────────────────────────
// situation.statut : 'en_retard' (jours_retard) ou 'a_payer' (échéance aujourd'hui)
const emailRelanceLoyer = async (locataire, proprio, logement, situation) => {
  var enRetard = situation.statut === 'en_retard';
  var retard = situation.jours_retard + ' jour' + (situation.jours_retard > 1 ? 's' : '');
  var qui = echapperHtml((proprio.prenom + ' ' + proprio.nom).trim() || 'Votre propriétaire');
  return envoyer(locataire.email, (enRetard ? 'Loyer en retard' : 'Rappel de loyer') + ' : ' + logement.titre, templateBase(`
    ${hdr(enRetard ? '#B71C1C' : '#E65100', '', enRetard ? 'Loyer en retard' : 'Rappel de loyer', 'Relance de ' + qui)}
    <div style="padding:24px;">
      <p style="font-size:14px;color:#555;line-height:1.7;margin:0 0 12px;">Bonjour ${echapperHtml(locataire.prenom)}, ${qui} vous rappelle que votre loyer de <b>${echapperHtml(situation.libelle)}</b> n'a pas encore été reçu${enRetard ? ' (' + retard + ' de retard)' : ''}.</p>
      <div style="background:${enRetard ? '#FFEBEE' : '#FFF3E0'};border-radius:10px;padding:14px 18px;margin:0 0 16px;border-left:4px solid ${enRetard ? '#B71C1C' : '#E65100'};">
        ${ligne('Logement', echapperHtml(logement.titre))}${ligne('Loyer de', echapperHtml(situation.libelle))}${ligne('Montant', gnf(situation.montant))}${enRetard ? ligne('Retard', retard) : ''}
      </div>
      <p style="font-size:13px;color:#777;line-height:1.6;margin:0;">Si vous avez déjà payé, déclarez votre paiement depuis votre espace Werdhe pour que votre propriétaire le confirme.</p>
      ${btn('Voir mon loyer', FRONT_URL + '/dashboard/paiements', enRetard ? '#B71C1C' : '#E65100')}
    </div>`, 'Relance de loyer'));
};

module.exports = {
  envoyerEmailReset,
  envoyerEmailDocument,
  envoyerEmailReservation,
  emailBienvenue,
  emailNouvelleCandidature,
  emailCandidatureAcceptee,
  emailCandidatureRefusee,
  emailRappelLoyer,
  emailLoyerEnRetard,
  emailNouveauMessage,
  emailBailExpirant,
  emailPreavisRecu,
  emailLocationTerminee,
  emailReclamationRecue,
  emailPaiementEnregistre,
  emailPaiementDeclare,
  emailInvitationEquipe,
  emailRapportMensuel,
  envoyerEmailSupport,
  emailAccesOffert,
  emailAccesOffertBientotTermine,
  emailAccesRevoque,
  emailDemandeAbonnementAdmin,
  emailDemandeAbonnementRecue,
  emailDemandeAbonnementRefusee,
  emailRelanceLoyer,
  emailInvitationSuperviseur,
  emailAlerteSante,
};
