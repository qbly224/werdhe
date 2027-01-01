// Passages autorisés d'une réservation d'un statut à l'autre, selon qui agit.
// Un statut demandé depuis une étape qui n'y mène pas est refusé : un candidat refusé ne peut pas
// reprendre le parcours, et une location active ne peut pas être ramenée en arrière.
// (La caution, le bail et la fin de location ont leurs propres routes, avec leurs propres contrôles.)
// Forme : action -> { statut visé: [statuts de départ acceptés] }

var AVANT_ACCORD = ['en_attente', 'dossier_requis', 'en_examen'];

// PATCH /reservations/:id/statut — locataire de la réservation
var PAR_LOCATAIRE = {
  echanges:        ['acceptee', 'echanges'],
  caution_requise: ['acceptee', 'echanges', 'caution_requise'],
};

// PATCH /reservations/:id/statut — propriétaire du logement
var PAR_PROPRIETAIRE = {
  echanges:      ['acceptee', 'echanges'],
  bail_en_cours: ['caution_payee', 'bail_en_cours'],
};

// PATCH /reservations/:id/decision — propriétaire du logement
var DECISIONS = {
  dossier_requis: AVANT_ACCORD,
  acceptee:       AVANT_ACCORD,
  echanges:       ['acceptee', 'echanges'],
  refusee:        AVANT_ACCORD.concat(['acceptee', 'echanges', 'caution_requise', 'caution_payee']),
  bail_en_cours:  ['caution_payee', 'bail_en_cours'],
};

// PATCH /reservations/:id/traiter — annulation par le propriétaire, tant que le bail n'est pas engagé
var ANNULABLE_PAR_PROPRIETAIRE = DECISIONS.refusee;

// Dépôt du dossier : seulement quand le propriétaire l'a demandé
var DOSSIER_ATTENDU = ['dossier_requis'];

// Statuts de départ acceptés pour aller vers `vise`, ou null si ce passage n'existe pas.
function departsPour(table, vise) {
  return Object.prototype.hasOwnProperty.call(table, vise) ? table[vise] : null;
}

module.exports = {
  PAR_LOCATAIRE, PAR_PROPRIETAIRE, DECISIONS,
  ANNULABLE_PAR_PROPRIETAIRE, DOSSIER_ATTENDU, departsPour,
};
