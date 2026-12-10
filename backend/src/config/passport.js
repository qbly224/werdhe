const passport       = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;

// La stratégie ne touche plus à la base : elle renvoie seulement l'identité telle que Google la certifie.
// C'est la route /auth/google/callback qui décide (connexion, création avec profil choisi, ou demande du profil)
// — voir services/googleAuthService.js.
passport.use(new GoogleStrategy({
  clientID:     process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL:  process.env.GOOGLE_CALLBACK_URL,
},
function(accessToken, refreshToken, profile, done) {
  var courriel = profile.emails && profile.emails[0] ? profile.emails[0] : null;
  var json = profile._json || {};
  // Google indique si l'adresse est vérifiée (email_verified) ; on n'accepte que les adresses vérifiées.
  var verifie = (courriel && courriel.verified === true) || json.email_verified === true || json.email_verified === 'true';
  if (!courriel || !courriel.value) return done(null, false, { message: 'Email Google non disponible' });
  return done(null, {
    googleId:    String(profile.id),
    email:       String(courriel.value).toLowerCase(),
    emailVerifie: !!verifie,
    prenom:      profile.name ? profile.name.givenName  : '',
    nom:         profile.name ? profile.name.familyName : '',
    photo:       profile.photos && profile.photos[0] ? profile.photos[0].value : null,
  });
}));

module.exports = passport;
