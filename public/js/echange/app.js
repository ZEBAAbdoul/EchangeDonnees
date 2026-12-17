/*!
 * app.js : SED, interface du module « Échanges sécurisés »
 * Dépend de : window.APP, window.Echange (echange.js) et des partials echange/partials/*.
 *
 * Règle de sécurité : tout texte déchiffré est inséré avec textContent (jamais innerHTML).
 */
(function () {
    "use strict";

    const E = window.Echange;
    const APP = window.APP;
    if (!E) {
        const msg =
            "echange.js n'a pas démarré (voir l'erreur précédente dans la console).";
        console.error(msg);
        if (window.sedErreur) window.sedErreur(msg);
        return;
    }

    /* ------------------------------------------------------------------ */
    /*  Utilitaires                                                        */
    /* ------------------------------------------------------------------ */
    const $ = (s, r) => (r || document).querySelector(s);
    const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
    const toast = (m, t) =>
        (
            window.showToast ||
            function (x) {
                alert(x);
            }
        )(m, t || "info");

    const NIVEAUX = {
        1: "Public",
        2: "Restreint",
        3: "Confidentiel",
        4: "Secret",
    };
    const VUES = [
        "conversations",
        "documents",
        "echanges",
        "trousseau",
        "admin",
    ];
    const INTERVALLE_SYNC_MS = 8000;

    function el(tag, classes, texte) {
        const n = document.createElement(tag);
        if (classes) n.className = classes;
        if (texte !== undefined) n.textContent = texte;
        return n;
    }

    /** Exécute une action en désactivant le bouton et en affichant les erreurs dans un toast. */
    async function agir(bouton, fn) {
        if (bouton) bouton.disabled = true;
        try {
            return await fn();
        } catch (e) {
            toast(e.message || "Erreur inattendue.", "error");
            console.error(e);
        } finally {
            if (bouton) bouton.disabled = false;
        }
    }

    /**
     * Ajoute « Tout cocher », « Tout décocher » et un compteur au-dessus d'une liste de destinataires.
     * « Tout cocher » ne touche qu'aux agents affichés (le filtre de recherche est respecté) et qui ont une clé :
     * chercher « ML » puis cliquer sélectionne tout le Mali. « Tout décocher » vide toute la sélection.
     */
    function ajouterToutCocher(selListe) {
        const liste = $(selListe);
        if (!liste || liste.dataset.toutCocher) return;
        liste.dataset.toutCocher = "1";

        const barre = el(
            "div",
            "d-flex flex-wrap align-items-center gap-2 mb-1",
        );
        const bouton = (libelle, classe, icone) => {
            const b = el("button", "btn btn-sm " + classe);
            b.type = "button";
            b.appendChild(el("i", "fas " + icone + " me-1"));
            b.appendChild(document.createTextNode(libelle));
            return b;
        };
        const bTout = bouton(
            "Tout cocher",
            "btn-outline-info",
            "fa-check-double",
        );
        const bRien = bouton(
            "Tout décocher",
            "btn-outline-secondary",
            "fa-xmark",
        );
        const compteur = el("span", "small text-muted ms-auto");
        barre.append(bTout, bRien, compteur);
        liste.parentNode.insertBefore(barre, liste);

        const cases = () => $$('input[type="checkbox"]', liste);
        const majCompteur = function () {
            const n = cases().filter((c) => c.checked).length;
            compteur.textContent = n ? n + " sélectionné(s)" : "";
        };
        const appliquer = function (valeur) {
            let change = false;
            cases().forEach(function (c) {
                if (c.disabled) return; // agent sans clé de chiffrement
                if (valeur && c.closest(".d-none")) return; // masqué par la recherche
                if (c.checked !== valeur) {
                    c.checked = valeur;
                    change = true;
                }
            });
            // Un seul événement : l'aperçu d'envoi se recalcule une fois
            if (change)
                liste.dispatchEvent(new Event("change", { bubbles: true }));
            majCompteur();
        };

        bTout.addEventListener("click", () => appliquer(true));
        bRien.addEventListener("click", () => appliquer(false));
        liste.addEventListener("change", majCompteur);
        // La liste est reconstruite à chaque ouverture : le compteur repart de zéro
        new MutationObserver(majCompteur).observe(liste, { childList: true });
    }

    /* ------------------------------------------------------------------ */
    /*  État                                                               */
    /* ------------------------------------------------------------------ */
    let conversations = [];
    let nonLusParConv = {}; // id de conversation -> nombre de messages non lus
    let signatureNotifs = "";
    let courante = null; // conversation ouverte
    let dernierIdAffiche = null; // évite de redessiner si rien n'a changé
    let occupe = false;

    /* ------------------------------------------------------------------ */
    /*  Navigation (hash #/vue)                                            */
    /* ------------------------------------------------------------------ */
    function vueDemandee() {
        const h = (location.hash || "").replace("#/", "");
        return VUES.indexOf(h) !== -1 && $("#vue-" + h) ? h : null;
    }

    function afficherVue() {
        let nom = vueDemandee();
        if (!nom) {
            nom = E.trousseau.estOuvert() ? "conversations" : "trousseau";
            history.replaceState(null, "", "#/" + nom);
        }
        $$(".echange-vue").forEach((s) =>
            s.classList.toggle("d-none", s.id !== "vue-" + nom),
        );
        $$("#echange-nav .nav-link").forEach((a) =>
            a.classList.toggle("active", a.getAttribute("href") === "#/" + nom),
        );

        if (nom === "trousseau") chargerEmpreintes();
        if (nom === "documents") ouvrirDocuments();
        if (nom === "echanges") ouvrirDonnees();
        if (nom === "admin") ouvrirAdmin();
        if (nom === "conversations" && courante)
            chargerMessages(false).catch(function () {});
    }

    /* ------------------------------------------------------------------ */
    /*  TROUSSEAU                                                          */
    /* ------------------------------------------------------------------ */
    function rendreTrousseau() {
        const existe = E.trousseau.existe();
        const ouvert = E.trousseau.estOuvert();

        $("#zone-creation").classList.toggle("d-none", existe);
        $("#zone-deverrouillage").classList.toggle("d-none", !existe || ouvert);
        $("#zone-cles").classList.toggle("d-none", !existe);

        const zoneImport = $("#zone-import");
        if (zoneImport) zoneImport.classList.toggle("d-none", existe);
        signalerCleExistante();

        const pub = E.trousseau.publiques();
        $("#mon-empreinte").textContent = pub
            ? E.empreinte(pub.cle_chiffrement, pub.cle_signature)
            : "—";

        // Vue conversations
        $("#bandeau-verrou").classList.toggle("d-none", ouvert);
        $("#zone-saisie").classList.toggle("d-none", !ouvert);

        // Vue documents (ignorée si resources/views/echange/partials/documents.blade.php est l'ancienne version)
        [
            ["#bandeau-verrou-doc", ouvert],
            ["#zone-depot", !ouvert],
            ["#zone-liste-docs", !ouvert],
            ["#bandeau-verrou-don", ouvert],
            ["#zone-donnees", !ouvert],
        ].forEach(function (c) {
            const n = $(c[0]);
            if (n) n.classList.toggle("d-none", c[1]);
        });
    }

    /** La vue documents est-elle la bonne version ? */
    function vueDocumentsPrete() {
        return !!(
            $("#btn-deposer") &&
            $("#doc-max") &&
            $("#doc-agents") &&
            $("#table-documents")
        );
    }

    function majAlerteNav() {
        const lien = $('#echange-nav a[href="#/trousseau"]');
        if (!lien) return;
        let badge = $(".badge", lien);
        const n = E.confiance.changements().length;
        if (n && !badge)
            lien.appendChild(el("span", "badge bg-danger ms-1", "!"));
        else if (!n && badge) badge.remove();
    }

    async function chargerEmpreintes() {
        const tbody = $("#table-empreintes tbody");
        let annuaire;
        try {
            annuaire = await E.confiance.charger(true);
        } catch (e) {
            toast("Impossible de charger l'annuaire : " + e.message, "error");
            return;
        }
        majAlerteNav();

        const alertes = E.confiance.changements();
        tbody.textContent = "";

        Array.from(annuaire.values()).forEach(function (a) {
            const moi = a.id === APP.agent.id;
            const change = alertes.indexOf(a.id) !== -1;
            const tr = el("tr");

            const tdNom = el("td");
            tdNom.appendChild(el("strong", "", a.nom));
            if (moi)
                tdNom.appendChild(
                    el("span", "badge bg-info text-dark ms-2", "moi"),
                );
            tr.appendChild(tdNom);

            tr.appendChild(
                el("td", "", (a.organisme || "") + " (" + (a.etat || "") + ")"),
            );
            tr.appendChild(el("td", "sed-empreinte", a.empreinte || "—"));

            const tdStatut = el("td");
            if (!a.empreinte)
                tdStatut.appendChild(
                    el("span", "badge bg-secondary", "Pas de clé"),
                );
            else if (change)
                tdStatut.appendChild(
                    el("span", "badge bg-danger", "Clé modifiée"),
                );
            else
                tdStatut.appendChild(
                    el("span", "badge bg-success", "Épinglée"),
                );
            tr.appendChild(tdStatut);

            const tdAction = el("td");
            if (change && !moi) {
                const btn = el("button", "btn btn-sm btn-warning", "Valider");
                btn.type = "button";
                btn.addEventListener("click", function () {
                    const ok = confirm(
                        "La clé de " +
                            a.nom +
                            " a changé.\n\nN'acceptez que si vous avez comparé cette empreinte " +
                            "avec la personne elle-même (téléphone, en face à face), pas par ce système.\n\nValider la nouvelle clé ?",
                    );
                    if (!ok) return;
                    E.confiance.accepterChangement(a.id);
                    chargerEmpreintes();
                });
                tdAction.appendChild(btn);
            } else if (change && moi) {
                tdAction.appendChild(
                    el(
                        "small",
                        "text-danger",
                        "La clé du serveur ne correspond pas à votre trousseau. Contactez l’administrateur.",
                    ),
                );
            }
            tr.appendChild(tdAction);
            tbody.appendChild(tr);
        });
    }

    function sauverBlob(nomFichier, blob) {
        const url = URL.createObjectURL(blob);
        const a = el("a");
        a.href = url;
        a.download = nomFichier;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () {
            URL.revokeObjectURL(url);
        }, 1000);
    }

    function telecharger(nomFichier, contenu) {
        sauverBlob(
            nomFichier,
            new Blob([contenu], { type: "application/json" }),
        );
    }

    /** Navigateur sans trousseau alors que le serveur connaît déjà une clé : on pousse vers l'import. */
    async function signalerCleExistante() {
        const alerte = $("#alerte-cle-existante");
        if (!alerte) return;
        if (E.trousseau.existe()) {
            alerte.classList.add("d-none");
            return;
        }
        try {
            const moi = await E.api.moi();
            alerte.classList.toggle("d-none", !moi.cle_active);
        } catch (e) {
            alerte.classList.add("d-none");
        }
    }

    /** Import d'une sauvegarde (depuis la carte « J'ai déjà un trousseau » ou depuis « Mon identité »). */
    async function importerSauvegarde(ev) {
        const champ = ev.target;
        const fichier = champ.files[0];
        champ.value = "";
        if (!fichier) return;

        await agir(null, async function () {
            const json = await fichier.text();

            let ecraser = false;
            if (E.trousseau.existe()) {
                ecraser = confirm(
                    "Un trousseau existe déjà sur cet appareil. Le remplacer par la sauvegarde ?",
                );
                if (!ecraser) return;
            }

            // La sauvegarde doit correspondre à la clé enregistrée sur le serveur pour ce compte
            try {
                const blob = JSON.parse(json);
                const moi = await E.api.moi();
                if (
                    moi.cle_active &&
                    blob.pub &&
                    blob.pub.box !== moi.cle_active.cle_chiffrement &&
                    !confirm(
                        "Cette sauvegarde ne correspond pas à la clé actuellement enregistrée pour votre compte " +
                            "(sauvegarde ancienne ou d'un autre compte).\n\n" +
                            "Si vous continuez, elle pourra remplacer votre clé active au déverrouillage.\n\n" +
                            "Importer quand même ?",
                    )
                )
                    return;
            } catch (e) {
                /* JSON invalide ou réseau coupé : importer() donnera le bon message */
            }

            E.trousseau.importer(json, ecraser);
            rendreTrousseau();
            toast(
                "Sauvegarde importée. Saisissez votre phrase secrète pour déverrouiller.",
                "success",
            );
        });
    }

    function brancherTrousseau() {
        // Création
        $("#btn-creer-trousseau").addEventListener("click", function (ev) {
            agir(ev.currentTarget, async function () {
                const p1 = $("#phrase-creation").value;
                const p2 = $("#phrase-confirmation").value;
                if (p1 !== p2)
                    throw new Error(
                        "Les deux phrases secrètes ne sont pas identiques.",
                    );

                await E.trousseau.creer(p1);
                await E.publierCleSiNecessaire();

                $("#phrase-creation").value = "";
                $("#phrase-confirmation").value = "";
                $("#alerte-sauvegarde").classList.remove("d-none");
                rendreTrousseau();
                toast(
                    "Trousseau créé. Exportez une sauvegarde maintenant.",
                    "success",
                );
                await chargerConversations();
            });
            const alerte = $("#alerte-cle-existante");
            if (
                alerte &&
                !alerte.classList.contains("d-none") &&
                !confirm(
                    "Un trousseau existe déjà pour votre compte (créé sur un autre navigateur).\n\n" +
                        "En créer un nouveau remplace votre clé : vos anciens messages, documents et échanges " +
                        "resteront ILLISIBLES.\n\nSi vous avez une sauvegarde, annulez et importez-la.\n\n" +
                        "Créer quand même un nouveau trousseau ?",
                )
            )
                return;
        });

        // Déverrouillage
        function deverrouiller(ev) {
            agir(ev && ev.currentTarget, async function () {
                const champ = $("#phrase-deverrouiller");
                await E.trousseau.deverrouiller(champ.value);
                champ.value = "";

                let revoquee = false;
                try {
                    await E.publierCleSiNecessaire();
                } catch (e) {
                    if (e.code === "cle_revoquee") revoquee = true;
                    else console.warn("Publication de clé :", e);
                }
                $("#alerte-cle-revoquee").classList.toggle("d-none", !revoquee);
                try {
                    await E.confiance.charger(true);
                } catch (e) {
                    /* non bloquant */
                }
                majAlerteNav();

                if (revoquee) {
                    toast(
                        "La clé de ce trousseau a été révoquée : supprimez-le et créez-en un nouveau.",
                        "error",
                    );
                    if (vueDemandee() !== "trousseau")
                        location.hash = "#/trousseau";
                } else if (E.confiance.changements().length) {
                    toast(
                        "Attention : une ou plusieurs clés ont changé. Vérifiez l'onglet Trousseau.",
                        "error",
                    );
                } else {
                    toast("Trousseau déverrouillé.", "success");
                    if (vueDemandee() === "trousseau")
                        location.hash = ouvrirApres
                            ? "#/echanges"
                            : "#/conversations";
                }
                await chargerConversations();
            });
        }
        $("#btn-deverrouiller").addEventListener("click", deverrouiller);
        $("#phrase-deverrouiller").addEventListener("keydown", function (ev) {
            if (ev.key === "Enter") {
                ev.preventDefault();
                deverrouiller(null);
            }
        });

        // Suppression du trousseau de cet appareil (phrase perdue ou clé révoquée)
        function supprimerTrousseau() {
            const ok = confirm(
                "Supprimer le trousseau de cet appareil ?\n\n" +
                    "Vos anciens messages, documents et échanges deviendront DÉFINITIVEMENT illisibles, " +
                    "sauf si vous avez une sauvegarde et sa phrase secrète.\n\n" +
                    "Vous pourrez ensuite créer un nouveau trousseau.",
            );
            if (!ok) return;
            E.trousseau.supprimer();
            $("#alerte-cle-revoquee").classList.add("d-none");
            rendreTrousseau();
            toast(
                "Trousseau supprimé. Vous pouvez en créer un nouveau.",
                "info",
            );
        }
        ["#btn-supprimer-trousseau", "#btn-supprimer-trousseau-rev"].forEach(
            function (sel) {
                const b = $(sel);
                if (b) b.addEventListener("click", supprimerTrousseau);
            },
        );

        // Sauvegarde / restauration
        $("#btn-exporter").addEventListener("click", function () {
            try {
                const nom = String(APP.agent.nom || "agent").replace(
                    /[^\w-]+/g,
                    "_",
                );
                telecharger(
                    "trousseau-sed-" + nom + ".json",
                    E.trousseau.exporter(),
                );
                $("#alerte-sauvegarde").classList.add("d-none");
                toast(
                    "Sauvegarde téléchargée. Conservez-la hors de cet ordinateur.",
                    "success",
                );
            } catch (e) {
                toast(e.message, "error");
            }
        });

        // $("#fichier-import").addEventListener("change", function (ev) {
        //     const fichier = ev.target.files[0];
        //     if (!fichier) return;
        //     const lecteur = new FileReader();
        //     lecteur.onload = function () {
        //         try {
        //             let ecraser = false;
        //             if (E.trousseau.existe()) {
        //                 ecraser = confirm(
        //                     "Un trousseau existe déjà sur cet appareil. Le remplacer par la sauvegarde ?",
        //                 );
        //                 if (!ecraser) return;
        //             }
        //             E.trousseau.importer(String(lecteur.result), ecraser);
        //             rendreTrousseau();
        //             toast(
        //                 "Sauvegarde importée. Saisissez votre phrase secrète pour déverrouiller.",
        //                 "success",
        //             );
        //         } catch (e) {
        //             toast(e.message, "error");
        //         }
        //     };
        //     lecteur.readAsText(fichier);
        //     ev.target.value = "";
        // });
        ["#fichier-import", "#fichier-import-initial"].forEach(function (sel) {
            const champ = $(sel);
            if (champ) champ.addEventListener("change", importerSauvegarde);
        });
    }

    /** Nom du pays d'un agent (d'après l'annuaire déjà chargé) ; vide si inconnu. */
    const CODES_PAYS = {
        bf: "bf",
        bfa: "bf",
        "burkina faso": "bf",
        ml: "ml",
        mli: "ml",
        mali: "ml",
        ne: "ne",
        ner: "ne",
        niger: "ne",
        ci: "ci",
        "cote d'ivoire": "ci",
        sn: "sn",
        senegal: "sn",
        tg: "tg",
        togo: "tg",
        bj: "bj",
        benin: "bj",
        gh: "gh",
        ghana: "gh",
        ng: "ng",
        nigeria: "ng",
        td: "td",
        tchad: "td",
        mr: "mr",
        mauritanie: "mr",
        gn: "gn",
        guinee: "gn",
    };

    /** Nom précédé du drapeau. « personne » : agent, expéditeur... ({ id, etat }). */
    function nomAvecDrapeau(personne, texte, balise, classes) {
        const n = el(balise || "span", classes);
        const a = (personne && E.confiance.agent(personne.id)) || personne;
        const code =
            a &&
            [a.etat_code, a.etat, a.pays, a.etat_nom]
                .map((v) => CODES_PAYS[normaliser(v).trim()])
                .find(Boolean);
        if (code) {
            const img = el("img", "sed-drapeau");
            img.style.cssText =
                "width:1.35em;height:1em;margin-right:.45em;vertical-align:-.12em;border-radius:2px;flex:none";
            img.src = (APP.drapeaux || "/images/drapeaux/") + code + ".svg";
            img.alt = img.title = E.nomPays(a);
            n.appendChild(img);
        }
        n.appendChild(document.createTextNode(texte || a?.nom || "Inconnu"));
        return n;
    }

    /** Plusieurs noms, chacun avec son drapeau, séparés par des virgules. */
    function ajouterNoms(cible, personnes) {
        personnes.forEach(function (p, i) {
            if (i) cible.appendChild(document.createTextNode(", "));
            cible.appendChild(nomAvecDrapeau(p, p.nom));
        });
    }

    /* ------------------------------------------------------------------ */
    /*  CONVERSATIONS                                                      */
    /* ------------------------------------------------------------------ */
    function nomConversation(c) {
        if (c.titre) return c.titre;
        const autres = (c.membres || [])
            .filter((m) => m.id !== APP.agent.id)
            .map((m) => m.nom);
        return autres.length ? autres.join(", ") : "Moi-même";
    }

    function titreConversation(cible, c) {
        const autres = (c.membres || []).filter((m) => m.id !== APP.agent.id);
        cible.textContent = "";
        if (c.titre || !autres.length) cible.textContent = nomConversation(c);
        else ajouterNoms(cible, autres);
        return cible;
    }

    function rendreListe() {
        const liste = $("#liste-conversations");
        liste.textContent = "";

        if (!conversations.length) {
            liste.appendChild(
                el(
                    "p",
                    "text-muted p-3 mb-0",
                    "Aucune conversation. Cliquez sur « Nouvelle ».",
                ),
            );
            return;
        }

        conversations.forEach(function (c) {
            const b = el(
                "button",
                "sed-conv-item" +
                    (courante && courante.id === c.id ? " active" : ""),
            );
            b.type = "button";
            b.appendChild(titreConversation(el("strong"), c));
            const nonLus = nonLusParConv[c.id] || 0;
            if (nonLus)
                b.appendChild(
                    el(
                        "span",
                        "badge bg-danger ms-2 sed-badge-conv",
                        String(nonLus),
                    ),
                );
            b.appendChild(
                el("small", "", (c.membres || []).length + " participant(s)"),
            );
            b.addEventListener("click", function () {
                ouvrirConversation(c);
            });
            liste.appendChild(b);
        });
    }

    async function chargerConversations() {
        try {
            conversations = await E.api.conversations();
            if (courante) {
                const maj = conversations.find((c) => c.id === courante.id);
                if (maj) {
                    maj.pageFinale = courante.pageFinale;
                    courante = maj;
                }
                majEnteteConversation();
            }
            rendreListe();
        } catch (e) {
            toast(
                "Impossible de charger les conversations : " + e.message,
                "error",
            );
        }
    }

    function viderMessages(message) {
        const zone = $("#conv-messages");
        zone.textContent = "";
        if (message)
            zone.appendChild(el("p", "text-muted text-center my-4", message));
    }

    function bulle(m) {
        const moi = m.expediteur && m.expediteur.id === APP.agent.id;
        const ligne = el("div", "sed-msg " + (moi ? "moi" : "autre"));
        const b = el(
            "div",
            "sed-bulle" + (m.signatureValide === false ? " invalide" : ""),
        );

        const entete = el("div", "d-flex align-items-center gap-2");
        entete.appendChild(
            nomAvecDrapeau(
                m.expediteur,
                moi ? "Moi" : m.expediteur?.nom,
                "strong",
            ),
        );
        // entete.appendChild(
        //     el(
        //         "span",
        //         "sed-niveau n" + m.niveau,
        //         NIVEAUX[m.niveau] || "Niveau " + m.niveau,
        //     ),
        // );
        b.appendChild(entete);

        if (m.erreur)
            b.appendChild(
                el("p", "sed-bulle-texte fst-italic text-muted", m.erreur),
            );
        else b.appendChild(el("p", "sed-bulle-texte", m.texte));

        const pied = el("div", "sed-bulle-pied");
        if (m.date)
            pied.appendChild(
                el("span", "", new Date(m.date).toLocaleString("fr-FR")),
            );

        const sig = el("i");
        if (m.signatureValide === true) {
            sig.className = "fas fa-shield-halved text-success";
            sig.title = "Signature vérifiée";
        } else if (m.signatureValide === false) {
            sig.className = "fas fa-triangle-exclamation text-danger";
            sig.title = "Signature INVALIDE : message possiblement altéré";
            pied.appendChild(
                el("span", "text-danger fw-bold", "Signature invalide"),
            );
        } else {
            sig.className = "fas fa-circle-question text-muted";
            sig.title = "Signature non vérifiable";
        }
        pied.appendChild(sig);
        b.appendChild(pied);

        ligne.appendChild(b);
        return ligne;
    }

    function rendreMessages(messages) {
        const zone = $("#conv-messages");
        zone.textContent = "";
        if (!messages.length) {
            viderMessages("Aucun message. Écrivez le premier.");
            return;
        }
        messages.forEach((m) => zone.appendChild(bulle(m)));
        zone.scrollTop = zone.scrollHeight;
    }

    async function chargerMessages(forcer) {
        if (!courante) return;
        if (!E.trousseau.estOuvert()) {
            viderMessages(
                "Trousseau verrouillé : déverrouillez-le pour lire les messages.",
            );
            return;
        }

        const id = courante.id;
        let page = courante.pageFinale || 1;
        let res = await E.messages.lire(id, page);
        while (res.derniere > page) {
            // on va toujours à la dernière page
            page = res.derniere;
            res = await E.messages.lire(id, page);
        }
        if (!courante || courante.id !== id) return; // l'utilisateur a changé de conversation entre-temps
        courante.pageFinale = page;
        majEnteteConversation(); // l'annuaire est chargé à ce stade : les pays s'affichent

        if (
            !document.hidden &&
            vueDemandee() === "conversations" &&
            (nonLusParConv[id] || 0) > 0
        )
            marquerLue(id);

        const dernier = res.messages.length
            ? res.messages[res.messages.length - 1].id
            : null;
        if (!forcer && dernier === dernierIdAffiche) return;
        dernierIdAffiche = dernier;
        rendreMessages(res.messages);
    }

    async function ouvrirConversation(c) {
        courante = c;
        dernierIdAffiche = null;
        $("#conv-vide").classList.add("d-none");
        $("#conv-fenetre").classList.remove("d-none");
        fermerPanneauParticipants();
        majEnteteConversation();
        rendreListe();
        viderMessages("Chargement…");
        try {
            await chargerMessages(true);
        } catch (e) {
            viderMessages("");
            toast(e.message, "error");
        }
    }

    async function envoyer() {
        if (!courante || occupe) return;
        const champ = $("#msg-texte");
        const texte = champ.value.trim();
        if (!texte) return;

        occupe = true;
        await agir($("#btn-envoyer"), async function () {
            // Liste des participants à jour : les enveloppes de clé en dépendent
            await chargerConversations();
            await E.messages.envoyer(
                courante,
                parseInt($("#msg-niveau").value, 10),
                texte,
            );
            champ.value = "";
            await chargerMessages(true);
        });
        occupe = false;
    }

    /* ---- Gestion des participants ---- */
    function peutGerer(c) {
        return !!c && (c.cree_par === APP.agent.id || APP.admin);
    }

    function majEnteteConversation() {
        if (!courante) return;
        const titre = $("#conv-titre");
        const membres = $("#conv-membres");
        if (!titre || !membres) return;
        titreConversation(titre, courante);
        membres.textContent = "";
        ajouterNoms(membres, courante.membres || []);
    }

    function fermerPanneauParticipants() {
        const p = $("#panneau-participants");
        if (p) p.classList.add("d-none");
    }

    async function rendrePanneauParticipants() {
        if (!courante) return;
        const gerer = peutGerer(courante);

        // Liste des participants
        const ul = $("#pc-membres");
        ul.textContent = "";
        (courante.membres || []).forEach(function (m) {
            const li = el(
                "li",
                "d-flex align-items-center justify-content-between mb-1",
            );
            const nom = nomAvecDrapeau(m, m.nom);

            if (m.id === APP.agent.id)
                nom.appendChild(
                    el("span", "badge bg-info text-dark ms-2", "moi"),
                );
            if (m.id === courante.cree_par)
                nom.appendChild(
                    el("span", "badge bg-secondary ms-2", "créateur"),
                );
            li.appendChild(nom);

            if (gerer && m.id !== APP.agent.id) {
                const b = el("button", "btn btn-sm btn-outline-danger");
                b.type = "button";
                b.appendChild(el("i", "fas fa-user-minus me-1"));
                b.appendChild(document.createTextNode("Retirer"));
                b.addEventListener("click", function (ev) {
                    if (
                        !confirm(
                            "Retirer " +
                                m.nom +
                                " de cette conversation ?\n\n" +
                                "Il ne recevra plus les nouveaux messages, mais gardera ceux déjà reçus.",
                        )
                    )
                        return;
                    agir(ev.currentTarget, async function () {
                        await E.api.retirerMembre(courante.id, m.id);
                        toast(m.nom + " a été retiré.", "success");
                        await chargerConversations();
                        await rendrePanneauParticipants();
                    });
                });
                li.appendChild(b);
            }
            ul.appendChild(li);
        });

        // Zone d'ajout (créateur ou administrateur)
        const zoneAjout = $("#pc-zone-ajout");
        zoneAjout.classList.toggle("d-none", !gerer);
        if (!gerer) return;

        const zone = $("#pc-agents");
        zone.textContent = "";
        $("#pc-recherche").value = "";
        let annuaire;
        try {
            annuaire = await E.confiance.charger(true);
        } catch (e) {
            toast("Impossible de charger l'annuaire : " + e.message, "error");
            return;
        }
        const dejaLa = new Set((courante.membres || []).map((m) => m.id));

        Array.from(annuaire.values())
            .filter((a) => !dejaLa.has(a.id))
            .forEach(function (a) {
                const item = el("div", "form-check pc-item");
                item.dataset.recherche = (
                    a.nom +
                    " " +
                    a.organisme +
                    " " +
                    E.nomPays(a) +
                    " " +
                    a.etat
                ).toLowerCase();

                const cb = el("input", "form-check-input");
                cb.type = "checkbox";
                cb.value = a.id;
                cb.id = "pc-" + a.id;
                cb.disabled = !a.cle_chiffrement;
                const lab = nomAvecDrapeau(
                    a,
                    a.nom +
                        " — " +
                        a.organisme +
                        (a.cle_chiffrement ? "" : " · pas encore de clé"),
                    "label",
                    "form-check-label",
                );
                lab.htmlFor = cb.id;
                item.append(cb, lab);
                zone.appendChild(item);
            });

        if (!zone.children.length)
            zone.appendChild(
                el("p", "text-muted mb-0", "Tous les agents participent déjà."),
            );
    }

    function brancherParticipants() {
        const btn = $("#btn-participants");
        if (!btn) {
            const msg =
                "La vue des conversations ne gère pas encore les participants : remplacez resources/views/echange/partials/conversations.blade.php par la nouvelle version.";
            console.warn(msg);
            if (window.sedErreur) window.sedErreur(msg);
            return;
        }

        ajouterToutCocher("#pc-agents");

        btn.addEventListener("click", function () {
            const p = $("#panneau-participants");
            p.classList.toggle("d-none");
            if (!p.classList.contains("d-none")) rendrePanneauParticipants();
        });

        $("#pc-recherche").addEventListener("input", function (ev) {
            const q = ev.target.value.trim().toLowerCase();
            $$(".pc-item").forEach((i) =>
                i.classList.toggle(
                    "d-none",
                    q && i.dataset.recherche.indexOf(q) === -1,
                ),
            );
        });

        $("#pc-ajouter").addEventListener("click", function (ev) {
            agir(ev.currentTarget, async function () {
                const ids = $$("#pc-agents input:checked").map((i) => i.value);
                if (!ids.length)
                    throw new Error("Sélectionnez au moins un agent.");
                await E.api.ajouterMembres(courante.id, ids);
                toast("Participant(s) ajouté(s).", "success");
                await chargerConversations();
                await rendrePanneauParticipants();
            });
        });

        $("#pc-quitter").addEventListener("click", function (ev) {
            if (
                !confirm(
                    "Quitter cette conversation ? Vous ne recevrez plus ses messages.",
                )
            )
                return;
            agir(ev.currentTarget, async function () {
                await E.api.quitterConversation(courante.id);
                toast("Vous avez quitté la conversation.", "success");
                courante = null;
                dernierIdAffiche = null;
                fermerPanneauParticipants();
                $("#conv-fenetre").classList.add("d-none");
                $("#conv-vide").classList.remove("d-none");
                await chargerConversations();
            });
        });
    }

    /* ---- Nouvelle conversation ---- */
    async function basculerPanneauNouvelle() {
        const panneau = $("#panneau-nouvelle-conv");
        panneau.classList.toggle("d-none");
        if (panneau.classList.contains("d-none")) return;

        const zone = $("#nc-agents");
        zone.textContent = "";
        let annuaire;
        try {
            // On recharge à chaque ouverture : un collègue a pu publier sa clé entre-temps
            annuaire = await E.confiance.charger(true);
        } catch (e) {
            toast("Impossible de charger l'annuaire : " + e.message, "error");
            return;
        }
        majAlerteNav();

        Array.from(annuaire.values())
            .filter((a) => a.id !== APP.agent.id)
            .forEach(function (a) {
                const item = el("div", "form-check nc-item");
                item.dataset.recherche = (
                    a.nom +
                    " " +
                    a.organisme +
                    " " +
                    E.nomPays(a) +
                    " " +
                    a.etat
                ).toLowerCase();

                const cb = el("input", "form-check-input");
                cb.type = "checkbox";
                cb.value = a.id;
                cb.id = "nc-" + a.id;
                cb.disabled = !a.cle_chiffrement;

                const lab = nomAvecDrapeau(
                    a,
                    a.nom +
                        " — " +
                        a.organisme +
                        (a.cle_chiffrement ? "" : " · pas encore de clé"),
                    "label",
                    "form-check-label",
                );
                lab.htmlFor = cb.id;

                item.append(cb, lab);
                zone.appendChild(item);
            });

        if (!zone.children.length)
            zone.appendChild(
                el(
                    "p",
                    "text-muted mb-0",
                    "Aucun autre agent dans l’annuaire.",
                ),
            );
    }

    function brancherConversations() {
        ajouterToutCocher("#nc-agents");
        $("#btn-nouvelle-conv").addEventListener(
            "click",
            basculerPanneauNouvelle,
        );

        $("#nc-recherche").addEventListener("input", function (ev) {
            const q = ev.target.value.trim().toLowerCase();
            $$(".nc-item").forEach((i) =>
                i.classList.toggle(
                    "d-none",
                    q && i.dataset.recherche.indexOf(q) === -1,
                ),
            );
        });

        $("#nc-creer").addEventListener("click", function (ev) {
            agir(ev.currentTarget, async function () {
                const ids = $$("#nc-agents input:checked").map((i) => i.value);
                if (!ids.length)
                    throw new Error("Sélectionnez au moins un participant.");

                const conv = await E.api.creerConversation(
                    ids,
                    $("#nc-titre").value.trim(),
                );
                $("#panneau-nouvelle-conv").classList.add("d-none");
                $("#nc-titre").value = "";
                await chargerConversations();
                const c = conversations.find((x) => x.id === conv.id);
                if (c) await ouvrirConversation(c);
            });
        });

        $("#btn-actualiser-conv").addEventListener("click", function (ev) {
            agir(ev.currentTarget, async function () {
                await chargerConversations();
                if (courante) await chargerMessages(true);
            });
        });

        $("#btn-envoyer").addEventListener("click", envoyer);
        $("#msg-texte").addEventListener("keydown", function (ev) {
            if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) {
                ev.preventDefault();
                envoyer();
            }
        });
    }

    /* ------------------------------------------------------------------ */
    /*  DOCUMENTS                                                          */
    /* ------------------------------------------------------------------ */
    function formatTaille(octets) {
        if (octets === null || octets === undefined) return "—";
        if (octets < 1024) return octets + " o";
        if (octets < 1048576)
            return (octets / 1024).toFixed(1).replace(".", ",") + " Ko";
        return (octets / 1048576).toFixed(1).replace(".", ",") + " Mo";
    }

    /** Nom de fichier sans caractères dangereux (le nom vient d'un document déchiffré). */
    function nomFichierSur(nom) {
        const n = String(nom || "document")
            .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
            .replace(/^\.+/, "")
            .slice(0, 150);
        return n || "document";
    }

    let documentsListe = []; // dernière liste déchiffrée : recherche et filtres s'appliquent dessus, dans le navigateur

    function filtresDocuments() {
        const val = (sel) => {
            const n = $(sel);
            return n ? n.value : "";
        };
        return {
            termes: normaliser(val("#doc-q")).split(/\s+/).filter(Boolean),
            sens: val("#doc-f-sens"),
            niveau: val("#doc-f-niveau"),
            du: val("#doc-f-du"),
            au: val("#doc-f-au"),
        };
    }

    const filtreDocumentsActif = (f) =>
        f.termes.length > 0 || !!(f.sens || f.niveau || f.du || f.au);

    function correspondDocument(d, f) {
        if (f.sens === "a_valider") {
            if (d.ma_validation === null) return false;
        } else if (f.sens && d.sens !== f.sens) return false;

        if (f.niveau && String(d.niveau) !== f.niveau) return false;

        if (f.du || f.au) {
            const t = d.date ? new Date(d.date).getTime() : NaN;
            if (isNaN(t)) return false;
            if (f.du && t < new Date(f.du + "T00:00:00").getTime())
                return false;
            if (f.au && t > new Date(f.au + "T23:59:59.999").getTime())
                return false;
        }

        if (f.termes.length) {
            // Texte consultable : nom, type, expéditeur, destinataires (calculé une fois par document)
            if (d._texte === undefined) {
                d._texte = normaliser(
                    [
                        d.erreur ? "" : d.nom,
                        d.erreur ? "" : d.type,
                        d.expediteur && d.expediteur.nom,
                        E.paysExpediteur(d),
                    ]
                        .concat(
                            (d.destinataires || []).map(
                                (x) => x.agent && x.agent.nom,
                            ),
                        )
                        .join(" "),
                );
            }
            if (!f.termes.every((t) => d._texte.indexOf(t) !== -1))
                return false;
        }
        return true;
    }

    function reinitialiserFiltresDocuments() {
        [
            "#doc-q",
            "#doc-f-sens",
            "#doc-f-niveau",
            "#doc-f-du",
            "#doc-f-au",
        ].forEach(function (sel) {
            const n = $(sel);
            if (n) n.value = "";
        });
        const c = $("#doc-q-compteur");
        if (c) c.textContent = "";
    }

    /** Cellule « émetteur » : le nom, avec le pays en petit dessous. */
    function cellExpediteur(d) {
        const td = el("td", "text-nowrap");
        td.appendChild(nomAvecDrapeau(d.expediteur, d.expediteur?.nom, "div"));
        return td;
    }

    /** Cellule « À » : chaque destinataire avec son drapeau, un par ligne (2 au maximum, puis « +n »). */
    function cellDestinataires(d) {
        const td = el("td", "text-nowrap");
        const liste = (d.destinataires || []).map((x) => x.agent);
        if (!liste.length) td.textContent = "—";
        liste
            .slice(0, 2)
            .forEach((a) => td.appendChild(nomAvecDrapeau(a, a.nom, "div")));
        if (liste.length > 2)
            td.appendChild(
                el("div", "small text-muted", "+" + (liste.length - 2)),
            );
        return td;
    }

    function rendreDocuments(liste) {
        if (liste) documentsListe = liste;
        const f = filtresDocuments();
        const docs = documentsListe.filter((d) => correspondDocument(d, f));

        const compteur = $("#doc-q-compteur");
        if (compteur)
            compteur.textContent = filtreDocumentsActif(f)
                ? docs.length + " résultat(s)"
                : "";

        const tbody = $("#table-documents tbody");
        tbody.textContent = "";

        if (!docs.length) {
            const tr = el("tr");
            const td = el(
                "td",
                "text-center text-muted py-4",
                filtreDocumentsActif(f)
                    ? "Aucun document ne correspond à la recherche."
                    : "Aucun document.",
            );
            td.colSpan = 7;
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        docs.forEach(function (d) {
            // Approbations de l'État émetteur incomplètes ou invalides : le téléchargement est bloqué
            const incomplet = !!(d.verification && !d.verification.complet);

            const tr = el("tr", aValider(d) ? "sed-non-lu" : "");

            const tdNom = el("td");
            if (d.erreur) {
                tdNom.appendChild(
                    el("span", "fst-italic text-muted", d.erreur),
                );
            } else {
                tdNom.appendChild(el("i", "fas fa-file-lines me-2 text-info"));
                tdNom.appendChild(el("strong", "", d.nom));
            }
            // Le badge de validation ne concerne que l'expéditeur et les administrateurs valideurs
            if (d.sens !== "recu" && d.validation !== "non_requise") {
                const bval = badgeValidation(d);
                if (bval) tdNom.appendChild(bval);
            }
            tr.appendChild(tdNom);

            tr.appendChild(el("td", "", formatTaille(d.taille)));

            const tdNiv = el("td");
            tdNiv.appendChild(
                el(
                    "span",
                    "sed-niveau n" + d.niveau,
                    NIVEAUX[d.niveau] || "Niveau " + d.niveau,
                ),
            );
            tr.appendChild(tdNiv);

            tr.appendChild(cellExpediteur(d));
            tr.appendChild(
                el(
                    "td",
                    "small",
                    d.date ? new Date(d.date).toLocaleString("fr-FR") : "",
                ),
            );

            const tdSig = el("td");
            const sig = el("i");
            if (d.signatureValide === true) {
                sig.className = "fas fa-shield-halved text-success";
                sig.title = "Signature vérifiée";
            } else if (d.signatureValide === false) {
                sig.className = "fas fa-triangle-exclamation text-danger";
                sig.title = "Signature INVALIDE : document possiblement altéré";
            } else {
                sig.className = "fas fa-circle-question text-muted";
                sig.title = "Signature non vérifiable";
            }
            tdSig.appendChild(sig);
            tr.appendChild(tdSig);

            const tdAct = el("td", "text-end");
            const btn = el("button", "btn btn-sm btn-primary");
            btn.type = "button";
            btn.appendChild(el("i", "fas fa-download me-1"));
            btn.appendChild(document.createTextNode("Télécharger"));
            btn.disabled =
                !!d.erreur || d.signatureValide === false || incomplet;
            if (incomplet)
                btn.title =
                    "Approbations de l'État émetteur incomplètes ou invalides";
            btn.addEventListener("click", function (ev) {
                agir(ev.currentTarget, async function () {
                    const r = await E.documents.ouvrir(d);
                    sauverBlob(
                        nomFichierSur(r.nom),
                        new Blob([r.octets], {
                            type: "application/octet-stream",
                        }),
                    );
                    toast(
                        "Document vérifié, déchiffré et téléchargé.",
                        "success",
                    );
                    majNotifications().catch(function () {});
                });
            });
            tdAct.appendChild(btn);
            tr.appendChild(tdAct);

            tbody.appendChild(tr);

            // Ligne de validation interétatique (décisions signées, approbation / refus, relance, annulation)
            if (
                d.validation !== "non_requise" &&
                (d.sens !== "recu" || incomplet)
            ) {
                const zone = el("div", "sed-validation border rounded p-2");
                rendreValidation(d, zone, OPS_DOCUMENTS);
                if (!zone.classList.contains("d-none")) {
                    const trV = el("tr");
                    const tdV = el("td");
                    tdV.colSpan = 7;
                    tdV.appendChild(zone);
                    trV.appendChild(tdV);
                    tbody.appendChild(trV);
                }
            }
        });
    }

    const essaisLiberationDoc = new Set(); // documents dont la transmission a déjà été tentée dans cette session

    async function chargerDocuments() {
        if (!E.trousseau.estOuvert()) return;
        try {
            let liste = await E.documents.lister();
            // Reprend en silence une transmission interrompue (expéditeur ou administrateur ayant approuvé)
            if (
                E.documents.libererEnAttente &&
                (await E.documents.libererEnAttente(liste, essaisLiberationDoc))
            ) {
                liste = await E.documents.lister();
            }
            rendreDocuments(liste);
            majBadgeDocuments().catch(function () {});
        } catch (e) {
            toast(
                "Impossible de charger les documents : " + e.message,
                "error",
            );
        }
    }

    function remplirChoixDocuments(annuaire) {
        const zone = $("#doc-agents");
        zone.textContent = "";

        Array.from(annuaire.values())
            .filter((a) => a.id !== APP.agent.id)
            .forEach(function (a) {
                const item = el("div", "form-check dc-item");
                item.dataset.recherche = (
                    a.nom +
                    " " +
                    a.organisme +
                    " " +
                    a.etat
                ).toLowerCase();

                const cb = el("input", "form-check-input");
                cb.type = "checkbox";
                cb.value = a.id;
                cb.id = "dc-" + a.id;
                cb.disabled = !a.cle_chiffrement;

                const lab = nomAvecDrapeau(
                    a,
                    a.nom +
                        " — " +
                        a.organisme +
                        (a.cle_chiffrement ? "" : " · pas encore de clé"),
                    "label",
                    "form-check-label",
                );
                lab.htmlFor = cb.id;

                item.append(cb, lab);
                zone.appendChild(item);
            });

        if (!zone.children.length)
            zone.appendChild(
                el(
                    "p",
                    "text-muted mb-0",
                    "Aucun autre agent dans l’annuaire.",
                ),
            );
    }

    async function ouvrirDocuments() {
        if (!vueDocumentsPrete() || !E.trousseau.estOuvert()) return;
        try {
            remplirChoixDocuments(await E.confiance.charger(true)); // à jour : un collègue a pu publier sa clé
            majAlerteNav();
        } catch (e) {
            toast("Impossible de charger l'annuaire : " + e.message, "error");
        }
        await chargerDocuments();
    }

    function brancherDocuments() {
        if (!vueDocumentsPrete()) {
            const msg =
                "La vue des documents est obsolète : remplacez resources/views/echange/partials/documents.blade.php par la nouvelle version.";
            console.warn(msg);
            if (window.sedErreur) window.sedErreur(msg);
            return;
        }

        $("#doc-max").textContent =
            Math.round(E.documents.tailleMax / 1048576) + " Mo";

        $("#doc-recherche").addEventListener("input", function (ev) {
            const q = ev.target.value.trim().toLowerCase();
            $$(".dc-item").forEach((i) =>
                i.classList.toggle(
                    "d-none",
                    q && i.dataset.recherche.indexOf(q) === -1,
                ),
            );
        });

        $("#btn-actualiser-docs").addEventListener("click", function (ev) {
            agir(ev.currentTarget, ouvrirDocuments);
        });

        // Recherche et filtres de la liste (dans le navigateur, sur les documents déchiffrés)
        const champQ = $("#doc-q");
        if (champQ) {
            let delaiQ = null;
            champQ.addEventListener("input", function () {
                clearTimeout(delaiQ);
                delaiQ = setTimeout(() => rendreDocuments(), 200);
            });
            ["#doc-f-sens", "#doc-f-niveau", "#doc-f-du", "#doc-f-au"].forEach(
                function (sel) {
                    const n = $(sel);
                    if (n)
                        n.addEventListener("change", () => rendreDocuments());
                },
            );
            const razDoc = $("#doc-q-raz");
            if (razDoc)
                razDoc.addEventListener("click", function () {
                    reinitialiserFiltresDocuments();
                    rendreDocuments();
                });
        }

        ajouterToutCocher("#doc-agents");
        // L'aperçu (validation requise ou non) se met à jour à chaque (dé)sélection d'un destinataire
        $("#doc-agents").addEventListener("change", () =>
            majApercuEnvoi("#doc-apercu-envoi", "#doc-agents"),
        );

        $("#btn-deposer").addEventListener("click", function (ev) {
            agir(ev.currentTarget, async function () {
                const fichier = $("#doc-fichier").files[0];
                if (!fichier) throw new Error("Choisissez un fichier.");
                const ids = $$("#doc-agents input:checked").map((i) => i.value);
                if (!ids.length)
                    throw new Error("Sélectionnez au moins un destinataire.");

                $("#doc-etat").textContent = "Chiffrement et envoi en cours…";
                await new Promise((r) => setTimeout(r, 30)); // laisse le message s'afficher avant le calcul
                let rep;
                try {
                    rep = await E.documents.deposer(
                        fichier,
                        parseInt($("#doc-niveau").value, 10),
                        ids,
                    );
                } finally {
                    $("#doc-etat").textContent = "";
                }

                $("#doc-fichier").value = "";
                $$("#doc-agents input:checked").forEach((i) => {
                    i.checked = false;
                });
                $("#doc-agents").dispatchEvent(
                    new Event("change", { bubbles: true }),
                );
                const zoneApercu = $("#doc-apercu-envoi");
                if (zoneApercu) zoneApercu.textContent = "";
                toast(
                    rep && rep.validation === "en_attente"
                        ? "Document chiffré et envoyé : en attente de validation par les administrateurs de votre État."
                        : "Document chiffré et envoyé.",
                    "success",
                );
                await chargerDocuments();
            });
        });
    }

    /* ------------------------------------------------------------------ */
    /*  DONNÉES STRUCTURÉES                                                */
    /* ------------------------------------------------------------------ */
    const STATUTS = {
        nouveau: "Nouveau",
        lu: "Lu",
        traite: "Traité",
        rejete: "Rejeté",
        emis: "Envoyé",
        valideur: "À valider",
        attente: "En attente de validation",
    };
    const VALIDATIONS = {
        en_attente: ["En attente de validation", "warning text-dark"],
        validee: ["Validé : transmission en cours", "info text-dark"],
        liberee: ["Validé et transmis", "success"],
        refusee: ["Refusé", "danger"],
        expiree: ["Expiré", "danger"],
        annulee: ["Annulé", "secondary"],
    };
    const NATURES = {
        information: ["Information", "warning text-dark"],
        retrouve: ["Retrouvé", "danger"],
    };
    const MOTIFS_CLOTURE = {
        retrouve: "Retrouvé / interpellé",
        sans_objet: "Recherche sans objet",
    };
    const estRecherche = (d) => E.donnees.typesRecherche.indexOf(d.type) !== -1;

    /** L'agent est-il du côté de l'État émetteur (expéditeur ou administrateur de son État) ? */
    function estCoteEmetteur(d) {
        if (d.sens === "envoye") return true;
        const moi = E.confiance.agent(APP.agent.id);
        const exp = E.confiance.agent(d.expediteur && d.expediteur.id);
        return !!(moi && exp && moi.est_admin && moi.etat === exp.etat);
    }

    /** Fonctionne sur les données brutes comme sur les données déchiffrées (seule la nature compte). */
    const retrouveSignale = (d) =>
        d.sens === "envoye" &&
        !d.cloture &&
        (d.signalements || []).some((s) => s.nature === "retrouve");

    function badgeCloture(d) {
        return el(
            "span",
            "badge bg-secondary ms-1",
            "Clôturé : " +
                (d.cloture.motif === "retrouve" ? "retrouvé" : "sans objet"),
        );
    }
    const DECISIONS = {
        en_attente: "en attente",
        approuve: "a approuvé",
        refuse: "a refusé",
    };

    const DELAI_VALIDATION_JOURS = 7; // même valeur que ValidationEchange::DELAI_JOURS côté serveur
    const essaisLiberation = new Set(); // échanges dont la transmission a déjà été tentée dans cette session
    const aValider = (d) =>
        d.ma_validation === "en_attente" && d.validation === "en_attente";
    const PRIO = { normale: "Normale", haute: "Haute", urgente: "Urgente" };

    let donnees = [];
    let donneeCourante = null; // identifiant de l'échange affiché dans le détail
    let sensDon = "recu"; // 'recu', 'envoye' ou 'a_valider'
    let empreinteDon = "";
    let photoChoisie = null; // fichier photo choisi dans le formulaire
    let apercuUrl = null; // adresse temporaire de l'aperçu
    let photoAffichee = null; // { id, url, octets } : photo déchiffrée du détail
    let mandatChoisi = null; // fichier mandat choisi dans le formulaire
    let ouvrirApres = new URLSearchParams(location.search).get("ouvrir"); // échange à ouvrir (lien de la cloche)
    const signalementsMarques = new Set(); // signalements déjà marqués « lus » dans cette session

    function vueDonneesPrete() {
        return !!(
            $("#table-donnees") &&
            $("#don-type") &&
            $("#btn-envoyer-don") &&
            $("#don-detail-champs")
        );
    }

    function schemaDe(type) {
        return (
            E.donnees.schemas[type] || {
                libelle: type,
                icone: "fa-file",
                champs: [],
            }
        );
    }

    /** Date lisible pour un champ date ou date-heure ; texte inchangé sinon. */
    function formatChamp(champ, valeur) {
        if (champ.type === "datetime-local" && !isNaN(new Date(valeur)))
            return new Date(valeur).toLocaleString("fr-FR");
        if (champ.type === "date" && !isNaN(new Date(valeur)))
            return new Date(valeur + "T00:00:00").toLocaleDateString("fr-FR");
        return valeur;
    }

    function badgeStatut(statut) {
        return el("span", "sed-statut " + statut, STATUTS[statut] || statut);
    }

    /** Pastille de l'état de validation interétatique (null si l'échange n'en demande pas). */
    function badgeValidation(d) {
        const v = VALIDATIONS[d.validation];
        return v ? el("span", "badge bg-" + v[1] + " ms-1", v[0]) : null;
    }

    function partieConcernee(d) {
        if (d.sens !== "envoye")
            return d.expediteur ? d.expediteur.nom : "Inconnu";
        const noms = (d.destinataires || []).map((x) => x.agent.nom);
        if (!noms.length) return "—";
        return (
            noms.slice(0, 2).join(", ") +
            (noms.length > 2 ? " +" + (noms.length - 2) : "")
        );
    }

    /* ---- Recherche dans les échanges ---- */
    // Le contenu est chiffré de bout en bout : le serveur ne peut pas le chercher. La recherche se fait donc ICI,
    // dans le navigateur, sur les échanges déjà déchiffrés. Ce qui est saisi n'est ni envoyé ni conservé.
    const normaliser = (s) =>
        String(s === null || s === undefined ? "" : s)
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();

    /** Textes consultables d'un échange : [{ libelle, texte }], calculés une seule fois par échange. */
    function indexDe(d) {
        if (d._index) return d._index;
        const sc = schemaDe(d.type);
        const items = [];
        const ajouter = function (libelle, valeur) {
            if (valeur === null || valeur === undefined || valeur === "")
                return;
            items.push({ libelle: libelle, texte: normaliser(valeur) });
        };
        ajouter("Type", sc.libelle);
        if (!d.erreur && d.champs) {
            sc.champs.forEach((c) =>
                ajouter(
                    c.cle === "objet" ? "Objet" : c.libelle,
                    d.champs[c.cle],
                ),
            );
        }
        ajouter("Expéditeur", d.expediteur && d.expediteur.nom);
        ajouter("Pays émetteur", E.paysExpediteur(d));
        (d.destinataires || []).forEach((x) =>
            ajouter("Destinataire", x.agent && x.agent.nom),
        );
        d._index = items;
        return items;
    }

    /** Valeurs actuelles des critères de recherche (champs absents de la vue = critère vide). */
    function filtresDonnees() {
        const val = (sel) => {
            const n = $(sel);
            return n ? n.value : "";
        };
        return {
            termes: normaliser(val("#don-q")).split(/\s+/).filter(Boolean),
            priorite: val("#don-f-priorite"),
            niveau: val("#don-f-niveau"),
            du: val("#don-f-du"),
            au: val("#don-f-au"),
        };
    }

    const rechercheActive = (f) =>
        f.termes.length > 0 || !!(f.priorite || f.niveau || f.du || f.au);

    /**
     * L'échange correspond-il aux critères ? Retourne null si non, sinon la liste des libellés de champs
     * où les mots ont été trouvés (vide s'il n'y a pas de mots). Tous les mots doivent être présents.
     */
    function correspond(d, f) {
        if (f.priorite && d.priorite !== f.priorite) return null;
        if (f.niveau && String(d.niveau) !== f.niveau) return null;
        if (f.du || f.au) {
            const t = d.date ? new Date(d.date).getTime() : NaN;
            if (isNaN(t)) return null;
            if (f.du && t < new Date(f.du + "T00:00:00").getTime()) return null;
            if (f.au && t > new Date(f.au + "T23:59:59.999").getTime())
                return null;
        }
        if (!f.termes.length) return [];

        const index = indexDe(d);
        const trouves = [];
        for (const terme of f.termes) {
            const hits = index.filter((i) => i.texte.indexOf(terme) !== -1);
            if (!hits.length) return null;
            hits.forEach(function (i) {
                if (trouves.indexOf(i.libelle) === -1) trouves.push(i.libelle);
            });
        }
        return trouves;
    }

    function reinitialiserRecherche() {
        [
            "#don-q",
            "#don-f-priorite",
            "#don-f-niveau",
            "#don-f-du",
            "#don-f-au",
        ].forEach(function (sel) {
            const n = $(sel);
            if (n) n.value = "";
        });
        const clo = $("#don-f-cloture");
        if (clo) clo.value = "actifs";
        const c = $("#don-q-compteur");
        if (c) c.textContent = "";
    }

    /** Affiche (ou retire) la pastille rouge du menu Données. */
    function appliquerBadgeDonnees(n) {
        const lien = $('#echange-nav a[href="#/echanges"]');
        if (!lien) return;
        let badge = $(".sed-badge-don", lien);
        if (n && !badge) {
            lien.appendChild(
                el("span", "badge bg-danger ms-1 sed-badge-don", String(n)),
            );
        } else if (badge) {
            if (n) badge.textContent = String(n);
            else badge.remove();
        }
    }

    /**
     * Échanges reçus pas encore ouverts + échanges à valider : fonctionne même trousseau fermé
     * (le statut et l'état de validation ne sont pas chiffrés).
     */
    async function majBadgeDonnees() {
        const brut = await E.api.donnees();
        appliquerBadgeDonnees(
            brut.filter(
                (d) =>
                    (d.sens === "recu" && d.statut === "nouveau") ||
                    aValider(d) ||
                    retrouveSignale(d),
            ).length,
        );
    }

    /** Pose ou retire une pastille rouge sur un lien du menu. */
    function poserBadge(href, classe, n) {
        const lien = $('#echange-nav a[href="' + href + '"]');
        if (!lien) return;
        const badge = $("." + classe, lien);
        if (n && !badge) {
            lien.appendChild(
                el("span", "badge bg-danger ms-1 " + classe, String(n)),
            );
        } else if (badge) {
            if (n) badge.textContent = String(n);
            else badge.remove();
        }
    }

    /** Compteurs du menu (messages non lus, documents nouveaux ou à valider) : fonctionne trousseau verrouillé. */
    async function majNotifications() {
        const r = await E.api.notifications();
        nonLusParConv = r.par_conversation || {};
        poserBadge("#/conversations", "sed-badge-msg", r.messages || 0);
        poserBadge(
            "#/documents",
            "sed-badge-doc",
            (r.documents_nouveaux || 0) + (r.documents_a_valider || 0),
        );
        const signature = JSON.stringify(nonLusParConv);
        if (signature !== signatureNotifs) {
            signatureNotifs = signature;
            rendreListe();
        }
    }
    const majBadgeDocuments = majNotifications; // les appels existants continuent de fonctionner

    /** La conversation affichée est lue : on remet son compteur à zéro. */
    async function marquerLue(id) {
        nonLusParConv[id] = 0;
        rendreListe();
        try {
            await E.api.conversationLue(id);
            await majNotifications();
        } catch (e) {
            /* non bloquant */
        }
    }

    function rendreListeDonnees() {
        const tbody = $("#table-donnees tbody");
        tbody.textContent = "";

        const nonLus = donnees.filter(
            (d) => d.sens === "recu" && d.statut === "nouveau",
        ).length;
        const nbValider = donnees.filter(aValider).length;
        const pastille = $("#don-nb-recus");
        pastille.textContent = String(nonLus);
        pastille.classList.toggle("d-none", !nonLus);
        const pastilleV = $("#don-nb-valider");
        if (pastilleV) {
            pastilleV.textContent = String(nbValider);
            pastilleV.classList.toggle("d-none", !nbValider);
        }
        appliquerBadgeDonnees(
            nonLus + nbValider + donnees.filter(retrouveSignale).length,
        );

        $("#don-col-partie").textContent = sensDon === "envoye" ? "À" : "De";
        $("#don-sens-recus").classList.toggle("active", sensDon === "recu");
        $("#don-sens-envoyes").classList.toggle("active", sensDon === "envoye");
        const bv = $("#don-sens-valider");
        if (bv) bv.classList.toggle("active", sensDon === "a_valider");

        const fType = $("#don-filtre-type").value;
        const fStatut = $("#don-filtre-statut").value;
        const f = filtresDonnees();
        const recherche = rechercheActive(f);
        // Avec des mots saisis, la recherche porte sur TOUS les échanges (reçus, envoyés, à valider)
        const toutesVues = f.termes.length > 0;
        const trouvailles = new Map(); // id de l'échange -> libellés des champs où les mots ont été trouvés
        const lignes = donnees.filter(function (d) {
            if (
                !toutesVues &&
                !(sensDon === "a_valider"
                    ? d.ma_validation !== null
                    : d.sens === sensDon)
            )
                return false;
            if (fType && d.type !== fType) return false;
            if (fStatut && d.statut !== fStatut) return false;
            const fClo = $("#don-f-cloture")
                ? $("#don-f-cloture").value
                : "tous";
            if (fClo === "actifs" && d.cloture) return false;
            if (fClo === "clos" && !d.cloture) return false;
            const m = correspond(d, f);
            if (m === null) return false;
            trouvailles.set(d.id, m);
            return true;
        });

        const compteur = $("#don-q-compteur");
        if (compteur) {
            compteur.textContent = recherche
                ? lignes.length +
                  " résultat(s)" +
                  (toutesVues ? " dans tous les échanges" : "")
                : "";
        }

        if (!lignes.length) {
            const tr = el("tr");
            const td = el(
                "td",
                "text-center text-muted py-4",
                recherche
                    ? "Aucun échange ne correspond à la recherche."
                    : sensDon === "a_valider"
                      ? "Aucun échange à valider."
                      : "Aucun échange.",
            );
            td.colSpan = 7;
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        lignes.forEach(function (d) {
            const tr = el(
                "tr",
                (d.id === donneeCourante ? "active " : "") +
                    ((d.sens === "recu" && d.statut === "nouveau") ||
                    aValider(d)
                        ? "sed-non-lu"
                        : ""),
            );
            const sc = schemaDe(d.type);
            tr.dataset.type = d.type; // colore le liseré de la ligne

            const tdType = el("td", "text-nowrap");
            const badgeType = el("span", "sed-type");
            badgeType.dataset.type = d.type;
            badgeType.appendChild(el("i", "fas " + sc.icone));
            badgeType.appendChild(document.createTextNode(sc.libelle));
            tdType.appendChild(badgeType);
            tr.appendChild(tdType);

            const tdObjet = el("td", "", d.erreur ? "(illisible)" : d.objet);
            if (d.a_photo) {
                const cam = el("i", "fas fa-camera ms-2 text-info");
                cam.title = "Photo jointe";
                tdObjet.appendChild(cam);
            }
            if (d.a_mandat) {
                const m = el("i", "fas fa-file-shield ms-2 text-info");
                m.title = "Mandat joint";
                tdObjet.appendChild(m);
            }
            const champsTrouves = trouvailles.get(d.id) || [];
            if (toutesVues && champsTrouves.length) {
                tdObjet.appendChild(
                    el(
                        "div",
                        "small text-info",
                        "Trouvé dans : " + champsTrouves.join(", "),
                    ),
                );
            }
            tr.appendChild(tdObjet);

            const tdPrio = el("td");
            tdPrio.appendChild(
                el(
                    "span",
                    "sed-prio " + d.priorite,
                    PRIO[d.priorite] || d.priorite,
                ),
            );
            tr.appendChild(tdPrio);

            const tdNiv = el("td");
            tdNiv.appendChild(
                el(
                    "span",
                    "sed-niveau n" + d.niveau,
                    NIVEAUX[d.niveau] || "Niveau " + d.niveau,
                ),
            );
            tr.appendChild(tdNiv);

            // « De » : nom + pays de l'émetteur ; « À » (mes envois) : liste des destinataires
            tr.appendChild(
                d.sens === "envoye" ? cellDestinataires(d) : cellExpediteur(d),
            );
            tr.appendChild(
                el(
                    "td",
                    "small text-nowrap",
                    d.date ? new Date(d.date).toLocaleString("fr-FR") : "",
                ),
            );

            const tdSt = el("td");
            tdSt.appendChild(badgeStatut(d.statut));
            if (toutesVues) {
                tdSt.appendChild(
                    el(
                        "span",
                        "badge bg-secondary ms-1",
                        d.sens === "envoye"
                            ? "Envoyé"
                            : d.sens === "a_valider"
                              ? "À valider"
                              : "Reçu",
                    ),
                );
            }
            // Les échanges reçus sont déjà transmis : le badge de validation ne concerne que l'émetteur et les valideurs
            if (d.sens !== "recu" && d.validation !== "non_requise") {
                const bval = badgeValidation(d);
                if (bval) tdSt.appendChild(bval);
            }
            if (d.cloture) tdSt.appendChild(badgeCloture(d));
            if (retrouveSignale(d))
                tdSt.appendChild(
                    el("span", "badge bg-danger ms-1", "Retrouvé signalé"),
                );
            else if (
                d.sens === "envoye" &&
                !d.cloture &&
                (d.signalements || []).length
            )
                tdSt.appendChild(
                    el(
                        "span",
                        "badge bg-warning text-dark ms-1",
                        d.signalements.length + " info(s)",
                    ),
                );
            if (d.signatureValide === false) {
                const alerte = el(
                    "i",
                    "fas fa-triangle-exclamation text-danger ms-2",
                );
                alerte.title =
                    "Signature INVALIDE : échange possiblement altéré";
                tdSt.appendChild(alerte);
            }
            tr.appendChild(tdSt);

            tr.addEventListener("click", function () {
                afficherDonnee(d.id);
            });
            tbody.appendChild(tr);
        });
    }

    function photoPrete() {
        return !!(
            $("#don-zone-photo") &&
            $("#don-photo") &&
            $("#don-detail-photo-zone") &&
            $("#don-detail-photo")
        );
    }

    /** Efface la photo déchiffrée de l'écran et de la mémoire. */
    function libererPhoto() {
        if (photoAffichee) URL.revokeObjectURL(photoAffichee.url);
        photoAffichee = null;
        if (!photoPrete()) return;
        const img = $("#don-detail-photo");
        img.removeAttribute("src");
        img.classList.add("d-none");
        $("#btn-photo-telecharger").classList.add("d-none");
        $("#don-detail-photo-etat").textContent = "";
        $("#don-detail-photo-zone").classList.add("d-none");
    }

    /** Charge, vérifie et affiche la photo d'un échange (une seule fois par échange affiché). */
    async function afficherPhotoDonnee(d) {
        if (!photoPrete()) return;
        const zone = $("#don-detail-photo-zone");
        const etat = $("#don-detail-photo-etat");
        zone.dataset.type = d.type; // le cadre est en portrait pour une personne, en paysage pour un véhicule

        if (d.erreur || (!d.a_photo && !d.photo_manquante)) {
            libererPhoto();
            return;
        }
        if (!d.a_photo && d.photo_manquante) {
            libererPhoto();
            zone.classList.remove("d-none");
            etat.textContent =
                "La photo jointe par l'expéditeur n'est plus disponible sur le serveur.";
            return;
        }
        if (photoAffichee && photoAffichee.id === d.id) return;

        libererPhoto();
        zone.classList.remove("d-none");
        etat.textContent = "Chargement de la photo…";
        try {
            const r = await E.donnees.ouvrirPhoto(d);
            if (donneeCourante !== d.id) return; // une autre sélection a eu lieu entre-temps
            const url = URL.createObjectURL(
                new Blob([r.octets], { type: "image/jpeg" }),
            );
            photoAffichee = { id: d.id, url: url, octets: r.octets };
            const img = $("#don-detail-photo");
            img.src = url;
            img.classList.remove("d-none");
            $("#btn-photo-telecharger").classList.remove("d-none");
            etat.textContent = "";
        } catch (e) {
            if (donneeCourante === d.id)
                etat.textContent = "Photo indisponible : " + e.message;
        }
    }

    /* ---- Photo du formulaire ---- */
    function retirerPhotoDon() {
        photoChoisie = null;
        if (apercuUrl) URL.revokeObjectURL(apercuUrl);
        apercuUrl = null;
        if (!photoPrete()) return;
        $("#don-photo").value = "";
        $("#don-photo-img").removeAttribute("src");
        $("#don-photo-apercu").classList.add("d-none");
    }

    function choisirPhotoDon() {
        const fichier = $("#don-photo").files[0];
        retirerPhotoDon();
        if (!fichier) return;

        if (
            ["image/jpeg", "image/png", "image/webp"].indexOf(fichier.type) ===
            -1
        ) {
            $("#don-photo").value = "";
            toast(
                "Format de photo non pris en charge (JPEG, PNG ou WebP).",
                "error",
            );
            return;
        }
        if (fichier.size > 15 * 1024 * 1024) {
            $("#don-photo").value = "";
            toast("Photo trop volumineuse (15 Mo maximum).", "error");
            return;
        }
        photoChoisie = fichier;
        apercuUrl = URL.createObjectURL(fichier);
        $("#don-photo-img").src = apercuUrl;
        $("#don-photo-apercu").classList.remove("d-none");
    }

    function mandatPret() {
        return !!(
            $("#don-zone-mandat") &&
            $("#don-mandat") &&
            $("#don-detail-mandat-zone")
        );
    }

    /* ---- Mandat du formulaire ---- */
    function retirerMandatDon() {
        mandatChoisi = null;
        if (!mandatPret()) return;
        $("#don-mandat").value = "";
        $("#don-mandat-nom").classList.add("d-none");
    }

    async function choisirMandatDon() {
        const fichier = $("#don-mandat").files[0];
        retirerMandatDon();
        if (!fichier) return;
        try {
            await E.donnees.preparerMandat(fichier); // format réel, taille
        } catch (e) {
            $("#don-mandat").value = "";
            toast(e.message, "error");
            return;
        }
        mandatChoisi = fichier;
        const bloc = $("#don-mandat-nom");
        $("span", bloc).textContent =
            fichier.name + " (" + formatTaille(fichier.size) + ")";
        bloc.classList.remove("d-none");
    }

    /* ---- Mandat du détail ---- */
    function majMandatDetail(d) {
        if (!mandatPret()) return;
        const zone = $("#don-detail-mandat-zone");
        const visible = !d.erreur && (d.a_mandat || d.mandat_manquant);
        zone.classList.toggle("d-none", !visible);
        if (!visible) return;

        const incomplet = !!(d.verification && !d.verification.complet);

        $("#don-detail-mandat-nom").textContent =
            d.mandat && d.mandat.nom
                ? d.mandat.nom + " (" + formatTaille(d.mandat.taille) + ")"
                : "";

        $("#don-detail-mandat-etat").textContent = d.mandat_manquant
            ? "Le mandat joint par l'expéditeur n'est plus disponible sur le serveur."
            : d.signatureValide !== true
              ? "Signature non vérifiée : le mandat ne peut pas être ouvert."
              : incomplet
                ? "Approbations de l'État émetteur incomplètes ou invalides : mandat bloqué."
                : "";

        ["#btn-mandat-afficher", "#btn-mandat-telecharger"].forEach(
            function (s) {
                const b = $(s);
                if (b)
                    b.disabled =
                        !d.a_mandat || d.signatureValide !== true || incomplet;
            },
        );
    }

    const EXT_MANDAT = {
        "application/pdf": ".pdf",
        "image/jpeg": ".jpg",
        "image/png": ".png",
    };

    async function mandatCourant() {
        const d = donnees.find((x) => x.id === donneeCourante);
        if (!d) throw new Error("Aucun échange sélectionné.");
        return E.donnees.ouvrirMandat(d); // vérifie signature + empreinte, puis déchiffre
    }

    function viderDetailDonnee() {
        const zm = $("#don-detail-mandat-zone");
        if (zm) zm.classList.add("d-none");
        libererPhoto();
        $("#don-detail-vide").classList.remove("d-none");
        $("#don-detail-contenu").classList.add("d-none");
        $("#don-detail-champs").textContent = "";
        $("#don-detail-actions").textContent = "";
        $("#don-detail-suivi tbody").textContent = "";
        const zv = $("#don-detail-validation");
        if (zv) {
            zv.textContent = "";
            zv.classList.add("d-none");
        }
        const zs = $("#don-detail-signalements");
        if (zs) {
            zs.textContent = "";
            zs.classList.add("d-none");
        }
    }

    /* ---- Validation interétatique ---- */
    const alerteDon = (type, texte) =>
        el("div", "alert alert-" + type + " py-2 px-3 small mb-2", texte);

    function boutonDon(libelle, classe, icone) {
        const b = el("button", "btn btn-sm " + classe);
        b.type = "button";
        b.appendChild(el("i", "fas " + icone + " me-1"));
        b.appendChild(document.createTextNode(libelle));
        return b;
    }

    /** Opérations de validation, selon qu'il s'agit d'un échange de données ou d'un document. */
    const OPS_DONNEES = {
        ce: "cet échange",
        le: "l'échange",
        Nom: "Échange",
        decider: (d, decision, motif) => E.donnees.decider(d, decision, motif),
        liberer: (d) => E.donnees.liberer(d),
        annuler: (d) => E.donnees.annuler(d),
        rafraichir: () => chargerDonnees(true),
    };
    const OPS_DOCUMENTS = {
        ce: "ce document",
        le: "le document",
        Nom: "Document",
        decider: (d, decision, motif) =>
            E.documents.decider(d, decision, motif),
        liberer: (d) => E.documents.liberer(d),
        annuler: (d) => E.documents.annuler(d),
        rafraichir: () => chargerDocuments(),
    };

    /** Bloc « Validation interétatique » : décisions signées, approbation/refus, relance, annulation. */
    function rendreValidation(d, zoneCible, ops) {
        ops = ops || OPS_DONNEES;
        const zone = zoneCible || $("#don-detail-validation");
        if (!zone) return;
        zone.textContent = "";
        if (d.erreur || d.validation === "non_requise") {
            zone.classList.add("d-none");
            return;
        }
        zone.classList.remove("d-none");

        const titre = el("div", "fw-bold mb-2", "Validation interétatique");
        const b = badgeValidation(d);
        if (b) titre.appendChild(b);
        if (d.validation === "en_attente" && d.expire_le) {
            titre.appendChild(
                el(
                    "span",
                    "small text-muted ms-2",
                    "expire le " +
                        new Date(d.expire_le).toLocaleString("fr-FR"),
                ),
            );
        }
        zone.appendChild(titre);

        // Décisions des administrateurs (signatures vérifiées dans ce navigateur)
        if (d.validations.length) {
            const ul = el("ul", "list-unstyled small mb-2");
            d.validations.forEach(function (v) {
                const li = el("li", "mb-1");
                li.appendChild(
                    document.createTextNode(
                        v.agent.nom +
                            " " +
                            (DECISIONS[v.decision] || v.decision) +
                            (v.decide_le
                                ? " · " +
                                  new Date(v.decide_le).toLocaleString("fr-FR")
                                : "") +
                            " ",
                    ),
                );
                if (v.decision !== "en_attente") {
                    li.appendChild(
                        v.signatureOk === true
                            ? el("span", "text-success", "✓ signature vérifiée")
                            : el(
                                  "span",
                                  "text-danger fw-bold",
                                  "✗ signature NON valide",
                              ),
                    );
                }
                if (v.decision === "refuse") {
                    li.appendChild(
                        el(
                            "div",
                            "text-danger",
                            "Motif : " + (v.motif || "(illisible)"),
                        ),
                    );
                }
                ul.appendChild(li);
            });
            zone.appendChild(ul);
        }

        // Messages d'état
        if (d.sens === "envoye") {
            if (
                d.validation === "en_attente" &&
                d.valideursIndisponibles.length
            )
                zone.appendChild(
                    alerteDon(
                        "warning",
                        "Un administrateur exigé n'est plus actif : " +
                            ops.ce +
                            " ne pourra pas être validé. Annulez-le puis renvoyez-le.",
                    ),
                );
            if (d.validation === "refusee")
                zone.appendChild(
                    alerteDon(
                        "danger",
                        "Un administrateur a refusé " +
                            ops.ce +
                            " : il n'a pas été transmis.",
                    ),
                );
            if (d.validation === "expiree")
                zone.appendChild(
                    alerteDon(
                        "danger",
                        "Le délai de validation est dépassé : " +
                            ops.le +
                            " n'a pas été transmis.",
                    ),
                );
        }
        if (d.sens === "recu" && d.verification) {
            zone.appendChild(
                !d.verification.complet
                    ? alerteDon(
                          "danger",
                          "Les approbations de l'État émetteur ne sont pas toutes valides : ne tenez pas compte de " +
                              ops.ce +
                              ".",
                      )
                    : d.verification.exige === 0
                      ? alerteDon(
                            "success",
                            "Envoi validé d'office par le seul administrateur de l'État émetteur.",
                        )
                      : alerteDon(
                            "success",
                            "Approbations vérifiées : " +
                                d.verification.exige +
                                " administrateur(s) de l'État émetteur ont signé.",
                        ),
            );
        }

        const actions = el("div", "d-flex flex-wrap gap-2");
        let zoneRefus = null;

        // 1) Décision de l'administrateur valideur
        if (aValider(d)) {
            if (d.signatureValide !== true) {
                zone.appendChild(
                    alerteDon(
                        "danger",
                        "La signature de l'expéditeur n'a pas pu être vérifiée : validation impossible.",
                    ),
                );
            } else {
                const bOk = boutonDon("Approuver", "btn-success", "fa-check");
                const bKo = boutonDon(
                    "Refuser…",
                    "btn-outline-danger",
                    "fa-ban",
                );
                zoneRefus = el("div", "w-100 mt-2 d-none");
                const motif = el(
                    "textarea",
                    "form-control form-control-sm mb-2",
                );
                motif.rows = 3;
                motif.maxLength = 1000;
                motif.placeholder =
                    "Motif du refus (obligatoire, chiffré : le serveur ne peut pas le lire)";
                const bConf = boutonDon(
                    "Confirmer le refus",
                    "btn-danger",
                    "fa-ban",
                );
                zoneRefus.append(motif, bConf);

                bOk.addEventListener("click", function (ev) {
                    if (
                        !confirm(
                            "Approuver l'envoi de " +
                                ops.ce +
                                " à un autre État ?",
                        )
                    )
                        return;
                    agir(ev.currentTarget, async function () {
                        const r = await ops.decider(d, "approuve");
                        if (r.erreurLiberation)
                            toast(
                                "Approbation enregistrée, mais la transmission a échoué (" +
                                    r.erreurLiberation +
                                    "). L'expéditeur ou un administrateur ayant approuvé peut la relancer.",
                                "error",
                            );
                        else
                            toast(
                                r.libere
                                    ? "Dernière approbation : " +
                                          ops.le +
                                          " a été transmis aux destinataires."
                                    : "Approbation enregistrée. En attente des autres administrateurs.",
                                "success",
                            );
                        await ops.rafraichir();
                    });
                });
                bKo.addEventListener("click", function () {
                    zoneRefus.classList.toggle("d-none");
                    motif.focus();
                });
                bConf.addEventListener("click", function (ev) {
                    if (!motif.value.trim()) {
                        toast("Indiquez le motif du refus.", "error");
                        return;
                    }
                    if (!confirm("Refuser définitivement " + ops.ce + " ?"))
                        return;
                    agir(ev.currentTarget, async function () {
                        await ops.decider(d, "refuse", motif.value);
                        toast(
                            ops.Nom + " refusé : il ne sera pas transmis.",
                            "success",
                        );
                        await ops.rafraichir();
                    });
                });
                actions.append(bOk, bKo);
            }
        }

        // 2) Relance de la transmission (navigateur fermé trop tôt, réseau coupé…)
        if (
            d.validation === "validee" &&
            (d.sens === "envoye" || d.ma_validation === "approuve")
        ) {
            const bRel = boutonDon(
                "Relancer la transmission",
                "btn-outline-info",
                "fa-rotate",
            );
            bRel.addEventListener("click", function (ev) {
                agir(ev.currentTarget, async function () {
                    await ops.liberer(d);
                    toast(ops.Nom + " transmis aux destinataires.", "success");
                    await ops.rafraichir();
                });
            });
            actions.appendChild(bRel);
        }

        // 3) Annulation par l'expéditeur
        if (
            d.sens === "envoye" &&
            (d.validation === "en_attente" || d.validation === "validee")
        ) {
            const bAnn = boutonDon(
                "Annuler l'envoi",
                "btn-outline-secondary",
                "fa-xmark",
            );
            bAnn.addEventListener("click", function (ev) {
                if (
                    !confirm(
                        "Annuler " +
                            ops.ce +
                            " ? Il ne sera jamais transmis à l'autre État.",
                    )
                )
                    return;
                agir(ev.currentTarget, async function () {
                    await ops.annuler(d);
                    toast(ops.Nom + " annulé.", "success");
                    await ops.rafraichir();
                });
            });
            actions.appendChild(bAnn);
        }

        if (actions.children.length) zone.appendChild(actions);
        if (zoneRefus) zone.appendChild(zoneRefus);
    }

    /** Aperçu avant envoi : qui reçoit tout de suite, qui doit valider. */
    let apercuTour = 0;
    async function majApercuEnvoi(zoneSel, agentsSel) {
        const zone = $(
            typeof zoneSel === "string" ? zoneSel : "#don-apercu-envoi",
        );
        if (!zone) return;
        const jeton = ++apercuTour;
        const ids = $$(
            (typeof agentsSel === "string" ? agentsSel : "#don-agents") +
                " input:checked",
        ).map((i) => i.value);
        zone.textContent = "";
        if (!ids.length) return;

        let plan;
        try {
            plan = await E.donnees.analyserEnvoi(ids, false);
        } catch (e) {
            if (jeton === apercuTour)
                zone.appendChild(alerteDon("danger", e.message));
            return;
        }
        if (jeton !== apercuTour) return; // une sélection plus récente a pris le relais

        const noms = (liste) => liste.map((a) => a.nom).join(", ");
        if (plan.erreur) {
            zone.appendChild(alerteDon("danger", plan.erreur));
        } else if (plan.libererDirect) {
            zone.appendChild(
                alerteDon(
                    "info",
                    "Vous êtes le seul administrateur de votre État : votre envoi vaut validation. " +
                        noms(plan.externes) +
                        " le recevra immédiatement.",
                ),
            );
        } else if (plan.besoinValidation) {
            zone.appendChild(
                alerteDon(
                    "warning",
                    "Cet envoi est destiné à un autre État (" +
                        noms(plan.externes) +
                        "). Il leur restera illisible jusqu'à l'approbation de tous les administrateurs de votre État : " +
                        noms(plan.valideurs) +
                        ". Délai : " +
                        DELAI_VALIDATION_JOURS +
                        " jours.",
                ),
            );
        }
    }

    function rendreSignalements(d) {
        const zone = $("#don-detail-signalements");
        if (!zone) return;
        zone.textContent = "";

        const clos = !!d.cloture;
        const peutSignaler =
            d.sens === "recu" &&
            d.statut !== "attente" &&
            !clos &&
            d.signatureValide === true;
        const peutCloturer =
            estCoteEmetteur(d) &&
            !clos &&
            d.signatureValide === true &&
            (d.validation === "non_requise" || d.validation === "liberee");

        if (
            d.erreur ||
            !estRecherche(d) ||
            !(clos || d.signalements.length || peutSignaler || peutCloturer)
        ) {
            zone.classList.add("d-none");
            return;
        }
        zone.classList.remove("d-none");
        zone.appendChild(el("div", "fw-bold mb-2", "Suivi de la recherche"));

        // Clôture : la fiche n'est plus d'actualité
        if (clos) {
            const c = d.cloture;
            const al = alerteDon(
                c.motif === "retrouve" ? "success" : "secondary",
                "Recherche clôturée par " +
                    c.par.nom +
                    " le " +
                    new Date(c.le).toLocaleString("fr-FR") +
                    " (" +
                    (MOTIFS_CLOTURE[c.motif] || c.motif) +
                    "). Cette fiche n'est plus d'actualité : " +
                    "ne plus agir sur cette base.",
            );
            al.appendChild(
                c.signatureOk === true
                    ? el(
                          "div",
                          "text-success",
                          "✓ clôture signée par l'État émetteur",
                      )
                    : el(
                          "div",
                          "text-danger fw-bold",
                          "✗ signature de la clôture NON valide",
                      ),
            );
            if (c.note) al.appendChild(el("div", "mt-1", "Note : " + c.note));
            zone.appendChild(al);
        }

        // Signalements reçus (visibles de l'État émetteur et de leur auteur)
        if (d.signalements.length) {
            const ul = el("ul", "list-unstyled small mb-2");
            d.signalements.forEach(function (s) {
                const li = el("li", "mb-2");
                const n = NATURES[s.nature] || [s.nature, "secondary"];
                li.appendChild(el("span", "badge bg-" + n[1] + " me-2", n[0]));
                li.appendChild(
                    document.createTextNode(
                        s.agent.nom +
                            (s.date
                                ? " · " +
                                  new Date(s.date).toLocaleString("fr-FR")
                                : "") +
                            " ",
                    ),
                );
                if (s.signatureOk === false)
                    li.appendChild(
                        el(
                            "span",
                            "text-danger fw-bold",
                            "✗ signature NON valide",
                        ),
                    );
                else if (s.signatureOk === true)
                    li.appendChild(el("span", "text-success", "✓"));
                li.appendChild(
                    el(
                        "div",
                        s.erreur ? "fst-italic text-muted" : "",
                        s.erreur || s.texte,
                    ),
                );
                ul.appendChild(li);
            });
            zone.appendChild(ul);
        }

        // Destinataire : signaler
        if (peutSignaler) {
            let nature = null;
            const actions = el("div", "d-flex flex-wrap gap-2");
            const form = el("div", "w-100 mt-2 d-none");
            const texte = el("textarea", "form-control form-control-sm mb-2");
            texte.rows = 3;
            texte.maxLength = 2000;
            const bEnv = boutonDon(
                "Envoyer le signalement",
                "btn-primary",
                "fa-paper-plane",
            );
            form.append(texte, bEnv);

            [
                [
                    "information",
                    "J'ai des informations",
                    "btn-outline-warning",
                    "fa-circle-info",
                    "Ce que vous savez : lieu, date, circonstances, source…",
                ],
                [
                    "retrouve",
                    "Signaler : retrouvé",
                    "btn-danger",
                    "fa-location-dot",
                    "Où, quand et dans quelles circonstances la personne / le véhicule a été retrouvé…",
                ],
            ].forEach(function (a) {
                const b = boutonDon(a[1], a[2], a[3]);
                b.addEventListener("click", function () {
                    nature = a[0];
                    texte.placeholder = a[4];
                    form.classList.remove("d-none");
                    texte.focus();
                });
                actions.appendChild(b);
            });

            bEnv.addEventListener("click", function (ev) {
                if (!nature) return;
                if (
                    !confirm(
                        "Envoyer ce signalement à l'État émetteur ? Il est chiffré : seuls l'expéditeur et " +
                            "les administrateurs de son État pourront le lire.",
                    )
                )
                    return;
                agir(ev.currentTarget, async function () {
                    await E.donnees.signaler(d, nature, texte.value);
                    toast("Signalement transmis à l'État émetteur.", "success");
                    await chargerDonnees(true);
                });
            });
            zone.append(actions, form);
        }

        // État émetteur : clôturer
        if (peutCloturer) {
            const bOuvrir = boutonDon(
                "Clôturer la recherche…",
                "btn-outline-danger",
                "fa-lock",
            );
            const form = el("div", "mt-2 d-none");
            const sel = el("select", "form-select form-select-sm mb-2");
            Object.keys(MOTIFS_CLOTURE).forEach(function (m) {
                sel.appendChild(el("option", "", MOTIFS_CLOTURE[m])).value = m;
            });
            const note = el("textarea", "form-control form-control-sm mb-2");
            note.rows = 2;
            note.maxLength = 2000;
            note.placeholder =
                "Note pour les destinataires (facultatif, chiffrée)";
            const bConf = boutonDon(
                "Confirmer la clôture",
                "btn-danger",
                "fa-lock",
            );
            form.append(sel, note, bConf);

            bOuvrir.addEventListener("click", () =>
                form.classList.toggle("d-none"),
            );
            bConf.addEventListener("click", function (ev) {
                if (
                    !confirm(
                        "Clôturer cette recherche ? Tous les destinataires seront informés qu'elle n'est plus " +
                            "d'actualité. Cette action est définitive.",
                    )
                )
                    return;
                agir(ev.currentTarget, async function () {
                    await E.donnees.cloturer(d, sel.value, note.value);
                    toast("Recherche clôturée.", "success");
                    await chargerDonnees(true);
                });
            });
            zone.append(bOuvrir, form);
        }
    }

    /** Les signalements affichés dans la fiche sont lus : la cloche de la barre de navigation se met à jour. */
    function marquerSignalementsLus(d) {
        const nouveaux = (d.signalements || [])
            .map((s) => s.id)
            .filter((id) => !signalementsMarques.has(id));
        if (!nouveaux.length) return;
        nouveaux.forEach((id) => signalementsMarques.add(id));
        E.api
            .signalementsLus(nouveaux)
            .then(() => window.dispatchEvent(new Event("sed:signalements-lus")))
            .catch(function () {
                nouveaux.forEach((id) => signalementsMarques.delete(id)); // réessai à la prochaine ouverture
            });
    }

    function rendreDetailDonnee(d) {
        $("#don-detail-contenu").dataset.type = d.type; // titre et champs prennent la couleur du type
        $("#don-detail-vide").classList.add("d-none");
        $("#don-detail-contenu").classList.remove("d-none");

        const sc = schemaDe(d.type);
        const badges = $("#don-detail-badges");
        badges.textContent = "";
        const typeBadge = el("span", "sed-type");
        typeBadge.dataset.type = d.type;
        typeBadge.appendChild(el("i", "fas " + sc.icone));
        typeBadge.appendChild(document.createTextNode(sc.libelle));
        badges.appendChild(typeBadge);
        badges.appendChild(
            el(
                "span",
                "sed-prio " + d.priorite,
                PRIO[d.priorite] || d.priorite,
            ),
        );
        badges.appendChild(
            el(
                "span",
                "sed-niveau n" + d.niveau,
                NIVEAUX[d.niveau] || "Niveau " + d.niveau,
            ),
        );
        badges.appendChild(badgeStatut(d.statut));
        if (d.cloture) badges.appendChild(badgeCloture(d));

        $("#don-detail-objet").textContent = d.erreur
            ? "Échange illisible"
            : d.objet;

        const meta = $("#don-detail-meta");
        meta.textContent = "";
        meta.appendChild(
            document.createTextNode(
                d.sens === "envoye" ? "Envoyé par vous · À : " : "De : ",
            ),
        );
        ajouterNoms(
            meta,
            d.sens === "envoye"
                ? (d.destinataires || []).map((x) => x.agent)
                : [d.expediteur],
        );
        if (d.date)
            meta.appendChild(
                document.createTextNode(
                    " · " + new Date(d.date).toLocaleString("fr-FR"),
                ),
            );
        if (d.signatureValide === false) {
            meta.appendChild(
                el(
                    "div",
                    "text-danger fw-bold",
                    "Signature invalide : ne pas se fier à ce contenu.",
                ),
            );
            if (d.photo_manquante) {
                // Cause la plus fréquente : échange envoyé via un serveur qui n'enregistrait pas encore les photos
                meta.appendChild(
                    el(
                        "div",
                        "small text-warning",
                        "Cause probable : la photo jointe n'a pas été enregistrée par le serveur au moment de l'envoi. " +
                            "Demandez à l'expéditeur de renvoyer l'échange.",
                    ),
                );
            }
        } else if (d.signatureValide === true) {
            const ic = el("i", "fas fa-shield-halved text-success ms-2");
            ic.title = "Signature vérifiée";
            meta.appendChild(ic);
        }

        // Champs du formulaire, dans l'ordre du schéma (le contenu déchiffré ne choisit pas ce qui s'affiche)
        const dl = $("#don-detail-champs");
        dl.textContent = "";
        if (d.erreur) {
            dl.appendChild(el("dd", "fst-italic text-muted", d.erreur));
        } else {
            sc.champs.forEach(function (c) {
                if (c.cle === "objet" || !d.champs[c.cle]) return;
                dl.appendChild(el("dt", "", c.libelle));
                dl.appendChild(
                    el("dd", "", formatChamp(c, String(d.champs[c.cle]))),
                );
            });
        }

        afficherPhotoDonnee(d);
        majMandatDetail(d);

        // Validation interétatique (décisions, approbation, relance, annulation)
        rendreValidation(d);
        rendreSignalements(d);

        // Actions du destinataire
        const actions = $("#don-detail-actions");
        actions.textContent = "";
        if (
            d.sens === "recu" &&
            !d.erreur &&
            (d.statut === "nouveau" || d.statut === "lu")
        ) {
            [
                ["traite", "Marquer comme traité", "btn-success", "fa-check"],
                ["rejete", "Rejeter", "btn-outline-danger", "fa-ban"],
            ].forEach(function (a) {
                const b = el("button", "btn btn-sm " + a[2]);
                b.type = "button";
                b.appendChild(el("i", "fas " + a[3] + " me-1"));
                b.appendChild(document.createTextNode(a[1]));
                b.addEventListener("click", function (ev) {
                    if (
                        a[0] === "rejete" &&
                        !confirm(
                            "Rejeter cet échange ? L'expéditeur en sera informé.",
                        )
                    )
                        return;
                    agir(ev.currentTarget, async function () {
                        await E.donnees.statut(d.id, a[0]);
                        toast(
                            a[0] === "traite"
                                ? "Échange marqué comme traité."
                                : "Échange rejeté.",
                            "success",
                        );
                        await chargerDonnees(true);
                    });
                });
                actions.appendChild(b);
            });
        }

        // Export PDF (jamais pour Secret) : pour informer des collègues de son État
        if (window.SedExport && !d.erreur && d.sens === "recu") {
            const refus = window.SedExport.motifRefus(d);
            const bPdf = boutonDon(
                "Exporter en PDF",
                "btn-outline-info",
                "fa-file-pdf",
            );
            bPdf.disabled = !!refus;
            bPdf.title =
                refus ||
                "Génère un PDF non chiffré à partager avec les agents de votre État qui doivent aussi connaître cette information";
            bPdf.addEventListener("click", function (ev) {
                if (
                    !confirm(
                        "Exporter cet échange en PDF ?\n\n" +
                            "Le PDF n'est PAS chiffré. Il portera votre nom et la date, et cet export sera enregistré " +
                            "dans le journal d'audit.\n\nNe le transmettez qu'à des agents habilités de votre État.",
                    )
                )
                    return;
                agir(ev.currentTarget, async function () {
                    await window.SedExport.exporter(d);
                    toast("PDF généré.", "success");
                });
            });
            actions.appendChild(bPdf);
        }

        // Suivi (expéditeur uniquement)
        const zone = $("#don-detail-suivi-zone");
        const corps = $("#don-detail-suivi tbody");
        corps.textContent = "";
        zone.classList.toggle(
            "d-none",
            d.sens !== "envoye" || !(d.destinataires || []).length,
        );
        (d.destinataires || []).forEach(function (x) {
            const tr = el("tr");
            tr.appendChild(nomAvecDrapeau(x.agent, x.agent.nom, "td"));
            const tdS = el("td");
            tdS.appendChild(badgeStatut(x.statut));
            tr.appendChild(tdS);
            tr.appendChild(
                el(
                    "td",
                    "small text-muted",
                    x.traite_le
                        ? new Date(x.traite_le).toLocaleString("fr-FR")
                        : x.lu_le
                          ? "lu le " + new Date(x.lu_le).toLocaleString("fr-FR")
                          : "",
                ),
            );
            corps.appendChild(tr);
        });
        marquerSignalementsLus(d);
    }

    /** Affiche le détail ; un échange reçu « nouveau » passe automatiquement à « lu ». */
    async function afficherDonnee(id) {
        $("#don-formulaire").classList.add("d-none");
        $("#don-detail").classList.remove("d-none");

        const d = donnees.find((x) => x.id === id);
        if (!d) return;
        donneeCourante = id;

        if (d.sens === "recu" && d.statut === "nouveau" && !d.erreur) {
            try {
                await E.donnees.statut(d.id, "lu");
                d.statut = "lu";
                majBadgeDonnees().catch(function () {});
            } catch (e) {
                /* non bloquant : le statut sera réessayé à la prochaine ouverture */
            }
        }
        rendreListeDonnees();
        rendreDetailDonnee(d);
    }

    async function chargerDonnees(forcer) {
        if (!E.trousseau.estOuvert()) return;
        try {
            let liste = await E.donnees.lister();

            // Reprend en silence une transmission interrompue (expéditeur ou administrateur ayant approuvé)
            if (await E.donnees.libererEnAttente(liste, essaisLiberation)) {
                liste = await E.donnees.lister();
                forcer = true;
            }

            const empreinte = liste
                .map((d) =>
                    [
                        d.id,
                        d.statut,
                        d.validation,
                        (d.validations || []).map((v) => v.decision).join(","),
                        (d.destinataires || []).map((x) => x.statut).join(","),
                        (d.signalements || []).length,
                        d.cloture ? d.cloture.le : "",
                    ].join(":"),
                )
                .join("|");
            if (!forcer && empreinte === empreinteDon) return;
            empreinteDon = empreinte;
            donnees = liste;
            rendreListeDonnees();
            // Lien de la cloche (?ouvrir=<id>) : on sélectionne l'échange dès que la liste est déchiffrée
            if (ouvrirApres) {
                const cible = donnees.find((x) => x.id === ouvrirApres);
                if (cible) {
                    ouvrirApres = null;
                    sensDon =
                        cible.sens === "a_valider"
                            ? "a_valider"
                            : cible.sens === "envoye"
                              ? "envoye"
                              : "recu";
                    await afficherDonnee(cible.id);
                    history.replaceState(
                        null,
                        "",
                        location.pathname + "#/echanges",
                    ); // retire ?ouvrir de l'adresse
                    return;
                }
            }
            const courant = donnees.find((x) => x.id === donneeCourante);
            if (courant && $("#don-formulaire").classList.contains("d-none"))
                rendreDetailDonnee(courant);
            else if (!courant) viderDetailDonnee();
        } catch (e) {
            toast("Impossible de charger les échanges : " + e.message, "error");
        }
    }

    /* ---- Formulaire ---- */
    function rendreChampsDon() {
        const type = $("#don-type").value;
        const zone = $("#don-champs");
        zone.textContent = "";

        schemaDe(type).champs.forEach(function (c) {
            const groupe = el("div", "mb-2");
            const lab = el(
                "label",
                "form-label fw-bold mb-1",
                c.libelle + (c.requis ? " *" : ""),
            );
            lab.htmlFor = "dchamp-" + c.cle;
            groupe.appendChild(lab);

            let champ;
            if (c.type === "textarea") {
                champ = el("textarea", "form-control form-control-sm");
                champ.rows = 3;
                champ.maxLength = 5000;
            } else if (c.type === "select") {
                champ = el("select", "form-select form-select-sm");
                champ.appendChild(el("option", "", "— choisir —")).value = "";
                c.options.forEach((o) => {
                    champ.appendChild(el("option", "", o)).value = o;
                });
            } else {
                champ = el("input", "form-control form-control-sm");
                champ.type = c.type;
                if (c.type === "text") champ.maxLength = 300;
            }
            champ.id = "dchamp-" + c.cle;
            champ.dataset.cle = c.cle;
            groupe.appendChild(champ);
            zone.appendChild(groupe);
        });

        // Photo possible seulement pour certains types
        if (photoPrete()) {
            const schema = schemaDe(type);
            $("#don-zone-photo").classList.toggle("d-none", !schema.photo);
            if (schema.photo)
                $("#don-photo-libelle").textContent =
                    schema.photo.libelle + " (facultatif)";
            retirerPhotoDon();
        }

        if (mandatPret()) {
            $("#don-zone-mandat").classList.toggle(
                "d-none",
                !schemaDe(type).mandat,
            );
            retirerMandatDon();
        }
    }

    function viderFormulaireDon() {
        retirerMandatDon();
        retirerPhotoDon();
        $$("#don-champs [data-cle]").forEach((c) => {
            c.value = "";
        });
        $$("#don-agents input:checked").forEach((i) => {
            i.checked = false;
        });
        const listeDon = $("#don-agents");
        if (listeDon)
            listeDon.dispatchEvent(new Event("change", { bubbles: true }));
        const za = $("#don-apercu-envoi");
        if (za) za.textContent = "";
    }

    function fermerFormulaireDon() {
        viderFormulaireDon();
        $("#don-formulaire").classList.add("d-none");
        $("#don-detail").classList.remove("d-none");
    }

    async function ouvrirFormulaireDon() {
        $("#don-detail").classList.add("d-none");
        $("#don-formulaire").classList.remove("d-none");
        rendreChampsDon();

        const apercu = $("#don-apercu-envoi");
        if (apercu) apercu.textContent = "";

        const zone = $("#don-agents");
        zone.textContent = "";
        let annuaire;
        try {
            annuaire = await E.confiance.charger(true); // à jour : un collègue a pu publier sa clé
            majAlerteNav();
        } catch (e) {
            toast("Impossible de charger l'annuaire : " + e.message, "error");
            return;
        }

        Array.from(annuaire.values())
            .filter((a) => a.id !== APP.agent.id)
            .forEach(function (a) {
                const item = el("div", "form-check dn-item");
                item.dataset.recherche = (
                    a.nom +
                    " " +
                    a.organisme +
                    " " +
                    E.nomPays(a) +
                    " " +
                    a.etat
                ).toLowerCase();

                const cb = el("input", "form-check-input");
                cb.type = "checkbox";
                cb.value = a.id;
                cb.id = "dn-" + a.id;
                cb.disabled = !a.cle_chiffrement;
                const lab = nomAvecDrapeau(
                    a,
                    a.nom +
                        " — " +
                        a.organisme +
                        (a.cle_chiffrement ? "" : " · pas encore de clé"),
                    "label",
                    "form-check-label",
                );
                lab.htmlFor = cb.id;
                item.append(cb, lab);
                zone.appendChild(item);
            });
        if (!zone.children.length)
            zone.appendChild(
                el(
                    "p",
                    "text-muted mb-0",
                    "Aucun autre agent dans l’annuaire.",
                ),
            );
    }

    async function ouvrirDonnees() {
        if (!vueDonneesPrete() || !E.trousseau.estOuvert()) return;
        await chargerDonnees(true);
    }

    function brancherDonnees() {
        if (!vueDonneesPrete()) {
            const msg =
                "La vue des données est obsolète : remplacez resources/views/echange/partials/echanges.blade.php par la nouvelle version.";
            console.warn(msg);
            if (window.sedErreur) window.sedErreur(msg);
            return;
        }

        // Listes de types (formulaire et filtre)
        Object.keys(E.donnees.schemas).forEach(function (t) {
            const lib = E.donnees.schemas[t].libelle;
            $("#don-type").appendChild(el("option", "", lib)).value = t;
            $("#don-filtre-type").appendChild(el("option", "", lib)).value = t;
        });
        $("#don-type").addEventListener("change", rendreChampsDon);

        $("#don-sens-recus").addEventListener("click", function () {
            sensDon = "recu";
            rendreListeDonnees();
        });
        $("#don-sens-envoyes").addEventListener("click", function () {
            sensDon = "envoye";
            rendreListeDonnees();
        });
        const btnValider = $("#don-sens-valider");
        if (btnValider)
            btnValider.addEventListener("click", function () {
                sensDon = "a_valider";
                rendreListeDonnees();
            });
        $("#don-filtre-type").addEventListener("change", rendreListeDonnees);
        $("#don-filtre-statut").addEventListener("change", rendreListeDonnees);

        const filtreCloture = $("#don-f-cloture");
        if (filtreCloture)
            filtreCloture.addEventListener("change", rendreListeDonnees);

        // Recherche : effectuée dans le navigateur sur les échanges déchiffrés (jamais envoyée au serveur)
        const champRecherche = $("#don-q");
        if (champRecherche) {
            let delaiRecherche = null;
            champRecherche.addEventListener("input", function () {
                clearTimeout(delaiRecherche);
                delaiRecherche = setTimeout(rendreListeDonnees, 200);
            });
            [
                "#don-f-priorite",
                "#don-f-niveau",
                "#don-f-du",
                "#don-f-au",
            ].forEach(function (sel) {
                const n = $(sel);
                if (n) n.addEventListener("change", rendreListeDonnees);
            });
            const raz = $("#don-q-raz");
            if (raz)
                raz.addEventListener("click", function () {
                    reinitialiserRecherche();
                    rendreListeDonnees();
                });
        }

        $("#btn-actualiser-don").addEventListener("click", function (ev) {
            agir(ev.currentTarget, () => chargerDonnees(true));
        });
        if (photoPrete()) {
            $("#don-photo").addEventListener("change", choisirPhotoDon);
            $("#btn-retirer-photo").addEventListener("click", retirerPhotoDon);
            // Un clic sur la photo l'ouvre en grand dans un nouvel onglet (adresse temporaire, jamais publique)
            $("#don-detail-photo").addEventListener("click", function () {
                if (photoAffichee)
                    window.open(photoAffichee.url, "_blank", "noopener");
            });
            $("#btn-photo-telecharger").addEventListener("click", function () {
                const d = donnees.find((x) => x.id === donneeCourante);
                if (!photoAffichee || !d) return;
                sauverBlob(
                    nomFichierSur(d.objet || "photo") + ".jpg",
                    new Blob([photoAffichee.octets], { type: "image/jpeg" }),
                );
            });
        } else {
            const msg =
                "La vue des données ne gère pas encore les photos : remplacez resources/views/echange/partials/echanges.blade.php par la nouvelle version.";
            console.warn(msg);
            if (window.sedErreur) window.sedErreur(msg);
        }

        if (mandatPret()) {
            $("#don-mandat").addEventListener("change", choisirMandatDon);
            $("#btn-retirer-mandat").addEventListener(
                "click",
                retirerMandatDon,
            );

            // Afficher : onglet ouvert AVANT l'attente, sinon le navigateur bloque la fenêtre
            const bAff = $("#btn-mandat-afficher");
            if (bAff)
                bAff.addEventListener("click", function (ev) {
                    const w = window.open("", "_blank");
                    if (w) w.opener = null;
                    agir(ev.currentTarget, async function () {
                        try {
                            const r = await mandatCourant();
                            const url = URL.createObjectURL(
                                new Blob([r.octets], { type: r.type }),
                            );
                            if (w) w.location.href = url;
                            else window.open(url, "_blank", "noopener");
                            setTimeout(() => URL.revokeObjectURL(url), 120000);
                        } catch (e) {
                            if (w) w.close();
                            throw e;
                        }
                    });
                });

            $("#btn-mandat-telecharger").addEventListener(
                "click",
                function (ev) {
                    agir(ev.currentTarget, async function () {
                        const r = await mandatCourant();
                        let nom = nomFichierSur(r.nom);
                        const ext = EXT_MANDAT[r.type] || "";
                        if (ext && nom.toLowerCase().indexOf(ext) === -1)
                            nom += ext;
                        sauverBlob(nom, new Blob([r.octets], { type: r.type }));
                        toast(
                            "Mandat vérifié, déchiffré et téléchargé.",
                            "success",
                        );
                    });
                },
            );
        }

        $("#btn-nouveau-don").addEventListener("click", ouvrirFormulaireDon);
        $("#btn-annuler-don").addEventListener("click", fermerFormulaireDon);

        $("#don-recherche").addEventListener("input", function (ev) {
            const q = ev.target.value.trim().toLowerCase();
            $$(".dn-item").forEach((i) =>
                i.classList.toggle(
                    "d-none",
                    q && i.dataset.recherche.indexOf(q) === -1,
                ),
            );
        });

        // L'aperçu (validation requise ou non) se met à jour à chaque (dé)sélection d'un destinataire
        ajouterToutCocher("#don-agents");
        $("#don-agents").addEventListener("change", () => majApercuEnvoi());

        $("#btn-envoyer-don").addEventListener("click", function (ev) {
            agir(ev.currentTarget, async function () {
                const valeurs = {};
                $$("#don-champs [data-cle]").forEach((c) => {
                    valeurs[c.dataset.cle] = c.value;
                });
                const ids = $$("#don-agents input:checked").map((i) => i.value);
                if (!ids.length)
                    throw new Error("Sélectionnez au moins un destinataire.");

                const type = $("#don-type").value;
                const rep = await E.donnees.envoyer(
                    type,
                    parseInt($("#don-niveau").value, 10),
                    $("#don-priorite").value,
                    valeurs,
                    ids,
                    schemaDe(type).photo ? photoChoisie : null,
                    schemaDe(type).mandat ? mandatChoisi : null, // 7e argument : le mandat
                );

                toast(
                    rep && rep.validation === "en_attente"
                        ? "Échange chiffré et envoyé : en attente de validation par les administrateurs de votre État."
                        : "Échange chiffré et envoyé.",
                    "success",
                );
                fermerFormulaireDon();
                sensDon = "envoye";
                await chargerDonnees(true);
            });
        });
    }

    /* ------------------------------------------------------------------ */
    /*  ADMINISTRATION (agents, organismes, audit)                         */
    /* ------------------------------------------------------------------ */
    const LIBELLES_AUDIT = {
        "page.ouverte": "Ouverture de la page",
        "cle.enregistree": "Clé publique enregistrée",
        "conversation.creee": "Conversation créée",
        "conversation.membres_ajoutes": "Participants ajoutés",
        "conversation.membre_retire": "Participant retiré",
        "conversation.quittee": "Conversation quittée",
        "message.envoye": "Message envoyé",
        "document.depose": "Document déposé",
        "document.telecharge": "Document téléchargé",
        "document.validation_approuve": "Envoi de document validé",
        "document.validation_refuse": "Envoi de document refusé",
        "document.liberee": "Document transmis à un autre État",
        "document.annulee": "Document annulé",
        "donnees.envoyees": "Données envoyées",
        "donnees.lu": "Données lues",
        "donnees.traite": "Données traitées",
        "donnees.rejete": "Données rejetées",
        "donnees.validation_approuve": "Envoi validé",
        "donnees.validation_refuse": "Envoi refusé",
        "donnees.liberee": "Échange transmis à un autre État",
        "donnees.annulee": "Échange annulé",
        "admin.agent.cree": "Agent créé",
        "admin.agent.modifie": "Agent modifié",
        "admin.cle.revoquee": "Clé révoquée",
        "admin.organisme.cree": "Organisme créé",
        "admin.organisme.modifie": "Organisme modifié",
        "admin.organisme.supprime": "Organisme supprimé",
        "donnees.signalement": "Signalement sur une recherche",
        "donnees.cloture": "Recherche clôturée",
        "donnees.export": "Export PDF d'un échange",
        "donnees.export_refuse": "Export refusé (Secret)",
    };

    let admAgents = [];
    let admEdition = null; // id de l'agent en cours de modification (null = création)
    let admOrgListe = { etats: [], organismes: [] };
    let admOrgEdition = null; // id de l'organisme en cours de modification
    let admOnglet = "agents";

    function vueAdminPrete() {
        return !!(
            $("#adm-onglets") &&
            $("#table-adm-agents") &&
            $("#table-adm-organismes") &&
            $("#table-adm-audit")
        );
    }

    function ligneVide(tbody, colonnes, message) {
        const tr = el("tr");
        const td = el("td", "text-center text-muted py-4", message);
        td.colSpan = colonnes;
        tr.appendChild(td);
        tbody.appendChild(tr);
    }

    function boutonAction(libelle, icone, classe, action) {
        const b = el("button", "btn btn-sm " + classe + " me-1");
        b.type = "button";
        b.appendChild(el("i", "fas " + icone + " me-1"));
        b.appendChild(document.createTextNode(libelle));
        b.addEventListener("click", function (ev) {
            agir(ev.currentTarget, action);
        });
        return b;
    }

    function afficherOngletAdmin(nom) {
        admOnglet = nom;
        $$("#adm-onglets .nav-link").forEach((b) =>
            b.classList.toggle("active", b.dataset.adm === nom),
        );
        ["agents", "organismes", "audit"].forEach((n) =>
            $("#adm-" + n).classList.toggle("d-none", n !== nom),
        );
        if (nom === "agents") chargerAdminAgents();
        if (nom === "organismes") chargerAdminOrganismes();
        if (nom === "audit") chargerAdminAudit();
    }

    function ouvrirAdmin() {
        if (!vueAdminPrete()) return;
        afficherOngletAdmin(admOnglet);
    }

    /* ---- Agents ---- */
    async function chargerAdminAgents() {
        try {
            admAgents = await E.api.adminAgents();
            rendreAdminAgents();
        } catch (e) {
            toast("Impossible de charger les agents : " + e.message, "error");
        }
    }

    function rendreAdminAgents() {
        const tbody = $("#table-adm-agents tbody");
        tbody.textContent = "";
        const q = $("#adm-recherche-agent").value.trim().toLowerCase();
        const lignes = admAgents.filter(
            (a) =>
                !q ||
                (
                    a.nom +
                    " " +
                    (a.email || "") +
                    " " +
                    (a.fonction || "") +
                    " " +
                    a.organisme.sigle
                )
                    .toLowerCase()
                    .indexOf(q) !== -1,
        );

        if (!lignes.length) {
            ligneVide(tbody, 7, "Aucun agent.");
            return;
        }

        lignes.forEach(function (a) {
            const moi = a.id === APP.agent.id;
            const tr = el("tr", a.actif ? "" : "inactif");

            const tdNom = el("td");
            tdNom.appendChild(el("strong", "", a.nom));
            if (moi)
                tdNom.appendChild(
                    el("span", "badge bg-info text-dark ms-2", "moi"),
                );
            tdNom.appendChild(el("div", "small text-muted", a.email || ""));
            if (a.fonction) tdNom.appendChild(el("div", "small", a.fonction));
            tr.appendChild(tdNom);

            tr.appendChild(
                el("td", "", a.organisme.sigle + " (" + a.organisme.etat + ")"),
            );

            const tdHab = el("td");
            tdHab.appendChild(
                el(
                    "span",
                    "sed-niveau n" + a.habilitation,
                    a.habilitation + " · " + (NIVEAUX[a.habilitation] || ""),
                ),
            );
            tr.appendChild(tdHab);

            const tdDroits = el("td");
            if (a.est_admin)
                tdDroits.appendChild(el("span", "sed-droit", "Admin"));
            else tdDroits.appendChild(document.createTextNode("—"));
            tr.appendChild(tdDroits);

            const tdSt = el("td");
            tdSt.appendChild(
                el(
                    "span",
                    "badge " + (a.actif ? "bg-success" : "bg-danger"),
                    a.actif ? "Actif" : "Désactivé",
                ),
            );
            tr.appendChild(tdSt);

            const tdCle = el("td");
            const ic = el(
                "i",
                a.a_cle
                    ? "fas fa-key text-success"
                    : "fas fa-circle-xmark text-muted",
            );
            ic.title = a.a_cle
                ? "Clé publiée" +
                  (a.cle_depuis
                      ? " le " +
                        new Date(a.cle_depuis).toLocaleDateString("fr-FR")
                      : "")
                : "Pas encore de clé (trousseau non créé ou clé révoquée)";
            tdCle.appendChild(ic);
            tr.appendChild(tdCle);

            const tdAct = el("td", "text-nowrap text-end");
            tdAct.appendChild(
                boutonAction(
                    "Modifier",
                    "fa-pen",
                    "btn-outline-info",
                    async function () {
                        await ouvrirFormAgent(a);
                    },
                ),
            );

            const bTog = boutonAction(
                a.actif ? "Désactiver" : "Activer",
                a.actif ? "fa-user-slash" : "fa-user-check",
                a.actif ? "btn-outline-warning" : "btn-outline-success",
                async function () {
                    if (
                        a.actif &&
                        !confirm(
                            "Désactiver " +
                                a.nom +
                                " ? Il ne pourra plus se connecter au module d'échanges.",
                        )
                    )
                        return;
                    await E.api.adminModifierAgent(a.id, { actif: !a.actif });
                    toast(
                        a.actif ? "Agent désactivé." : "Agent activé.",
                        "success",
                    );
                    await chargerAdminAgents();
                },
            );
            if (moi) {
                bTog.disabled = true;
                bTog.title =
                    "Vous ne pouvez pas désactiver votre propre compte";
            }
            tdAct.appendChild(bTog);

            if (a.a_cle) {
                tdAct.appendChild(
                    boutonAction(
                        "Révoquer la clé",
                        "fa-ban",
                        "btn-outline-danger",
                        async function () {
                            if (
                                !confirm(
                                    "Révoquer la clé de " +
                                        a.nom +
                                        " ?\n\nPlus personne ne pourra lui écrire tant qu'il n'aura pas créé un nouveau trousseau. " +
                                        "Ses anciens messages resteront lisibles seulement avec l'ancien trousseau.",
                                )
                            )
                                return;
                            await E.api.adminRevoquerCle(a.id);
                            toast("Clé révoquée.", "success");
                            await chargerAdminAgents();
                        },
                    ),
                );
            }
            tr.appendChild(tdAct);
            tbody.appendChild(tr);
        });
    }

    async function ouvrirFormAgent(agent) {
        admEdition = agent ? agent.id : null;
        $("#adm-form-agent").classList.remove("d-none");
        $("#adm-form-agent-titre").textContent = agent
            ? "Modifier " + agent.nom
            : "Nouvel agent";
        $("#adm-groupe-user").classList.toggle("d-none", !!agent);

        try {
            admOrgListe = await E.api.adminOrganismes();

            const selOrg = $("#adm-organisme");
            selOrg.textContent = "";
            selOrg.appendChild(el("option", "", "— choisir —")).value = "";
            admOrgListe.organismes.forEach((o) => {
                selOrg.appendChild(
                    el("option", "", o.sigle + " (" + o.etat + ")"),
                ).value = o.id;
            });

            if (!agent) {
                const users = await E.api.adminUtilisateurs();
                const selUser = $("#adm-user");
                selUser.textContent = "";
                if (!users.length) {
                    const o = el(
                        "option",
                        "",
                        "Aucun compte disponible (tous sont déjà agents)",
                    );
                    o.value = "";
                    selUser.appendChild(o);
                } else {
                    selUser.appendChild(
                        el("option", "", "— choisir un compte —"),
                    ).value = "";
                    users.forEach((u) => {
                        selUser.appendChild(
                            el("option", "", u.nom + " — " + u.email),
                        ).value = u.id;
                    });
                }
            }
        } catch (e) {
            toast(
                "Impossible de préparer le formulaire : " + e.message,
                "error",
            );
            return;
        }

        $("#adm-organisme").value = agent ? agent.organisme.id : "";
        $("#adm-habilitation").value = String(agent ? agent.habilitation : 2);
        $("#adm-fonction").value =
            agent && agent.fonction ? agent.fonction : "";
        $("#adm-est-admin").checked = !!(agent && agent.est_admin);
        if (!agent) $("#adm-user").value = "";
    }

    function fermerFormAgent() {
        admEdition = null;
        $("#adm-form-agent").classList.add("d-none");
    }

    /* ---- Organismes ---- */
    async function chargerAdminOrganismes() {
        try {
            admOrgListe = await E.api.adminOrganismes();
            rendreAdminOrganismes();
        } catch (e) {
            toast(
                "Impossible de charger les organismes : " + e.message,
                "error",
            );
        }
    }

    function rendreAdminOrganismes() {
        const tbody = $("#table-adm-organismes tbody");
        tbody.textContent = "";
        if (!admOrgListe.organismes.length) {
            ligneVide(tbody, 5, "Aucun organisme.");
            return;
        }

        admOrgListe.organismes.forEach(function (o) {
            const tr = el("tr");
            tr.appendChild(el("td", "", o.etat));
            tr.appendChild(el("td", "", o.sigle));
            tr.appendChild(el("td", "", o.nom));
            tr.appendChild(el("td", "", String(o.nb_agents)));

            const tdAct = el("td", "text-nowrap text-end");
            tdAct.appendChild(
                boutonAction(
                    "Modifier",
                    "fa-pen",
                    "btn-outline-info",
                    async function () {
                        ouvrirFormOrganisme(o);
                    },
                ),
            );
            const bSup = boutonAction(
                "Supprimer",
                "fa-trash",
                "btn-outline-danger",
                async function () {
                    if (!confirm("Supprimer l'organisme " + o.sigle + " ?"))
                        return;
                    await E.api.adminSupprimerOrganisme(o.id);
                    toast("Organisme supprimé.", "success");
                    await chargerAdminOrganismes();
                },
            );
            if (o.nb_agents > 0) {
                bSup.disabled = true;
                bSup.title = "Des agents sont rattachés : déplacez-les d'abord";
            }
            tdAct.appendChild(bSup);
            tr.appendChild(tdAct);
            tbody.appendChild(tr);
        });
    }

    function ouvrirFormOrganisme(org) {
        admOrgEdition = org ? org.id : null;
        $("#adm-form-org").classList.remove("d-none");
        $("#adm-form-org-titre").textContent = org
            ? "Modifier " + org.sigle
            : "Nouvel organisme";

        const sel = $("#adm-org-etat");
        sel.textContent = "";
        admOrgListe.etats.forEach((e) => {
            sel.appendChild(el("option", "", e.code + " — " + e.nom)).value =
                e.id;
        });
        sel.value = org
            ? org.etat_id
            : admOrgListe.etats[0]
              ? admOrgListe.etats[0].id
              : "";
        sel.disabled = !!org; // un organisme ne change pas de pays
        $("#adm-org-sigle").value = org ? org.sigle : "";
        $("#adm-org-nom").value = org ? org.nom : "";
    }

    function fermerFormOrganisme() {
        admOrgEdition = null;
        $("#adm-form-org").classList.add("d-none");
    }

    /* ---- Audit ---- */
    async function chargerAdminAudit() {
        const tbody = $("#table-adm-audit tbody");
        try {
            const entrees = await E.api.adminAudit(
                $("#adm-filtre-audit").value.trim(),
            );
            tbody.textContent = "";
            if (!entrees.length) {
                ligneVide(tbody, 5, "Aucune entrée.");
                return;
            }

            entrees.forEach(function (j) {
                const tr = el("tr");
                tr.appendChild(
                    el(
                        "td",
                        "small text-nowrap",
                        new Date(j.created_at).toLocaleString("fr-FR"),
                    ),
                );
                tr.appendChild(el("td", "", j.agent ? j.agent.nom : "—"));

                const tdAction = el("td");
                tdAction.appendChild(
                    document.createTextNode(
                        LIBELLES_AUDIT[j.action] || j.action,
                    ),
                );
                tdAction.appendChild(el("div", "small text-muted", j.action));
                tr.appendChild(tdAction);

                tr.appendChild(
                    el(
                        "td",
                        "small",
                        j.cible_type
                            ? j.cible_type +
                                  (j.cible_id
                                      ? " · " + String(j.cible_id).slice(0, 8)
                                      : "")
                            : "—",
                    ),
                );
                tr.appendChild(el("td", "small", j.ip || "—"));
                tbody.appendChild(tr);
            });
        } catch (e) {
            toast(
                "Impossible de charger le journal d'audit : " + e.message,
                "error",
            );
        }
    }

    function brancherAdmin() {
        if (!vueAdminPrete()) {
            // Page d'un administrateur avec l'ancienne vue provisoire : on le signale
            if (APP.admin && $("#vue-admin")) {
                const msg =
                    "La vue d'administration est obsolète : remplacez resources/views/echange/partials/admin.blade.php par la nouvelle version.";
                console.warn(msg);
                if (window.sedErreur) window.sedErreur(msg);
            }
            return;
        }

        $$("#adm-onglets .nav-link").forEach((b) =>
            b.addEventListener("click", function () {
                afficherOngletAdmin(b.dataset.adm);
            }),
        );

        // Agents
        $("#btn-adm-nouvel-agent").addEventListener("click", function (ev) {
            agir(ev.currentTarget, () => ouvrirFormAgent(null));
        });
        $("#btn-adm-annuler-agent").addEventListener("click", fermerFormAgent);
        $("#btn-adm-actualiser-agents").addEventListener(
            "click",
            function (ev) {
                agir(ev.currentTarget, chargerAdminAgents);
            },
        );
        $("#adm-recherche-agent").addEventListener("input", rendreAdminAgents);
        $("#btn-adm-enregistrer-agent").addEventListener(
            "click",
            function (ev) {
                agir(ev.currentTarget, async function () {
                    const donnees = {
                        organisme_id: $("#adm-organisme").value,
                        habilitation: parseInt(
                            $("#adm-habilitation").value,
                            10,
                        ),
                        fonction: $("#adm-fonction").value.trim() || null,
                        est_admin: $("#adm-est-admin").checked,
                    };
                    if (!donnees.organisme_id)
                        throw new Error("Choisissez un organisme.");

                    if (admEdition) {
                        await E.api.adminModifierAgent(admEdition, donnees);
                        toast("Agent modifié.", "success");
                    } else {
                        donnees.user_id = $("#adm-user").value;
                        if (!donnees.user_id)
                            throw new Error(
                                "Choisissez un compte utilisateur.",
                            );
                        await E.api.adminCreerAgent(donnees);
                        toast(
                            "Agent créé. Il doit se connecter une fois pour créer son trousseau.",
                            "success",
                        );
                    }
                    fermerFormAgent();
                    await chargerAdminAgents();
                });
            },
        );

        // Organismes
        $("#btn-adm-nouvel-org").addEventListener("click", function () {
            ouvrirFormOrganisme(null);
        });
        $("#btn-adm-annuler-org").addEventListener(
            "click",
            fermerFormOrganisme,
        );
        $("#btn-adm-actualiser-org").addEventListener("click", function (ev) {
            agir(ev.currentTarget, chargerAdminOrganismes);
        });
        $("#btn-adm-enregistrer-org").addEventListener("click", function (ev) {
            agir(ev.currentTarget, async function () {
                const sigle = $("#adm-org-sigle").value.trim();
                const nom = $("#adm-org-nom").value.trim();
                if (!sigle || !nom)
                    throw new Error("Le sigle et le nom sont obligatoires.");

                if (admOrgEdition) {
                    await E.api.adminModifierOrganisme(admOrgEdition, {
                        sigle: sigle,
                        nom: nom,
                    });
                    toast("Organisme modifié.", "success");
                } else {
                    await E.api.adminCreerOrganisme({
                        etat_id: $("#adm-org-etat").value,
                        sigle: sigle,
                        nom: nom,
                    });
                    toast("Organisme créé.", "success");
                }
                fermerFormOrganisme();
                await chargerAdminOrganismes();
            });
        });

        // Audit (filtre avec un léger délai pour ne pas interroger à chaque frappe)
        let delaiAudit = null;
        $("#adm-filtre-audit").addEventListener("input", function () {
            clearTimeout(delaiAudit);
            delaiAudit = setTimeout(chargerAdminAudit, 400);
        });
        $("#btn-adm-actualiser-audit").addEventListener("click", function (ev) {
            agir(ev.currentTarget, chargerAdminAudit);
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Résumé déchiffré pour la cloche de la barre de navigation          */
    /* ------------------------------------------------------------------ */
    let cacheCloche = null; // promesse de la liste déchiffrée, gardée 30 s

    async function listePourCloche() {
        if (donnees.length) return donnees;
        if (!cacheCloche) {
            cacheCloche = E.donnees.lister();
            setTimeout(function () {
                cacheCloche = null;
            }, 30000);
        }
        return cacheCloche;
    }

    window.sedResumeEchange = async function (echangeId, signalementId) {
        if (!E.trousseau.estOuvert()) return null;
        const d = (await listePourCloche()).find((x) => x.id === echangeId);
        if (!d || d.erreur) return null;

        const sc = schemaDe(d.type);
        // Valeur du premier champ dont la clé ou le libellé correspond
        const champ = function (re) {
            const c = sc.champs.find(
                (c) =>
                    re.test(normaliser(c.cle)) ||
                    re.test(normaliser(c.libelle)),
            );
            return c && d.champs[c.cle] ? String(d.champs[c.cle]) : "";
        };

        let cible;
        if (d.type === "vehicule") {
            cible = champ(/immatriculation|plaque/);
        } else {
            // NOM Prénom(s) ; si un champ « nom complet » existe, il est utilisé tel quel
            const complet = champ(/nom complet/);
            cible =
                complet ||
                [champ(/^nom/), champ(/prenom/)].filter(Boolean).join(" ");
        }
        cible = cible || d.objet || "";
        const sig = (d.signalements || []).find((s) => s.id === signalementId);

        return {
            cible: cible,
            motif: champ(/motif/),
            texte: sig && !sig.erreur ? sig.texte : "",
        };
    };

    /* ------------------------------------------------------------------ */
    /*  Synchronisation périodique (en attendant un canal temps réel)      */
    /* ------------------------------------------------------------------ */
    function demarrerSync() {
        setInterval(function () {
            if (document.hidden || occupe || !courante) return;
            if (vueDemandee() !== "conversations" || !E.trousseau.estOuvert())
                return;
            chargerMessages(false).catch(function () {
                /* silencieux */
            });
        }, INTERVALLE_SYNC_MS);

        // Données : rafraîchissement de la liste ouverte, et pastille des nouveautés (même trousseau fermé)
        setInterval(function () {
            if (document.hidden) return;
            if (
                vueDemandee() === "echanges" &&
                vueDonneesPrete() &&
                E.trousseau.estOuvert()
            ) {
                chargerDonnees(false).catch(function () {});
            }
            majBadgeDonnees().catch(function () {});
            majNotifications().catch(function () {});
        }, 15000);
    }

    /* ------------------------------------------------------------------ */
    /*  Initialisation                                                     */
    /* ------------------------------------------------------------------ */
    async function init() {
        await E.ready;

        brancherTrousseau();
        brancherConversations();
        brancherParticipants();
        brancherDocuments();
        brancherDonnees();
        brancherAdmin();

        // Verrouillage / déverrouillage : on n'affiche jamais de clair trousseau fermé
        document.addEventListener("trousseau:etat", function (ev) {
            rendreTrousseau();
            if (!ev.detail.ouvert) {
                cacheCloche = null;
                dernierIdAffiche = null;
                $("#msg-texte").value = "";
                if (vueDocumentsPrete()) {
                    documentsListe = [];
                    reinitialiserFiltresDocuments();
                    $("#table-documents tbody").textContent = "";
                    $("#doc-agents").textContent = "";
                    const apercuDoc = $("#doc-apercu-envoi");
                    if (apercuDoc) apercuDoc.textContent = "";
                }
                if (vueDonneesPrete()) {
                    donnees = [];
                    donneeCourante = null;
                    empreinteDon = "";
                    reinitialiserRecherche(); // la saisie peut contenir un nom ou une plaque : on l'efface aussi
                    $("#table-donnees tbody").textContent = "";
                    viderDetailDonnee(); // efface aussi la photo affichée et le bloc de validation
                    viderFormulaireDon(); // efface aussi l'aperçu de la photo choisie et celui de l'envoi
                    $("#don-champs").textContent = "";
                    $("#don-agents").textContent = "";
                    $("#don-formulaire").classList.add("d-none");
                    $("#don-detail").classList.remove("d-none");
                }
                if (courante)
                    viderMessages(
                        "Trousseau verrouillé : déverrouillez-le pour lire les messages.",
                    );
            } else {
                window.dispatchEvent(new Event("sed:trousseau-ouvert"));
                if (courante)
                    chargerMessages(true).catch(function (e) {
                        toast(e.message, "error");
                    });
                if (vueDemandee() === "documents") ouvrirDocuments();
                if (vueDemandee() === "echanges") ouvrirDonnees();
            }
        });

        rendreTrousseau();
        window.addEventListener("hashchange", afficherVue);
        afficherVue();
        window.__sedAppPret = true; // l'interface est démarrée

        await chargerConversations();
        majBadgeDonnees().catch(function () {});
        majBadgeDocuments().catch(function () {});
        demarrerSync();
    }

    function demarrer() {
        init().catch(function (e) {
            console.error(e);
            if (window.sedErreur)
                window.sedErreur("Erreur d'initialisation : " + e.message);
        });
    }

    if (document.readyState === "loading")
        document.addEventListener("DOMContentLoaded", demarrer);
    else demarrer();
})();
