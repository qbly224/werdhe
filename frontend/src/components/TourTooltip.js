import { useEffect, useState } from 'react';
import { X, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

var MARGE = 12;

// Bulle de la visite guidée : « Suivant », « Ne plus afficher », ou la croix pour la revoir à la prochaine connexion.
export default function TourTooltip({ tour }) {
  var t = useTranslation('logements').t;
  var etape = tour.etapeActuelle;
  var id = etape ? etape.id : null;
  var [rect, setRect] = useState(null);

  useEffect(function() {
    if (!id) { setRect(null); return undefined; }
    function mesurer() {
      var el = document.querySelector('[data-tour="' + id + '"]');
      if (!el) { setRect(null); return; }
      var r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    }
    var el = document.querySelector('[data-tour="' + id + '"]');
    if (el) el.scrollIntoView({ block: 'nearest' });
    mesurer();
    window.addEventListener('resize', mesurer);
    window.addEventListener('scroll', mesurer, true);
    return function() { window.removeEventListener('resize', mesurer); window.removeEventListener('scroll', mesurer, true); };
  }, [id]);

  useEffect(function() {
    if (!id) return undefined;
    function touche(e) { if (e.key === 'Escape') tour.plusTard(); }
    window.addEventListener('keydown', touche);
    return function() { window.removeEventListener('keydown', touche); };
  });

  if (!etape || !rect) return null;

  // La bulle reste toujours entière à l'écran, même à côté d'un élément placé au bord.
  var largeur = Math.min(310, window.innerWidth - 2 * MARGE);
  var gauche, style;
  if (etape.position === 'right') {
    gauche = rect.left + rect.width + MARGE;
    style = { top: '50%', transform: 'translateY(-50%)' };
  } else {
    gauche = rect.left + rect.width / 2 - largeur / 2;
    var place = window.innerHeight - (rect.top + rect.height);
    // Dessous, sinon dessus, sinon en bas de l'écran (élément plus haut que l'écran d'un téléphone)
    style = place > 240 ? { top: rect.top + rect.height + MARGE }
      : rect.top > 240 ? { bottom: window.innerHeight - rect.top + MARGE } : { bottom: MARGE };
  }
  gauche = Math.max(MARGE, Math.min(gauche, window.innerWidth - largeur - MARGE));

  var dernier = tour.etape === tour.totalEtapes - 1;
  var base = 'tourTooltip.etapes.' + tour.role + '.' + etape.id + '.';

  function masquer() {
    tour.masquer();
    toast(t('tourTooltip.masque'), { duration: 5000 });
  }

  return (
    <>
      {/* Toucher à côté referme la visite : elle ne bloque jamais la page */}
      <div onClick={tour.plusTard} data-tour-fond="" style={{ position: 'fixed', inset: 0, zIndex: 9990 }} />
      <div aria-hidden="true" style={{
        position: 'fixed', top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12,
        borderRadius: 12, zIndex: 9991, boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)', border: '2px solid var(--green)',
        pointerEvents: 'none', transition: 'all .3s ease',
      }} />
      <div role="dialog" aria-labelledby="tour-titre" aria-describedby="tour-texte" style={Object.assign({
        position: 'fixed', left: gauche, width: largeur, boxSizing: 'border-box', zIndex: 9999, background: 'var(--bg-secondary)',
        borderRadius: 16, padding: '16px 20px 18px', boxShadow: '0 16px 48px rgba(0,0,0,0.25)', border: '2px solid var(--green)',
      }, style)}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>{tour.etape + 1} / {tour.totalEtapes}</span>
          <button type="button" onClick={tour.plusTard} aria-label={t('tourTooltip.plusTard')} title={t('tourTooltip.plusTard')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', width: 40, height: 40, marginRight: -12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        <h3 id="tour-titre" style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 8px' }}>{t(base + 'titre')}</h3>
        <p id="tour-texte" style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 16px' }}>{t(base + 'desc')}</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          {dernier ? <span /> : (
            <button type="button" onClick={masquer}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', textDecoration: 'underline', minHeight: 40, padding: 0 }}>
              {t('tourTooltip.nePlusAfficher')}
            </button>
          )}
          <button type="button" onClick={tour.suivant}
            style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 40, padding: '0 16px', borderRadius: 8, border: 'none', background: 'var(--green)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
            {dernier ? t('tourTooltip.terminer') : t('tourTooltip.suivant')}
            {!dernier && <ChevronRight size={15} strokeWidth={2.5} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </>
  );
}
