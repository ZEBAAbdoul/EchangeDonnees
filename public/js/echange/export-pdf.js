/*!
 * export-pdf.js : SED, export PDF d'un échange de données (jamais pour la classification Secret).
 * Dépend de : window.APP, window.Echange (echange.js) et window.jspdf (js/echange/jspdf.umd.min.js).
 * Expose : window.SedExport
 *
 * Le PDF est fabriqué dans le navigateur : le contenu déchiffré n'est envoyé à aucun serveur.
 * Seule une trace d'audit (qui a exporté quoi, quand) est envoyée AVANT la création du fichier.
 */
(function (global) {
    "use strict";

    const E = global.Echange;
    const APP = global.APP;
    if (!E || !APP) return;

    const NIVEAU_MAX_EXPORT = 3; // 3 = Confidentiel. Le niveau 4 (Secret) ne s'exporte jamais.
    const NIVEAUX = {
        1: "PUBLIC",
        2: "RESTREINT",
        3: "CONFIDENTIEL",
        4: "SECRET",
    };
    const FOND_NIVEAU = {
        1: [30, 136, 229],
        2: [15, 157, 88],
        3: [255, 179, 0],
    };
    const TEXTE_NIVEAU = {
        1: [255, 255, 255],
        2: [255, 255, 255],
        3: [26, 26, 26],
    };
    const COULEUR_TYPE = {
        personne: [217, 48, 37],
        vehicule: [239, 108, 0],
        alerte: [255, 179, 0],
        incident: [142, 36, 170],
        demande: [30, 136, 229],
    };
    const PRIORITES = {
        normale: "Normale",
        haute: "Haute",
        urgente: "Urgente",
    };

    const URL_LOGO = APP.logoUrl || "/storage/logos/aes-logo.png";
    let logoCache; // undefined = pas encore essayé, null = indisponible

    /** Charge le logo une seule fois (PNG ou JPEG). Renvoie { octets, format } ou null. */
    async function chargerLogo() {
        if (logoCache !== undefined) return logoCache;
        try {
            const rep = await fetch(URL_LOGO, { credentials: "same-origin" });
            if (!rep.ok) throw new Error("HTTP " + rep.status);
            const o = new Uint8Array(await rep.arrayBuffer());
            const png =
                o.length > 8 &&
                o[0] === 0x89 &&
                o[1] === 0x50 &&
                o[2] === 0x4e &&
                o[3] === 0x47;
            const jpeg =
                o.length > 3 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff;
            logoCache =
                png || jpeg
                    ? { octets: o, format: png ? "PNG" : "JPEG" }
                    : null;
        } catch (e) {
            logoCache = null;
        }
        return logoCache;
    }

    /** Texte compatible avec Helvetica (Latin-1) : les autres caractères deviennent « ? ». */
    function propre(t) {
        return String(t === null || t === undefined ? "" : t)
            .replace(/[\u2000-\u200B\u202F\u205F\t]/g, " ")
            .replace(/[\u2018\u2019\u02BC]/g, "'")
            .replace(/[\u201C\u201D]/g, '"')
            .replace(/\r\n?/g, "\n")
            .replace(
                /[^\n\x20-\x7E\u00A0-\u00FF\u0152\u0153\u20AC\u2013\u2014\u2026]/g,
                "?",
            );
    }

    function formater(champ, valeur) {
        if (champ.type === "datetime-local" && !isNaN(new Date(valeur)))
            return new Date(valeur).toLocaleString("fr-FR");
        if (champ.type === "date" && !isNaN(new Date(valeur)))
            return new Date(valeur + "T00:00:00").toLocaleDateString("fr-FR");
        return valeur;
    }

    /** Titre de la fiche : « objet » s'il existe, sinon calculé à partir des champs du type. */
    function titreDe(d) {
        if (d.objet) return d.objet;
        const c = d.champs || {};
        const parties =
            {
                personne: [c.nom, c.prenoms],
                vehicule: [c.immatriculation, c.marque, c.modele],
                alerte: [c.gravite, c.lieu],
                incident: [c.lieu],
                demande: [c.details ? String(c.details).slice(0, 80) : ""],
            }[d.type] || [];
        const t = parties.filter(Boolean).join(" ");
        return t || (E.donnees.schemas[d.type] || {}).libelle || "Échange";
    }

    /** Raison pour laquelle l'export est interdit, ou null s'il est permis. */
    function motifRefus(d) {
        if (!d || d.erreur) return "Échange illisible.";
        if (d.sens !== "recu")
            return "Seul un destinataire peut exporter cet échange (pas l'émetteur).";
        if (Number(d.niveau) > NIVEAU_MAX_EXPORT)
            return "Les échanges classés Secret ne s'exportent pas.";
        if (d.validation !== "non_requise" && d.validation !== "liberee")
            return "Cet échange n'est pas encore transmis : export impossible.";
        if (d.signatureValide !== true)
            return "Signature de l'expéditeur non vérifiée.";
        if (d.verification && !d.verification.complet)
            return "Approbations de l'État émetteur incomplètes ou invalides.";
        if (d.cloture)
            return "Recherche clôturée : elle n'est plus d'actualité.";
        if (!global.jspdf || !global.jspdf.jsPDF)
            return "Bibliothèque PDF non chargée (js/echange/jspdf.umd.min.js).";
        return null;
    }

    async function exporter(d) {
        const refus = motifRefus(d);
        if (refus) throw new Error(refus);
        await E.ready;
        if (typeof E.api.exporterDonnees !== "function")
            throw new Error(
                "echange.js n'est pas à jour : ajoutez exporterDonnees dans l'objet api.",
            );

        // Audit AVANT la création du fichier : sans trace côté serveur, pas d'export.
        await E.api.exporterDonnees(d.id);

        let photo = null;
        if (d.a_photo) {
            try {
                photo = (await E.donnees.ouvrirPhoto(d)).octets;
            } catch (e) {
                photo = null;
            }
        }

        let logo = await chargerLogo();

        const { jsPDF } = global.jspdf;
        const doc = new jsPDF({ unit: "mm", format: "a4" });
        const L = 15,
            R = 195,
            W = R - L,
            BAS = 280;

        const niveau = Number(d.niveau);
        const fond = FOND_NIVEAU[niveau] || [84, 110, 122];
        const texteNiv = TEXTE_NIVEAU[niveau] || [255, 255, 255];
        const cType = COULEUR_TYPE[d.type] || [84, 110, 122];
        const cTypeTexte = cType.map((v) => Math.round(v * 0.7)); // plus sombre : lisible sur fond blanc
        const schema = E.donnees.schemas[d.type] || {
            libelle: d.type,
            champs: [],
        };
        const horodatage = propre(new Date().toLocaleString("fr-FR"));
        const nomAgent = propre(APP.agent.nom || "agent");
        const ref = String(d.id)
            .replace(/[^A-Za-z0-9]/g, "")
            .slice(0, 8)
            .toUpperCase();
        let y = 20;
        let photoBas = 0;
        let photoLarg = 0;

        // Grand logo (première page) et petit logo (pages suivantes)
        let logoW = 0,
            logoH = 0,
            logoPW = 0,
            logoPH = 0;
        if (logo) {
            try {
                const p = doc.getImageProperties(logo.octets);
                logoH = 24;
                logoW = (logoH * p.width) / p.height;
                if (logoW > 48) {
                    logoW = 48;
                    logoH = (logoW * p.height) / p.width;
                }
                logoPH = 10;
                logoPW = (logoPH * p.width) / p.height;
                if (logoPW > 26) {
                    logoPW = 26;
                    logoPH = (logoPW * p.height) / p.width;
                }
            } catch (e) {
                logo = null;
            }
        }
        const teteH = logo ? logoH : 14;
        const debut = 17 + teteH + 12; // début du contenu, première page
        const debutSuite = logo ? 15 + logoPH + 8 : 20; // début du contenu, pages suivantes

        const STYLES = {
            type: ["bold", 9, cTypeTexte],
            titre: ["bold", 17, [20, 24, 32]],
            meta: ["normal", 8.5, [90, 100, 115]],
            label: ["bold", 7.5, [90, 100, 115]],
            valeur: ["normal", 10, [20, 24, 32]],
        };
        function style(nom) {
            const s = STYLES[nom];
            doc.setFont("helvetica", s[0]);
            doc.setFontSize(s[1]);
            doc.setTextColor(s[2][0], s[2][1], s[2][2]);
        }

        function decorerPage(premiere) {
            doc.setFillColor(fond[0], fond[1], fond[2]);
            doc.rect(0, 0, 210, 11, "F");
            doc.setTextColor(texteNiv[0], texteNiv[1], texteNiv[2]);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(9);
            doc.text(
                propre(
                    NIVEAUX[niveau] +
                        " - DIFFUSION LIMITÉE AUX AGENTS HABILITÉS",
                ),
                105,
                7,
                { align: "center" },
            );

            // Filigrane dessiné AVANT le contenu : il reste sous le texte
            const filigrane = propre(
                "COPIE EXPORTÉE - " + nomAgent.toUpperCase(),
            );
            let taille = 30;
            doc.setFont("helvetica", "bold");
            doc.setFontSize(taille);
            while (doc.getTextWidth(filigrane) > 165 && taille > 10) {
                taille -= 2;
                doc.setFontSize(taille);
            }
            const w = doc.getTextWidth(filigrane);
            const a = Math.PI / 4;
            doc.setTextColor(234, 237, 241);
            doc.text(
                filigrane,
                105 - (w / 2) * Math.cos(a),
                155 + (w / 2) * Math.sin(a),
                { angle: 45 },
            );

            if (premiere) {
                // En-tête : grand logo, nom du système, filet de la couleur du type
                const x = logo ? L + logoW + 7 : L;
                if (logo)
                    doc.addImage(logo.octets, logo.format, L, 17, logoW, logoH);
                const milieu = 17 + teteH / 2;
                doc.setFont("helvetica", "bold");
                doc.setFontSize(13);
                doc.setTextColor(20, 24, 32);
                doc.text(
                    propre("SYSTÈME D'ÉCHANGE D'INFORMATIONS"),
                    x,
                    milieu - 1,
                );
                doc.setFont("helvetica", "normal");
                doc.setFontSize(9);
                doc.setTextColor(90, 100, 115);
                doc.text(propre("Fiche d'échange sécurisé"), x, milieu + 5);
                doc.setDrawColor(cType[0], cType[1], cType[2]);
                doc.setLineWidth(0.8);
                doc.line(L, 17 + teteH + 4, R, 17 + teteH + 4);
            } else {
                // Pages suivantes : petit logo à gauche, référence à droite
                if (logo)
                    doc.addImage(
                        logo.octets,
                        logo.format,
                        L,
                        15,
                        logoPW,
                        logoPH,
                    );
                doc.setFont("helvetica", "normal");
                doc.setFontSize(8);
                doc.setTextColor(90, 100, 115);
                doc.text(
                    propre("Réf. " + ref),
                    R,
                    15 + (logo ? logoPH : 5) / 2 + 1,
                    { align: "right" },
                );
                doc.setDrawColor(200, 205, 212);
                doc.setLineWidth(0.3);
                doc.line(L, debutSuite - 4, R, debutSuite - 4);
            }
        }

        function nouvellePage() {
            doc.addPage();
            decorerPage(false);
            y = debutSuite;
        }

        function ecrire(lignes, x, pas, nomStyle) {
            lignes.forEach(function (l) {
                if (y + pas > BAS) {
                    nouvellePage();
                    style(nomStyle);
                }
                doc.text(l, x, y);
                y += pas;
            });
        }

        const larg = () => W - (y < photoBas ? photoLarg : 0);

        decorerPage(true);
        y = debut;

        // Photo en haut à droite : le texte s'adapte à sa largeur tant qu'il est à sa hauteur
        if (photo) {
            try {
                let pw = 4,
                    ph = 5;
                try {
                    const p = doc.getImageProperties(photo);
                    pw = p.width;
                    ph = p.height;
                } catch (e) {
                    if (d.photo && d.photo.largeur && d.photo.hauteur) {
                        pw = d.photo.largeur;
                        ph = d.photo.hauteur;
                    }
                }
                let w = 42;
                let h = (w * ph) / pw;
                if (h > 56) {
                    h = 56;
                    w = (h * pw) / ph;
                }
                doc.addImage(photo, "JPEG", R - w, debut, w, h);
                doc.setDrawColor(cType[0], cType[1], cType[2]);
                doc.setLineWidth(0.5);
                doc.rect(R - w, debut, w, h);
                photoBas = debut + h + 4;
                photoLarg = w + 5;
            } catch (e) {
                photoBas = 0;
                photoLarg = 0;
            }
        }

        // Type et titre
        style("type");
        doc.text(propre(schema.libelle.toUpperCase()), L, y + 3);
        y += 9;
        style("titre");
        ecrire(doc.splitTextToSize(propre(titreDe(d)), larg()), L, 7, "titre");
        y += 1;

        // Informations générales
        const exp = d.expediteur ? E.confiance.agent(d.expediteur.id) : null;
        const pays = E.paysExpediteur(d);
        const origine =
            (d.expediteur ? d.expediteur.nom : "Inconnu") +
            (exp && exp.organisme ? " - " + exp.organisme : "") +
            (pays ? " (" + pays + ")" : "");
        const meta = [
            "Priorité : " +
                (PRIORITES[d.priorite] || d.priorite) +
                "   -   Classification : " +
                NIVEAUX[niveau],
            d.date ? "Date : " + new Date(d.date).toLocaleString("fr-FR") : "",
            "Émetteur : " + origine,
        ].filter(Boolean);
        style("meta");
        meta.forEach((m) =>
            ecrire(doc.splitTextToSize(propre(m), larg()), L, 4.6, "meta"),
        );

        y += 2;
        doc.setDrawColor(200, 205, 212);
        doc.setLineWidth(0.3);
        doc.line(L, y, R - (y < photoBas ? photoLarg : 0), y);
        y += 6;

        // Champs du formulaire
        schema.champs.forEach(function (c) {
            if (c.cle === "objet") return;
            const brut = d.champs && d.champs[c.cle];
            if (!brut) return;
            if (y + 14 > BAS) nouvellePage();
            style("label");
            doc.text(propre(c.libelle.toUpperCase()), L, y);
            y += 4.2;
            style("valeur");
            ecrire(
                doc.splitTextToSize(propre(formater(c, String(brut))), larg()),
                L,
                4.8,
                "valeur",
            );
            y += 3;
        });

        // Mentions de fin
        y += 2;
        if (y + 14 > BAS) nouvellePage();
        style("meta");
        const notes = [
            "Contenu authentifié : signature de l'expéditeur vérifiée dans le SEI au moment de l'export.",
        ];
        if (d.a_mandat)
            notes.push(
                "Le scan du mandat joint n'est pas inclus dans cet export.",
            );
        notes.forEach((n) =>
            ecrire(doc.splitTextToSize(propre(n), W), L, 4.4, "meta"),
        );

        // Pied de page (après coup, pour connaître le nombre de pages)
        const n = doc.internal.getNumberOfPages();
        for (let i = 1; i <= n; i++) {
            doc.setPage(i);
            doc.setDrawColor(180, 185, 192);
            doc.setLineWidth(0.3);
            doc.line(L, 285, R, 285);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(7.5);
            doc.setTextColor(90, 100, 115);
            doc.text(
                propre(
                    "Exporté par " +
                        nomAgent +
                        " le " +
                        horodatage +
                        " - Réf. " +
                        ref,
                ),
                L,
                289,
            );
            doc.text(
                propre(
                    "Copie non chiffrée : ne la transmettre qu'aux agents habilités de votre État.",
                ),
                L,
                293,
            );
            doc.text("Page " + i + "/" + n, R, 289, { align: "right" });
        }

        const jour = new Date().toISOString().slice(0, 10).replace(/-/g, "");
        doc.save(
            "SED-" +
                String(d.type).replace(/[^\w-]/g, "") +
                "-" +
                ref +
                "-" +
                jour +
                ".pdf",
        );

        if (photo) {
            try {
                photo.fill(0);
            } catch (e) {
                /* sans importance */
            }
        }
    }

    global.SedExport = {
        exporter: exporter,
        motifRefus: motifRefus,
        titre: titreDe,
        niveauMax: NIVEAU_MAX_EXPORT,
    };
})(window);
