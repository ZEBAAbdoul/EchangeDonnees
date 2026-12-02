<?php

namespace App\Http\Controllers\Echange;

use App\Http\Controllers\Concerns\ResoutAgentCourant;
use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\Etat;
use App\Models\JournalAudit;
use App\Models\Organisme;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Administration du module d'échanges : agents, organismes, clés, audit.
 * Réservé aux agents dont est_admin est vrai, et limité à LEUR pays :
 * un administrateur ne voit ni ne modifie rien d'un autre État.
 */
class AdministrationController extends Controller
{
    use ResoutAgentCourant;

    /** Agent connecté, à condition qu'il soit administrateur. */
    private function admin(Request $request): Agent
    {
        $agent = $this->agentCourant($request);
        abort_unless($agent->estAdmin(), 403, 'Réservé aux administrateurs.');
        $agent->loadMissing('organisme');

        return $agent;
    }

    /** Pays de l'administrateur : toutes les requêtes sont limitées à cet État. */
    private function etatDe(Agent $admin): string
    {
        $etat = $admin->etatId();
        abort_if(! $etat, 403, "Votre organisme n'est rattaché à aucun État.");

        return $etat;
    }

    /** L'agent ciblé doit être du même pays (sinon 404 : on ne révèle pas son existence). */
    private function exigerAgentDeMonEtat(Agent $admin, Agent $cible): void
    {
        $cible->loadMissing('organisme');
        abort_unless($cible->etatId() === $this->etatDe($admin), 404);
    }

    /** L'organisme ciblé doit être de mon pays (même règle). */
    private function exigerOrganismeDeMonEtat(Agent $admin, Organisme $organisme): void
    {
        abort_unless($organisme->etat_id === $this->etatDe($admin), 404);
    }

    /* ------------------------------------------------------------------ */
    /*  Agents                                                             */
    /* ------------------------------------------------------------------ */

    public function agents(Request $request): JsonResponse
    {
        $etat = $this->etatDe($this->admin($request));

        $liste = Agent::with(['user:id,email', 'organisme.etat', 'cleActive'])
            ->whereHas('organisme', fn ($q) => $q->where('etat_id', $etat))
            ->orderBy('nom')
            ->get()
            ->map(fn (Agent $a) => [
                'id'           => $a->id,
                'nom'          => $a->nom,
                'email'        => $a->user?->email,
                'fonction'     => $a->fonction,
                'habilitation' => $a->habilitation,
                'est_admin'    => $a->est_admin,
                'actif'        => $a->actif,
                'organisme'    => [
                    'id'    => $a->organisme_id,
                    'sigle' => $a->organisme?->sigle,
                    'etat'  => $a->organisme?->etat?->code,
                ],
                'a_cle'        => $a->cleActive !== null,
                'cle_depuis'   => $a->cleActive?->created_at,
            ]);

        return response()->json($liste);
    }

    /** Comptes de MON pays qui ne sont pas encore des agents. */
    public function utilisateurs(Request $request): JsonResponse
    {
        $etat = $this->etatDe($this->admin($request));

        $users = User::query()
            ->deLEtat($etat)
            ->whereNotIn('id', Agent::query()->select('user_id'))
            ->orderBy('email')
            ->get(['id', 'email', 'personne_id']);

        $personnes = DB::table('personnes')
            ->whereIn('id', $users->pluck('personne_id')->filter()->all())
            ->get()
            ->keyBy('id');

        return response()->json($users->map(fn (User $u) => [
            'id'    => $u->id,
            'email' => $u->email,
            'nom'   => $this->nomAffichage($u, $personnes->get($u->personne_id)),
        ])->values());
    }

    public function creerAgent(Request $request): JsonResponse
    {
        $admin = $this->admin($request);
        $etat = $this->etatDe($admin);

        $data = $request->validate([
            // Le compte et l'organisme doivent appartenir à MON pays
            'user_id'      => [
                'required', 'uuid', 'unique:agents,user_id',
                Rule::exists('users', 'id')->where('etat_id', $etat),
            ],
            'organisme_id' => [
                'required', 'uuid',
                Rule::exists('organismes', 'id')->where('etat_id', $etat),
            ],
            'habilitation' => ['required', 'integer', 'between:1,4'],
            'fonction'     => ['nullable', 'string', 'max:150'],
            'est_admin'    => ['boolean'],
        ]);

        $user = User::findOrFail($data['user_id']);
        $personne = $user->personne_id ? DB::table('personnes')->where('id', $user->personne_id)->first() : null;

        $agent = Agent::create([
            'user_id'      => $user->id,
            'organisme_id' => $data['organisme_id'],
            'nom'          => $this->nomAffichage($user, $personne),
            'fonction'     => $data['fonction'] ?? null,
            'habilitation' => $data['habilitation'],
            'est_admin'    => (bool) ($data['est_admin'] ?? false),
            'actif'        => true,
        ]);

        JournalAudit::noter($admin, 'admin.agent.cree', $agent);

        return response()->json(['id' => $agent->id], 201);
    }

    public function modifierAgent(Request $request, Agent $agent): JsonResponse
    {
        $admin = $this->admin($request);
        $etat = $this->etatDe($admin);
        $this->exigerAgentDeMonEtat($admin, $agent);

        $data = $request->validate([
            // Un agent ne peut être déplacé que vers un organisme de MON pays
            'organisme_id' => [
                'sometimes', 'uuid',
                Rule::exists('organismes', 'id')->where('etat_id', $etat),
            ],
            'habilitation' => ['sometimes', 'integer', 'between:1,4'],
            'fonction'     => ['sometimes', 'nullable', 'string', 'max:150'],
            'est_admin'    => ['sometimes', 'boolean'],
            'actif'        => ['sometimes', 'boolean'],
        ]);

        $admin_apres = (bool) ($data['est_admin'] ?? $agent->est_admin);
        $actif_apres = (bool) ($data['actif'] ?? $agent->actif);

        // On ne se coupe pas soi-même l'accès à l'administration
        abort_if(
            $agent->id === $admin->id && (! $admin_apres || ! $actif_apres),
            422,
            'Vous ne pouvez ni retirer vos propres droits d\'administration, ni désactiver votre propre compte.'
        );

        // Chaque pays doit toujours garder au moins un administrateur actif
        $autresAdmins = Agent::where('est_admin', true)
            ->where('actif', true)
            ->where('id', '!=', $agent->id)
            ->whereHas('organisme', fn ($q) => $q->where('etat_id', $etat))
            ->count();
        abort_if(
            $autresAdmins === 0 && (! $admin_apres || ! $actif_apres),
            422,
            'Il doit rester au moins un administrateur actif dans votre pays.'
        );

        $agent->fill($data)->save();
        JournalAudit::noter($admin, 'admin.agent.modifie', $agent);

        return response()->json(['id' => $agent->id]);
    }

    /**
     * Révoque la clé publique active d'un agent (clé perdue ou compromise).
     * Plus personne ne pourra chiffrer vers lui tant qu'il n'aura pas créé un nouveau trousseau.
     */
    public function revoquerCle(Request $request, Agent $agent): JsonResponse
    {
        $admin = $this->admin($request);
        $this->exigerAgentDeMonEtat($admin, $agent);

        $nb = $agent->cles()->whereNull('revoquee_le')->update(['revoquee_le' => now()]);
        JournalAudit::noter($admin, 'admin.cle.revoquee', $agent);

        return response()->json(['revoquees' => $nb]);
    }

    /* ------------------------------------------------------------------ */
    /*  Organismes                                                         */
    /* ------------------------------------------------------------------ */

    public function organismes(Request $request): JsonResponse
    {
        $etat = $this->etatDe($this->admin($request));

        return response()->json([
            'etats'      => Etat::where('id', $etat)->get(['id', 'code', 'nom']),
            'organismes' => Organisme::with('etat:id,code')
                ->withCount('agents')
                ->where('etat_id', $etat)
                ->orderBy('sigle')
                ->get()
                ->map(fn (Organisme $o) => [
                    'id'         => $o->id,
                    'etat_id'    => $o->etat_id,
                    'etat'       => $o->etat?->code,
                    'sigle'      => $o->sigle,
                    'nom'        => $o->nom,
                    'nb_agents'  => $o->agents_count,
                ]),
        ]);
    }

    public function creerOrganisme(Request $request): JsonResponse
    {
        $admin = $this->admin($request);
        $etat = $this->etatDe($admin);

        $data = $request->validate([
            'sigle' => [
                'required', 'string', 'max:30',
                Rule::unique('organismes')->where('etat_id', $etat),
            ],
            'nom'   => ['required', 'string', 'max:255'],
        ]);

        // Le pays est imposé par le serveur : celui de l'administrateur, quoi que le navigateur envoie
        $organisme = Organisme::create($data + ['etat_id' => $etat]);
        JournalAudit::noter($admin, 'admin.organisme.cree', $organisme);

        return response()->json(['id' => $organisme->id], 201);
    }

    public function modifierOrganisme(Request $request, Organisme $organisme): JsonResponse
    {
        $admin = $this->admin($request);
        $this->exigerOrganismeDeMonEtat($admin, $organisme);

        $data = $request->validate([
            'sigle' => [
                'sometimes', 'string', 'max:30',
                Rule::unique('organismes')->where('etat_id', $organisme->etat_id)->ignore($organisme->id),
            ],
            'nom'   => ['sometimes', 'string', 'max:255'],
        ]);

        $organisme->fill($data)->save();
        JournalAudit::noter($admin, 'admin.organisme.modifie', $organisme);

        return response()->json(['id' => $organisme->id]);
    }

    public function supprimerOrganisme(Request $request, Organisme $organisme): JsonResponse
    {
        $admin = $this->admin($request);
        $this->exigerOrganismeDeMonEtat($admin, $organisme);

        abort_if($organisme->agents()->exists(), 422, 'Des agents sont rattachés à cet organisme : déplacez-les d\'abord.');

        JournalAudit::noter($admin, 'admin.organisme.supprime', $organisme);
        $organisme->delete();

        return response()->json(['supprime' => true]);
    }

    /* ------------------------------------------------------------------ */
    /*  Audit                                                              */
    /* ------------------------------------------------------------------ */

    /** 200 dernières entrées du journal de MON pays, filtrables par action. Jamais de contenu de message. */
    public function audit(Request $request): JsonResponse
    {
        $etat = $this->etatDe($this->admin($request));

        $filtre = trim((string) $request->query('action', ''));

        $entrees = JournalAudit::with('agent:id,nom')
            ->whereHas('agent.organisme', fn ($q) => $q->where('etat_id', $etat))
            ->when($filtre !== '', fn ($q) => $q->where('action', 'like', '%' . str_replace(['%', '_'], ['\%', '\_'], $filtre) . '%'))
            ->orderByDesc('created_at')
            ->limit(200)
            ->get()
            ->map(fn (JournalAudit $j) => [
                'id'         => $j->id,
                'action'     => $j->action,
                'cible_type' => $j->cible_type,
                'cible_id'   => $j->cible_id,
                'ip'         => $j->ip,
                'created_at' => $j->created_at,
                'agent'      => $j->agent ? ['id' => $j->agent->id, 'nom' => $j->agent->nom] : null,
            ]);

        return response()->json($entrees);
    }

    /** « Prénom NOM » depuis la table personnes, sinon la partie locale de l'e-mail. */
    private function nomAffichage(User $user, ?object $personne): string
    {
        if ($personne) {
            return trim($personne->prenom . ' ' . mb_strtoupper($personne->nom));
        }

        return strstr((string) $user->email, '@', true) ?: 'Agent';
    }
}