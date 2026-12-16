{{-- Cloche des signalements SED : à inclure dans la barre de navigation du layout --}}
<li class="nav-item dropdown" id="sed-cloche" hidden>
    <a class="nav-link position-relative" href="#" id="sed-cloche-btn" role="button" data-toggle="dropdown"
        aria-haspopup="true" aria-expanded="false" title="Signalements sur vos recherches (SED)">
        <i class="fas fa-bell"></i>
        <span id="sed-cloche-nb" class="sed-cloche-nb d-none">0</span>
    </a>
    <div class="dropdown-menu dropdown-menu-right sed-cloche-menu">
        <div class="sed-cloche-entete">
            <strong>Signalements SED</strong>
            <button type="button" id="sed-cloche-lues" class="btn btn-link btn-sm p-0">Tout marquer comme lu</button>
        </div>
        <div id="sed-cloche-liste"></div>
    </div>
</li>

<style>
    .sed-cloche-nb {
        position: absolute;
        top: 0;
        right: 0;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 9px;
        background: #d93025;
        color: #fff;
        font-size: .68rem;
        font-weight: 700;
        line-height: 18px;
        text-align: center;
    }

    .sed-cloche-menu {
        min-width: 330px;
        max-width: 380px;
        padding: 0;
        background: #0a192f;
        border: 1px solid rgba(0, 212, 255, .3);
        color: #e6f1ff;
    }

    .sed-cloche-entete {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 14px;
        border-bottom: 1px solid rgba(0, 212, 255, .2);
    }

    #sed-cloche-liste {
        max-height: 360px;
        overflow-y: auto;
    }

    .sed-cloche-item {
        display: block;
        padding: 10px 14px;
        color: #e6f1ff;
        text-decoration: none;
        border-bottom: 1px solid rgba(0, 212, 255, .1);
    }

    .sed-cloche-item:hover {
        background: rgba(0, 212, 255, .1);
        color: #fff;
    }

    .sed-cloche-item small {
        display: block;
        color: #7a9cc0;
    }

    .sed-cloche-vide {
        padding: 16px;
        text-align: center;
        color: #7a9cc0;
    }

    .sed-cloche-nature {
        display: inline-block;
        font-size: .65rem;
        font-weight: 700;
        text-transform: uppercase;
        padding: 2px 8px;
        border-radius: 10px;
        color: #fff;
        margin-right: 6px;
    }

    .sed-cloche-nature.information {
        background: #ef6c00;
    }

    .sed-cloche-nature.retrouve {
        background: #d93025;
    }

    .sed-cloche-menu {
    min-width: 330px;
    max-width: min(380px, 92vw);
    right: 0;
    left: auto;
}

.sed-cloche-titre { font-weight: 600; }

.sed-cloche-cible {
    margin-top: 3px;
    font-weight: 600;
    color: #fff;
}

.sed-cloche-motif {
    font-size: .82rem;
    color: #cfe3ff;
    white-space: normal;
    word-break: break-word;
}

.sed-cloche-comm {
    margin-top: 4px;
    padding-left: 8px;
    border-left: 2px solid rgba(0, 212, 255, .35);
    font-size: .82rem;
    color: #cfe3ff;
    white-space: normal;
    word-break: break-word;
}
</style>

<script>
    (function() {
        const racine = document.getElementById('sed-cloche');
        if (!racine) return;

        const API = @js(url('/echange/api'));
        const PAGE = @js(url('/admin/echange')); // ADAPTER si la page du SED a une autre adresse
        const CSRF = @js(csrf_token());
        const NATURES = {
            information: 'Information',
            retrouve: 'Retrouvé'
        };
        const TYPES = {
            personne: 'une personne recherchée',
            vehicule: 'un véhicule recherché'
        };
        const badge = document.getElementById('sed-cloche-nb');
        const liste = document.getElementById('sed-cloche-liste');
        const entetes = {
            'Accept': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
        };
        let minuteur = null;

        function el(tag, classe, texte) {
            const n = document.createElement(tag);
            if (classe) n.className = classe;
            if (texte !== undefined) n.textContent = texte;
            return n;
        }

        function marquer(ids) {
            return fetch(API + '/signalements/notifications/lues', {
                method: 'POST',
                keepalive: true, // la requête part même si la page change juste après le clic
                credentials: 'same-origin',
                headers: Object.assign({
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': CSRF
                }, entetes),
                body: JSON.stringify(ids ? {
                    ids: ids
                } : {})
            }).catch(function() {});
        }

        function rendre(donnees) {
            const n = donnees.total || 0;
            badge.textContent = n > 99 ? '99+' : String(n);
            badge.classList.toggle('d-none', n === 0);

            liste.replaceChildren(); // tout le texte passe par textContent : aucun HTML injecté
            if (!donnees.items.length) {
                liste.appendChild(el('div', 'sed-cloche-vide', 'Aucun nouveau signalement.'));
                return;
            }

            function depuis(iso) {
                if (!iso) return '';
                const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
                if (min < 1) return "à l'instant";
                if (min < 60) return 'il y a ' + min + ' min';
                if (min < 1440) return 'il y a ' + Math.round(min / 60) + ' h';
                return 'il y a ' + Math.round(min / 1440) + ' j';
            }

            donnees.items.forEach(function(s) {
                const a = el('a', 'sed-cloche-item');
                a.href = PAGE + '?ouvrir=' + encodeURIComponent(s.echange_id) + '#/echanges';
                a.addEventListener('click', function() {
                    marquer([s.id]);
                });

                // 1. Nature + type de recherche
                const ligne = el('div', 'sed-cloche-titre');
                ligne.appendChild(el('span', 'sed-cloche-nature ' + s.nature, NATURES[s.nature] || s
                    .nature));
                ligne.appendChild(document.createTextNode(
                    s.nature === 'retrouve' ?
                    (s.type === 'vehicule' ? 'Véhicule retrouvé' : 'Personne retrouvée') :
                    'Information sur ' + (TYPES[s.type] || 'une recherche')));
                a.appendChild(ligne);

                // 2. Référence de la recherche (si fournie par l'API)
                // Cible de la recherche : nom de la personne ou véhicule
                const zone = el('div', 'sed-cloche-detail');
                a.appendChild(zone);

                if (window.sedResumeEchange) {
                    window.sedResumeEchange(s.echange_id, s.id).then(function(r) {
                        if (!r) return;
                        if (r.cible) {
                            const c = el('div', 'sed-cloche-cible');
                            c.appendChild(el('i', s.type === 'vehicule' ? 'fas fa-car mr-1' :
                                'fas fa-user mr-1'));
                            c.appendChild(document.createTextNode(r.cible));
                            zone.appendChild(c);
                        }
                        if (r.motif) zone.appendChild(el('div', 'sed-cloche-motif', 'Motif : ' + r
                            .motif));
                        if (r.texte) {
                            const t = r.texte.length > 140 ? r.texte.slice(0, 140) + '…' : r.texte;
                            zone.appendChild(el('div', 'sed-cloche-comm', t));
                        }
                    }).catch(function() {});
                }
                // BAsoluflash

                // Motif de la recherche
                if (s.motif) {
                    a.appendChild(el('div', 'sed-cloche-motif', 'Motif : ' + s.motif));
                }

                // Référence (si fournie)
                if (s.reference) a.appendChild(el('div', 'sed-cloche-ref', s.reference));
                // 3. Qui signale
                const qui = [s.auteur, s.organisme, s.pays].filter(Boolean).join(' · ');
                if (qui) a.appendChild(el('small', '', 'Signalé par ' + qui));

                // 4. Commentaire (si fourni), tronqué
                if (s.commentaire) {
                    const c = s.commentaire.length > 140 ? s.commentaire.slice(0, 140) + '…' : s
                        .commentaire;
                    a.appendChild(el('div', 'sed-cloche-comm', c));
                }

                // 5. Date complète + relative
                if (s.created_at) {
                    const d = new Date(s.created_at);
                    a.appendChild(el('small', '', d.toLocaleString('fr-FR') + ' (' + depuis(s.created_at) +
                        ')'));
                }

                liste.appendChild(a);
            });
        }

        function arreter() {
            clearInterval(minuteur);
        }

        async function charger() {
            try {
                const rep = await fetch(API + '/signalements/notifications', {
                    credentials: 'same-origin',
                    headers: entetes
                });
                if ([401, 403, 404].indexOf(rep.status) !== -1) { // pas un agent du SED : pas de cloche
                    racine.hidden = true;
                    arreter();
                    return;
                }
                if (!rep.ok) return;
                racine.hidden = false;
                rendre(await rep.json());
            } catch (e) {
                /* réseau coupé : nouvel essai au prochain passage */
            }
        }

        document.getElementById('sed-cloche-lues').addEventListener('click', async function() {
            await marquer(null);
            charger();
        });
        window.addEventListener('sed:signalements-lus', charger); // émis par app.js quand une fiche est ouverte
        window.addEventListener('sed:trousseau-ouvert', charger);   // détails dès que le trousseau est déverrouillé

        charger();
        minuteur = setInterval(function() {
            if (!document.hidden) charger();
        }, 30000);
    })();
</script>
