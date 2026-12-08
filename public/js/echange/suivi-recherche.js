/*!
 * suivi-recherche.js : SED
 * Interface de suivi des personnes et véhicules recherchés :
 *  - le destinataire donne suite (information / retrouvé) ;
 *  - l'émetteur (ou un administrateur de l'État émetteur) clôture la recherche.
 *
 * Dépend de : window.Echange (echange.js).
 * Tous les textes sont insérés avec textContent (jamais innerHTML).
 *
 * Usage, là où vous affichez le détail d'un échange :
 *   SuiviRecherche.rendre(d, document.getElementById("don-detail-signalements"), {
 *       onChange: function () { recharger(d.id); }   // recharge la liste puis réaffiche l'échange
 *   });
 */
(function (global) {
    "use strict";

    const NATURES = {
        information: "Information / localisation",
        retrouve: "Retrouvé(e)",
    };
    const MOTIFS = {
        retrouve: "Retrouvé(e)",
        sans_objet: "Sans objet (recherche abandonnée)",
    };

    function h(tag, attrs, enfants) {
        const n = document.createElement(tag);
        Object.keys(attrs || {}).forEach(function (k) {
            if (k === "text") n.textContent = attrs[k];
            else if (k === "class") n.className = attrs[k];
            else n.setAttribute(k, attrs[k]);
        });
        (enfants || []).forEach(function (c) {
            if (c) n.appendChild(c);
        });
        return n;
    }

    const quand = (v) => (v ? new Date(v).toLocaleString("fr-FR") : "");

    function badgeSignature(ok) {
        if (ok === true)
            return h("span", {
                class: "badge bg-success ms-1",
                text: "Signature vérifiée",
            });
        if (ok === false)
            return h("span", {
                class: "badge bg-danger ms-1",
                text: "Signature invalide",
            });
        return h("span", {
            class: "badge bg-secondary ms-1",
            text: "Non vérifiée",
        });
    }

    function selectDe(options) {
        const s = h("select", { class: "form-select form-select-sm mb-2" });
        Object.keys(options).forEach(function (k) {
            const o = h("option", { value: k, text: options[k] });
            s.appendChild(o);
        });
        return s;
    }

    /** Lance une action, affiche l'erreur dans la zone, et recharge en cas de succès. */
    async function executer(bouton, zoneErreur, action, onChange) {
        zoneErreur.textContent = "";
        zoneErreur.classList.add("d-none");
        bouton.disabled = true;
        try {
            await action();
            if (onChange) await onChange();
        } catch (e) {
            zoneErreur.textContent = e.message || "Erreur inattendue.";
            zoneErreur.classList.remove("d-none");
            bouton.disabled = false;
        }
    }

    function blocSignalements(d) {
        const liste = h("div", { class: "mb-2" });
        if (!d.signalements.length) {
            liste.appendChild(
                h("div", {
                    class: "small text-muted",
                    text: "Aucun signalement pour l'instant.",
                }),
            );
            return liste;
        }
        d.signalements.forEach(function (s) {
            const carte = h("div", { class: "border rounded p-2 mb-2" });
            const tete = h("div", { class: "small mb-1" }, [
                h("span", {
                    class:
                        "badge " +
                        (s.nature === "retrouve"
                            ? "bg-success"
                            : "bg-info text-dark"),
                    text: NATURES[s.nature] || s.nature,
                }),
                h("span", {
                    class: "ms-2 text-muted",
                    text:
                        ((s.agent && s.agent.nom) || "Agent") +
                        " · " +
                        quand(s.date),
                }),
                badgeSignature(s.signatureOk),
            ]);
            carte.appendChild(tete);
            carte.appendChild(
                s.erreur
                    ? h("div", { class: "text-warning small", text: s.erreur })
                    : h("div", {
                          class: "text-break",
                          style: "white-space:pre-wrap",
                          text: s.texte,
                      }),
            );
            liste.appendChild(carte);
        });
        return liste;
    }

    function blocCloture(d) {
        const c = d.cloture;
        const carte = h("div", { class: "alert alert-secondary py-2 mb-2" });
        carte.appendChild(
            h("div", { class: "fw-bold" }, [
                h("i", { class: "fas fa-lock me-1" }),
                h("span", {
                    text:
                        "Recherche clôturée : " + (MOTIFS[c.motif] || c.motif),
                }),
                badgeSignature(c.signatureOk),
            ]),
        );
        carte.appendChild(
            h("div", {
                class: "small",
                text:
                    "Par " +
                    ((c.par && c.par.nom) || "l'État émetteur") +
                    " · " +
                    quand(c.le),
            }),
        );
        if (c.note)
            carte.appendChild(
                h("div", {
                    class: "small mt-1 text-break",
                    style: "white-space:pre-wrap",
                    text: c.note,
                }),
            );
        return carte;
    }

    function formSignalement(d, onChange) {
        const nature = selectDe(NATURES);
        const texte = h("textarea", {
            class: "form-control form-control-sm mb-2",
            rows: "3",
            maxlength: "2000",
            placeholder: "Ce que vous savez : lieu, date, circonstances…",
        });
        const erreur = h("div", {
            class: "alert alert-danger py-1 small d-none",
        });
        const btn = h(
            "button",
            { type: "button", class: "btn btn-sm btn-warning" },
            [
                h("i", { class: "fas fa-flag me-1" }),
                h("span", { text: "Signaler à l'État émetteur" }),
            ],
        );
        btn.addEventListener("click", function () {
            executer(
                btn,
                erreur,
                () => global.Echange.signaler(d, nature.value, texte.value),
                onChange,
            );
        });
        return h("div", { class: "mt-2" }, [
            h("div", { class: "fw-bold small mb-1", text: "Donner suite" }),
            nature,
            texte,
            erreur,
            btn,
            h("div", {
                class: "small text-muted mt-1",
                text: "Chiffré de bout en bout : lisible seulement par l'expéditeur, les administrateurs de son État et vous.",
            }),
        ]);
    }

    function formCloture(d, onChange) {
        const motif = selectDe(MOTIFS);
        const note = h("textarea", {
            class: "form-control form-control-sm mb-2",
            rows: "2",
            maxlength: "2000",
            placeholder: "Note de clôture (facultatif)",
        });
        const erreur = h("div", {
            class: "alert alert-danger py-1 small d-none",
        });
        const btn = h(
            "button",
            { type: "button", class: "btn btn-sm btn-danger" },
            [
                h("i", { class: "fas fa-lock me-1" }),
                h("span", { text: "Clôturer la recherche" }),
            ],
        );
        btn.addEventListener("click", function () {
            if (
                !global.confirm(
                    "Clôturer cette recherche ? Les pièces jointes ne seront plus diffusées aux destinataires.",
                )
            )
                return;
            executer(
                btn,
                erreur,
                () => global.Echange.cloturer(d, motif.value, note.value),
                onChange,
            );
        });
        return h("div", { class: "mt-3 pt-2 border-top" }, [
            h("div", {
                class: "fw-bold small mb-1",
                text: "Clôturer (État émetteur)",
            }),
            motif,
            note,
            erreur,
            btn,
        ]);
    }

    /**
     * @param {object} d      échange renvoyé par Echange.donnees.lister()
     * @param {Element} zone  conteneur (#don-detail-signalements)
     * @param {{onChange?:Function}} [options]
     */
    function rendre(d, zone, options) {
        if (!zone) return;
        const onChange = options && options.onChange;
        zone.replaceChildren();

        const recherche = global.Echange.typesRecherche.indexOf(d.type) !== -1;
        const transmis =
            d.validation === "non_requise" || d.validation === "liberee";
        if (!recherche || !transmis || d.erreur) {
            zone.classList.add("d-none");
            return;
        }
        zone.classList.remove("d-none");

        zone.appendChild(
            h("div", { class: "fw-bold mb-2", text: "Suivi de la recherche" }),
        );
        zone.appendChild(blocSignalements(d));

        if (d.cloture) {
            zone.appendChild(blocCloture(d));
            return;
        }

        // Le serveur reste juge : ici on n'affiche que ce qui a une chance d'être accepté
        if (d.sens === "recu") zone.appendChild(formSignalement(d, onChange));
        if (d.sens === "envoye" || d.sens === "a_valider")
            zone.appendChild(formCloture(d, onChange));
    }

    global.SuiviRecherche = { rendre: rendre };
})(window);
