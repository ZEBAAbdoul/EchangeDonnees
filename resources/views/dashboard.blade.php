{{--
    Tableau de bord du SED (Système d'Échange d'Informations), poste de traitement.
    Variables (ProfileController::tableauAdmin) :
      $user, $agent, $agentActif, $stats, $graphique, $derniersEchanges, $activiteRecente,
      $fileTraitement, $repartitions
    $stats accepte en plus (CompteursNotifications::pour) : messages, documents_nouveaux, documents_a_valider.
    Seuls des chiffres et des métadonnées sont affichés : le contenu des échanges est chiffré de bout en bout.
--}}
<x-admin>
    @section('title', ' Tableau de bord')

    @section('css')
        <style>
            .pagetitle h1,
            .page-title,
            .content-header h1,
            h1.page-title {
                color: #fff !important;
            }

            .sed-dash {
                font-variant-numeric: tabular-nums;
                --rouge: #f87171;
                --ambre: #f2b705;
                --vert: #4ade80;
                --bleu: #60a5fa;
            }

            .sed-dash .panel {
                background: rgba(10, 25, 47, .92);
                border: 1px solid rgba(0, 212, 255, .2);
                border-radius: 6px;
                margin-bottom: 1.25rem;
            }

            .sed-dash .panel-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 1rem;
                padding: .75rem 1rem;
                border-bottom: 1px solid rgba(0, 212, 255, .15);
            }

            .sed-dash .panel-head h2 {
                font-size: 1rem;
                font-weight: 600;
                margin: 0;
                color: #fff;
            }

            .sed-dash .panel-head a,
            .sed-dash .panel-head span {
                font-size: .85rem;
            }

            .sed-dash .panel-body {
                padding: 1rem;
            }

            .sed-dash .vide {
                padding: 2rem 1rem;
                text-align: center;
                color: #7a9cc0;
                margin: 0;
            }

            .sed-dash a:focus-visible,
            .sed-dash button:focus-visible {
                outline: 2px solid #00d4ff;
                outline-offset: 2px;
            }

            /* Bandeau d'habilitation : couleur selon le niveau de l'agent */
            .sed-dash .bandeau {
                display: flex;
                flex-wrap: wrap;
                gap: .5rem 2rem;
                align-items: center;
                justify-content: space-between;
                padding: .55rem 1rem;
                margin-bottom: 1rem;
                border-radius: 6px;
                font-size: .9rem;
                background: rgba(10, 25, 47, .92);
                border: 1px solid rgba(0, 212, 255, .2);
                border-left: 6px solid var(--niveau, #60a5fa);
            }

            .sed-dash .bandeau strong {
                color: #fff;
            }

            .sed-dash .bandeau .meta {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: .25rem 1.5rem;
                color: #9bb6d6;
            }

            .sed-dash .bandeau button {
                background: none;
                border: 1px solid rgba(0, 212, 255, .3);
                color: #cfe3ff;
                border-radius: 4px;
                padding: .15rem .65rem;
                font-size: .85rem;
            }

            .sed-dash .bandeau button:hover {
                background: rgba(0, 212, 255, .12);
                color: #fff;
            }

            .sed-dash .bandeau .live {
                display: inline-flex;
                align-items: center;
                gap: .4rem;
            }

            .sed-dash .bandeau .live::before {
                content: "";
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: var(--vert);
            }

            .sed-dash .bandeau .live.coupe::before {
                background: var(--ambre);
            }

            .sed-dash .identite h1 {
                font-size: 1.7rem;
                font-weight: 600;
                margin: 0 0 .75rem;
                color: #fff;
            }

            /* Situation */
            .sed-dash .situation {
                display: flex;
                flex-wrap: wrap;
                gap: .75rem 1.5rem;
                align-items: center;
                justify-content: space-between;
                padding: 1rem 1.25rem;
                margin-bottom: 1.25rem;
                border-radius: 6px;
                background: rgba(10, 25, 47, .92);
                border: 1px solid rgba(0, 212, 255, .2);
                border-left: 6px solid #28c76f;
            }

            .sed-dash .situation.urgent {
                background: rgba(239, 68, 68, .1);
                border-color: rgba(239, 68, 68, .45);
                border-left-color: #ef4444;
                animation: sed-veille 2.4s ease-in-out infinite;
            }

            .sed-dash .situation .titre {
                font-size: 1.3rem;
                font-weight: 600;
                color: #fff;
                margin: 0;
            }

            .sed-dash .situation .detail {
                margin: .2rem 0 0;
                color: #9bb6d6;
            }

            @keyframes sed-veille {

                0%,
                100% {
                    box-shadow: 0 0 0 0 rgba(239, 68, 68, 0);
                }

                50% {
                    box-shadow: 0 0 0 4px rgba(239, 68, 68, .22);
                }
            }

            /* À faire maintenant : une ligne de tâches, mise à jour en direct */
            .sed-dash .a-faire {
                display: flex;
                flex-wrap: wrap;
                gap: .6rem;
                padding: .85rem 1rem;
            }

            .sed-dash .a-faire .tache {
                display: inline-flex;
                align-items: center;
                gap: .6rem;
                padding: .45rem .8rem .45rem .5rem;
                border-radius: 999px;
                text-decoration: none;
                color: #e6f1ff;
                background: rgba(15, 31, 61, .9);
                border: 1px solid rgba(0, 212, 255, .25);
            }

            .sed-dash .a-faire .tache:hover {
                color: #fff;
                background: rgba(0, 212, 255, .12);
                border-color: rgba(0, 212, 255, .5);
                text-decoration: none;
            }

            .sed-dash .a-faire .tache .n {
                min-width: 1.7rem;
                height: 1.7rem;
                padding: 0 .4rem;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                border-radius: 999px;
                font-weight: 700;
                font-size: .85rem;
                color: #0a192f;
                background: var(--bleu);
            }

            .sed-dash .a-faire .tache.t-danger .n {
                background: var(--rouge);
            }

            .sed-dash .a-faire .tache.t-warn .n {
                background: var(--ambre);
            }

            .sed-dash .a-faire .tache.t-ok .n {
                background: var(--vert);
            }

            .sed-dash .a-faire-vide {
                margin: 0;
                padding: .85rem 1rem;
                color: #7a9cc0;
            }

            /* Registre */
            .sed-dash .registre {
                display: flex;
                flex-wrap: wrap;
            }

            .sed-dash .cellule {
                flex: 1 1 12rem;
                padding: 1rem 1.25rem;
                color: #e6f1ff;
                border-right: 1px solid rgba(0, 212, 255, .15);
                text-decoration: none;
            }

            .sed-dash .cellule:last-child {
                border-right: 0;
            }

            .sed-dash a.cellule:hover {
                background: rgba(0, 212, 255, .06);
                color: #fff;
                text-decoration: none;
            }

            .sed-dash .cellule .valeur {
                font-size: 2rem;
                font-weight: 600;
                line-height: 1.1;
                color: var(--tone, #cfe3ff);
            }

            .sed-dash .cellule .nom {
                margin-top: .25rem;
                font-weight: 600;
            }

            .sed-dash .cellule .precision {
                font-size: .85rem;
                color: #7a9cc0;
            }

            .sed-dash .t-danger {
                --tone: var(--rouge);
            }

            .sed-dash .t-warn {
                --tone: var(--ambre);
            }

            .sed-dash .t-ok {
                --tone: var(--vert);
            }

            .sed-dash .t-blue {
                --tone: var(--bleu);
            }

            .sed-dash .t-violet {
                --tone: #a78bfa;
            }

            /* File de traitement */
            .sed-dash .file {
                list-style: none;
                margin: 0;
                padding: 0;
            }

            .sed-dash .file li {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: .5rem 1rem;
                padding: .75rem 1rem .75rem 1.1rem;
                border-bottom: 1px solid rgba(0, 212, 255, .1);
                border-left: 5px solid var(--rang, #60a5fa);
            }

            .sed-dash .file li:last-child {
                border-bottom: 0;
            }

            .sed-dash .file .corps {
                flex: 1 1 14rem;
                min-width: 0;
            }

            .sed-dash .file .type {
                font-weight: 600;
                color: #fff;
            }

            .sed-dash .file .sous {
                font-size: .85rem;
                color: #7a9cc0;
            }

            .sed-dash .file .age {
                font-size: .9rem;
                color: #cfe3ff;
                white-space: nowrap;
            }

            .sed-dash .rang-urgente {
                --rang: #ef4444;
                background: rgba(239, 68, 68, .06);
            }

            .sed-dash .rang-haute {
                --rang: #f2b705;
            }

            .sed-dash .rang-normale {
                --rang: #60a5fa;
            }

            /* Répartitions */
            .sed-dash .barre {
                display: flex;
                height: 10px;
                border-radius: 3px;
                overflow: hidden;
                background: rgba(255, 255, 255, .08);
            }

            .sed-dash .barre span {
                display: block;
                height: 100%;
            }

            .sed-dash .legende {
                list-style: none;
                margin: .6rem 0 0;
                padding: 0;
                font-size: .9rem;
            }

            .sed-dash .legende li {
                display: flex;
                justify-content: space-between;
                padding: .15rem 0;
                color: #fff;
            }

            .sed-dash .legende i {
                display: inline-block;
                width: .65rem;
                height: .65rem;
                border-radius: 2px;
                margin-right: .5rem;
            }

            .sed-dash .groupe+.groupe {
                margin-top: 1.25rem;
            }

            .sed-dash .groupe h3 {
                font-size: .9rem;
                font-weight: 600;
                margin: 0 0 .5rem;
                color: #cfe3ff;
            }

            @media (max-width: 767px) {
                .sed-dash .cellule {
                    border-right: 0;
                    border-bottom: 1px solid rgba(0, 212, 255, .15);
                }
            }

            @media (prefers-reduced-motion: reduce) {
                .sed-dash .situation.urgent {
                    animation: none;
                }
            }
        </style>
    @endsection

    @php
        $user = $user ?? auth()->user();
        $agent = $agent ?? null;
        $agentActif = (bool) ($agentActif ?? false);
        $stats = $stats ?? [];
        $graphique = $graphique ?? ['labels' => [], 'messages' => [], 'documents' => [], 'donnees' => []];
        $fileTraitement = $fileTraitement ?? collect();
        $repartitions = $repartitions ?? ['priorite' => [], 'niveau' => []];

        $s = fn(string $cle) => $stats[$cle] ?? 0;
        $pl = fn($n, string $un, string $plusieurs) => $n > 1 ? $plusieurs : $un;
        $estAdmin = $agentActif && $agent && $agent->estAdmin();
        $prenom = $user->personne?->prenom ?: $user->email;
        $salutation = now()->hour < 18 ? 'Bonjour' : 'Bonsoir';

        $graphiqueVide =
            array_sum($graphique['messages'] ?? []) +
                array_sum($graphique['documents'] ?? []) +
                array_sum($graphique['donnees'] ?? []) ===
            0;

        $lien = fn(string $nom, array $params = []) => \Illuminate\Support\Facades\Route::has($nom)
            ? route($nom, $params)
            : '#';
        $page = fn(string $onglet = '') => $lien('admin.echange') === '#' ? '#' : $lien('admin.echange') . $onglet;

        $types = [
            'alerte' => 'Alerte sécuritaire',
            'personne' => 'Personne recherchée',
            'vehicule' => 'Véhicule recherché',
            'incident' => "Rapport d'incident",
            'demande' => "Demande d'information",
        ];
        // niveau => [libellé, classe badge, couleur]
        $niveaux = [
            1 => ['Public', 'info', '#38bdf8'],
            2 => ['Restreint', 'success', '#4ade80'],
            3 => ['Confidentiel', 'warning', '#f2b705'],
            4 => ['Secret', 'danger', '#ef4444'],
        ];
        $priorites = [
            'urgente' => ['Urgente', 'danger', '#ef4444'],
            'haute' => ['Haute', 'warning', '#f2b705'],
            'normale' => ['Normale', 'secondary', '#60a5fa'],
        ];

        $niveauAgent = $agent ? $niveaux[$agent->habilitation] ?? null : null;
        $plusAncien = $s('plus_ancien') ? \Illuminate\Support\Carbon::parse($s('plus_ancien')) : null;
        $depuisPlusAncien = $plusAncien ? ', le plus ancien depuis ' . $plusAncien->diffForHumans(null, true) : '';

        // À faire maintenant : [clé live, valeur, classe, libellé singulier, libellé pluriel, lien]
        // Les clés « messages », « documents_nouveaux » et « documents_a_valider » sont rafraîchies en direct.
        $taches = [
            [
                'retrouves',
                $s('retrouves_signales'),
                't-danger',
                'recherche signalée « retrouvé »',
                'recherches signalées « retrouvé »',
                $page('#/echanges'),
            ],
            [
                'donnees_a_valider',
                $s('donnees_a_valider'),
                't-warn',
                'échange à valider',
                'échanges à valider',
                $page('#/echanges'),
            ],
            ['urgentes', $s('donnees_urgentes'), 't-danger', 'échange urgent', 'échanges urgents', $page('#/echanges')],
            [
                'documents_a_valider',
                $s('documents_a_valider'),
                't-warn',
                'document à valider',
                'documents à valider',
                $page('#/documents'),
            ],
            ['messages', $s('messages'), '', 'message non lu', 'messages non lus', $page('#/conversations')],
            [
                'documents_nouveaux',
                $s('documents_nouveaux'),
                't-ok',
                'document à télécharger',
                'documents à télécharger',
                $page('#/documents'),
            ],
        ];
        $aucuneTache = collect($taches)->sum(fn($t) => $t[1]) === 0;

        $envois = $s('donnees_envoyees') + $s('documents_deposes');
        $registre = [
            [
                't-' . ($s('donnees_urgentes') > 0 ? 'danger' : 'blue'),
                $s('donnees_a_traiter'),
                'Données à traiter',
                $s('donnees_urgentes') . ' ' . $pl($s('donnees_urgentes'), 'urgente', 'urgentes'),
                $page('#/echanges'),
            ],
            [
                't-blue',
                $s('conversations'),
                $pl($s('conversations'), 'Conversation', 'Conversations'),
                $s('messages_recus_7j') .
                ' ' .
                $pl($s('messages_recus_7j'), 'message reçu', 'messages reçus') .
                ' en 7 jours',
                $page('#/conversations'),
            ],
            [
                't-ok',
                $s('documents_recus'),
                $pl($s('documents_recus'), 'Document reçu', 'Documents reçus'),
                $s('documents_a_telecharger') . ' à télécharger',
                $page('#/documents'),
            ],
            [
                '',
                $envois,
                $pl($envois, 'Envoi', 'Envois'),
                $s('donnees_envoyees') .
                ' données, ' .
                $s('documents_deposes') .
                ' ' .
                $pl($s('documents_deposes'), 'document', 'documents'),
                $page('#/echanges'),
            ],
        ];
        $registreAdmin = [
            [
                't-violet',
                $s('agents_actifs'),
                'Agents actifs',
                'sur ' . $s('agents_total') . ' comptes agents',
                $page('#/admin'),
            ],
            [
                't-' . ($s('agents_sans_cle') > 0 ? 'warn' : 'ok'),
                $s('agents_sans_cle'),
                $pl($s('agents_sans_cle'), 'Agent sans clé', 'Agents sans clé'),
                'ne peuvent pas recevoir de messages chiffrés',
                $page('#/admin'),
            ],
            [
                't-blue',
                $s('organismes'),
                $pl($s('organismes'), 'Organisme', 'Organismes'),
                'rattachés au système',
                $page('#/admin'),
            ],
            ['', $s('actions_24h'), 'Actions en 24 heures', 'consignées au journal d’audit', $page('#/admin')],
        ];

        // Répartitions : [titre, [clé => [libellé, couleur]], données]
        $groupes = [
            [
                'Par priorité',
                collect($priorites)->map(fn($p) => [$p[0], $p[2]])->all(),
                $repartitions['priorite'] ?? [],
            ],
            [
                'Par classification',
                collect($niveaux)->map(fn($n) => [$n[0], $n[2]])->all(),
                $repartitions['niveau'] ?? [],
            ],
        ];
    @endphp

    <div class="sed-dash">

        <h1 class="sr-only">Tableau de bord</h1>

        @if ($agentActif)
            {{-- ============ HABILITATION ET SESSION ============ --}}
            <div class="bandeau" style="--niveau: {{ $niveauAgent[2] ?? '#60a5fa' }}">
                <div class="meta">
                    <span>Habilitation <strong>{{ $niveauAgent[0] ?? $agent->habilitation }}</strong></span>
                    <span>Organisme <strong>{{ $agent->organisme?->sigle ?? '—' }}@if ($agent->organisme?->etat?->code)
                                ({{ $agent->organisme->etat->code }})
                            @endif
                        </strong></span>
                    <span>Clé de chiffrement
                        @if ($agent->cleActive)
                            <strong style="color:var(--vert)">publiée le
                                {{ $agent->cleActive->created_at?->format('d/m/Y') }}</strong>
                        @else
                            <strong style="color:var(--ambre)">non publiée</strong>
                        @endif
                    </span>
                </div>
                <div class="meta">
                    <span class="live" id="live-etat" role="status">Compteurs à {{ now()->format('H:i') }}</span>
                    <button type="button" onclick="location.reload()">Recharger le tableau</button>
                </div>
            </div>
        @endif

        <header class="identite">
            <h1>{{ $salutation }}, {{ $prenom }}</h1>
        </header>

        @unless ($agentActif)
            <div class="panel">
                <div class="panel-body">
                    <h2 class="h5 text-white mb-2"><i class="fas fa-user-lock mr-2" aria-hidden="true"></i>Compte non
                        rattaché à un agent</h2>
                    <p class="mb-0 text-muted">
                        Votre compte n’est pas encore rattaché à un agent du SED, ou il est désactivé.
                        Demandez à un administrateur de créer ou de réactiver votre profil d’agent pour accéder aux échanges
                        sécurisés.
                    </p>
                </div>
            </div>
        @else
            {{-- ============ SITUATION ============ --}}
            @if ($s('donnees_urgentes') > 0)
                <section class="situation urgent" aria-live="polite">
                    <div>
                        <p class="titre">{{ $s('donnees_urgentes') }}
                            {{ $pl($s('donnees_urgentes'), 'échange urgent attend', 'échanges urgents attendent') }} votre
                            traitement</p>
                        <p class="detail">
                            {{ $s('donnees_a_traiter') }}
                            {{ $pl($s('donnees_a_traiter'), 'échange en attente', 'échanges en attente') }} au
                            total{{ $depuisPlusAncien }}.
                        </p>
                    </div>
                    <a href="{{ $page('#/echanges') }}" class="btn btn-danger">Traiter les urgences</a>
                </section>
            @else
                <section class="situation" aria-live="polite">
                    <div>
                        <p class="titre">Aucun échange urgent</p>
                        <p class="detail">
                            @if ($s('donnees_a_traiter') > 0)
                                {{ $s('donnees_a_traiter') }}
                                {{ $pl($s('donnees_a_traiter'), 'échange reste', 'échanges restent') }} à
                                traiter{{ $depuisPlusAncien }}.
                            @else
                                Tous les échanges reçus ont été traités.
                            @endif
                        </p>
                    </div>
                    <a href="{{ $page() }}" class="btn btn-primary">Ouvrir les échanges sécurisés</a>
                </section>
            @endif

            {{-- ============ À FAIRE MAINTENANT (compteurs en direct) ============ --}}
            <section class="panel" aria-label="À faire maintenant">
                <div class="panel-head">
                    <h2>À faire maintenant</h2>
                </div>
                <div class="a-faire" id="a-faire">
                    @foreach ($taches as [$cle, $n, $ton, $un, $plusieurs, $href])
                        <a class="tache {{ $ton }} {{ $n > 0 ? '' : 'd-none' }}" href="{{ $href }}"
                            data-live="{{ $cle }}" data-un="{{ $un }}"
                            data-plusieurs="{{ $plusieurs }}">
                            <span class="n">{{ $n }}</span>
                            <span class="lib">{{ $pl($n, $un, $plusieurs) }}</span>
                        </a>
                    @endforeach
                </div>
                <p class="a-faire-vide {{ $aucuneTache ? '' : 'd-none' }}" id="a-faire-vide">
                    Rien ne vous attend. Les signalements, validations, messages et documents apparaîtront ici.
                </p>
            </section>

            {{-- ============ REGISTRE ============ --}}
            <section class="panel" aria-label="Mon activité">
                <div class="registre">
                    @foreach ($registre as [$ton, $valeur, $nom, $precision, $href])
                        <a class="cellule {{ $ton }}" href="{{ $href }}">
                            <div class="valeur">{{ $valeur }}</div>
                            <div class="nom">{{ $nom }}</div>
                            <div class="precision">{{ $precision }}</div>
                        </a>
                    @endforeach
                </div>
            </section>

            @if ($estAdmin)
                <section class="panel" aria-label="Administration du système">
                    <div class="panel-head">
                        <h2>Administration du système</h2><a href="{{ $page('#/admin') }}">Ouvrir l’administration</a>
                    </div>
                    <div class="registre">
                        @foreach ($registreAdmin as [$ton, $valeur, $nom, $precision, $href])
                            <a class="cellule {{ $ton }}" href="{{ $href }}">
                                <div class="valeur">{{ $valeur }}</div>
                                <div class="nom">{{ $nom }}</div>
                                <div class="precision">{{ $precision }}</div>
                            </a>
                        @endforeach
                    </div>
                </section>
            @endif

            <div class="row">
                {{-- ============ COLONNE PRINCIPALE ============ --}}
                <div class="col-lg-8">

                    <section class="panel">
                        <div class="panel-head">
                            <h2>File de traitement</h2>
                            <a href="{{ $page('#/echanges') }}">Voir tous les échanges</a>
                        </div>
                        <ul class="file">
                            @forelse ($fileTraitement as $e)
                                <li class="rang-{{ $e->priorite }}">
                                    <div class="corps">
                                        <div class="type">{{ $types[$e->type] ?? $e->type }}</div>
                                        <div class="sous">De {{ $e->expediteur?->nom ?? 'expéditeur inconnu' }}</div>
                                    </div>
                                    <span
                                        class="badge badge-{{ $priorites[$e->priorite][1] ?? 'secondary' }}">{{ $priorites[$e->priorite][0] ?? $e->priorite }}</span>
                                    <span
                                        class="badge badge-{{ $niveaux[$e->niveau][1] ?? 'secondary' }}">{{ $niveaux[$e->niveau][0] ?? 'Niveau ' . $e->niveau }}</span>
                                    <span class="age">depuis {{ $e->created_at?->diffForHumans(null, true) }}</span>
                                    <a href="{{ $page('#/echanges') }}" class="btn btn-sm btn-outline-primary">Ouvrir</a>
                                </li>
                            @empty
                                <li style="border-left-color:transparent">
                                    <p class="vide w-100">Rien à traiter. Les nouveaux échanges reçus apparaîtront ici, les
                                        plus urgents en premier.</p>
                                </li>
                            @endforelse
                        </ul>
                        <p class="small text-muted px-3 py-2 mb-0">
                            <i class="fas fa-lock mr-1" aria-hidden="true"></i>
                            L’objet et le contenu sont chiffrés. Ils ne s’affichent que dans les échanges sécurisés,
                            trousseau déverrouillé.
                        </p>
                    </section>

                    <section class="panel">
                        <div class="panel-head">
                            <h2>Activité sur six mois</h2>
                        </div>
                        <div class="panel-body">
                            @if ($graphiqueVide)
                                <p class="vide">Aucune activité sur les six derniers mois. Les messages, documents et
                                    échanges apparaîtront ici dès le premier envoi.</p>
                            @else
                                <div style="position:relative;height:280px;">
                                    <canvas id="graphActivite" role="img"
                                        aria-label="Messages, documents et échanges de données par mois"></canvas>
                                </div>
                            @endif
                        </div>
                    </section>
                </div>

                {{-- ============ COLONNE DROITE ============ --}}
                <div class="col-lg-4">

                    @unless ($agent->cleActive)
                        <section class="panel" style="border-color:rgba(242,183,5,.55);">
                            <div class="panel-body">
                                <h2 class="h6 text-white mb-1">Créez votre trousseau</h2>
                                <p class="small text-muted mb-2">Personne ne peut vous écrire tant que votre clé de chiffrement
                                    n’est pas publiée.</p>
                                <a href="{{ $page('#/trousseau') }}" class="btn btn-warning btn-sm">Créer mon trousseau</a>
                            </div>
                        </section>
                    @endunless

                    <section class="panel">
                        <div class="panel-head">
                            <h2>Échanges reçus</h2><span class="text-muted">{{ $s('donnees_recues') }} au total</span>
                        </div>
                        <div class="panel-body">
                            @foreach ($groupes as [$titre, $categories, $donnees])
                                @php $total = array_sum($donnees); @endphp
                                <div class="groupe">
                                    <h3>{{ $titre }}</h3>
                                    @if ($total === 0)
                                        <p class="text-muted small mb-0">Aucune donnée reçue.</p>
                                    @else
                                        <div class="barre" role="img" aria-label="{{ $titre }}">
                                            @foreach ($categories as $cle => [$libelle, $couleur])
                                                @if (($donnees[$cle] ?? 0) > 0)
                                                    <span
                                                        style="width:{{ round(($donnees[$cle] * 100) / $total, 1) }}%;background:{{ $couleur }}"
                                                        title="{{ $libelle }} : {{ $donnees[$cle] }}"></span>
                                                @endif
                                            @endforeach
                                        </div>
                                        <ul class="legende">
                                            @foreach ($categories as $cle => [$libelle, $couleur])
                                                @if (($donnees[$cle] ?? 0) > 0)
                                                    <li><span><i
                                                                style="background:{{ $couleur }}"></i>{{ $libelle }}</span><strong>{{ $donnees[$cle] }}</strong>
                                                    </li>
                                                @endif
                                            @endforeach
                                        </ul>
                                    @endif
                                </div>
                            @endforeach
                        </div>
                    </section>

                    <section class="panel">
                        <div class="panel-head">
                            <h2>Traitement</h2>
                        </div>
                        <div class="panel-body">
                            @if ($s('donnees_traitees') + $s('donnees_a_traiter') === 0)
                                <p class="vide">Aucune donnée reçue pour le moment.</p>
                            @else
                                <div style="position:relative;height:170px;">
                                    <canvas id="graphTraitement" role="img"
                                        aria-label="Données traitées et à traiter"></canvas>
                                </div>
                                <ul class="legende">
                                    <li><span><i
                                                style="background:#28c76f"></i>Traitées</span><strong>{{ $s('donnees_traitees') }}</strong>
                                    </li>
                                    <li><span><i style="background:#f2b705"></i>À
                                            traiter</span><strong>{{ $s('donnees_a_traiter') }}</strong></li>
                                </ul>
                            @endif
                        </div>
                    </section>
                </div>
            </div>
        @endunless
    </div>

    @if ($agentActif)
        <script>
            (function() {
                /* ===================== COMPTEURS EN DIRECT ===================== */
                // Mêmes chiffres que les pastilles du menu des échanges sécurisés (métadonnées seulement, trousseau fermé ou non).
                var URL_NOTIFS = @json(url('/echange/api/notifications'));
                var INTERVALLE = 20000;

                function poser(cle, n) {
                    var t = document.querySelector('#a-faire [data-live="' + cle + '"]');
                    if (!t) return;
                    t.querySelector('.n').textContent = n;
                    t.querySelector('.lib').textContent = n > 1 ? t.dataset.plusieurs : t.dataset.un;
                    t.classList.toggle('d-none', n <= 0);
                }

                function majVide() {
                    var vide = document.getElementById('a-faire-vide');
                    var visibles = document.querySelectorAll('#a-faire .tache:not(.d-none)').length;
                    if (vide) vide.classList.toggle('d-none', visibles > 0);
                }

                function etat(ok) {
                    var e = document.getElementById('live-etat');
                    if (!e) return;
                    e.classList.toggle('coupe', !ok);
                    e.textContent = ok ?
                        'Compteurs à ' + new Date().toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit'
                        }) :
                        'Compteurs en pause (connexion)';
                }

                function actualiser() {
                    if (document.hidden) return;
                    fetch(URL_NOTIFS, {
                            credentials: 'same-origin',
                            headers: {
                                'Accept': 'application/json',
                                'X-Requested-With': 'XMLHttpRequest'
                            }
                        })
                        .then(function(r) {
                            if (!r.ok) throw new Error(r.status);
                            return r.json();
                        })
                        .then(function(d) {
                            poser('messages', d.messages || 0);
                            poser('documents_nouveaux', d.documents_nouveaux || 0);
                            poser('documents_a_valider', d.documents_a_valider || 0);
                            majVide();
                            etat(true);
                        })
                        .catch(function() {
                            etat(false);
                        });
                }

                setInterval(actualiser, INTERVALLE);
                document.addEventListener('visibilitychange', function() {
                    if (!document.hidden) actualiser();
                });

                /* ===================== GRAPHIQUES ===================== */
                var activite = @json($graphique);
                var traitement = [{{ (int) $s('donnees_traitees') }}, {{ (int) $s('donnees_a_traiter') }}];
                var texte = '#9bb6d6',
                    grille = 'rgba(0,212,255,.1)';
                var infobulle = {
                    backgroundColor: '#0a192f',
                    borderColor: 'rgba(0,212,255,.4)',
                    borderWidth: 1,
                    titleColor: '#fff',
                    bodyColor: '#cfe3ff'
                };

                function dessiner() {
                    var a = document.getElementById('graphActivite');
                    if (a && !a.dataset.pret) {
                        a.dataset.pret = '1';
                        new Chart(a.getContext('2d'), {
                            type: 'bar',
                            data: {
                                labels: activite.labels,
                                datasets: [{
                                        label: 'Messages',
                                        data: activite.messages,
                                        backgroundColor: '#00d4ff',
                                        borderRadius: 3,
                                        minBarLength: 3
                                    },
                                    {
                                        label: 'Documents',
                                        data: activite.documents,
                                        backgroundColor: '#28c76f',
                                        borderRadius: 3,
                                        minBarLength: 3
                                    },
                                    {
                                        label: 'Données structurées',
                                        data: activite.donnees,
                                        backgroundColor: '#f2b705',
                                        borderRadius: 3,
                                        minBarLength: 3
                                    }
                                ]
                            },
                            options: {
                                responsive: true,
                                maintainAspectRatio: false,
                                interaction: {
                                    mode: 'index',
                                    intersect: false
                                },
                                plugins: {
                                    legend: {
                                        position: 'bottom',
                                        labels: {
                                            color: texte,
                                            boxWidth: 12
                                        }
                                    },
                                    tooltip: infobulle
                                },
                                scales: {
                                    x: {
                                        ticks: {
                                            color: texte
                                        },
                                        grid: {
                                            display: false
                                        }
                                    },
                                    y: {
                                        beginAtZero: true,
                                        ticks: {
                                            color: texte,
                                            stepSize: 1,
                                            precision: 0
                                        },
                                        grid: {
                                            color: grille
                                        }
                                    }
                                }
                            }
                        });
                    }

                    var t = document.getElementById('graphTraitement');
                    if (t && !t.dataset.pret) {
                        t.dataset.pret = '1';
                        new Chart(t.getContext('2d'), {
                            type: 'doughnut',
                            data: {
                                labels: ['Traitées', 'À traiter'],
                                datasets: [{
                                    data: traitement,
                                    backgroundColor: ['#28c76f', '#f2b705'],
                                    borderColor: '#0a192f',
                                    borderWidth: 2
                                }]
                            },
                            options: {
                                responsive: true,
                                maintainAspectRatio: false,
                                cutout: '68%',
                                plugins: {
                                    legend: {
                                        display: false
                                    },
                                    tooltip: infobulle
                                }
                            }
                        });
                    }
                }

                if (!document.getElementById('graphActivite') && !document.getElementById('graphTraitement')) return;

                if (window.Chart) {
                    dessiner();
                } else {
                    // Fichier local d'abord (public/js/vendor/chart.umd.min.js), CDN en secours
                    var s = document.createElement('script');
                    s.src = @json(asset('js/vendor/chart.umd.min.js'));
                    s.onload = dessiner;
                    s.onerror = function() {
                        var c = document.createElement('script');
                        c.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
                        c.onload = dessiner;
                        document.head.appendChild(c);
                    };
                    document.head.appendChild(s);
                }
            })();
        </script>
    @endif
</x-admin>
