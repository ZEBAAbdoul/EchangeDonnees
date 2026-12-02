<?php

namespace App\Http\Controllers\Echange;

use App\Http\Controllers\Concerns\ResoutAgentCourant;
use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\Conversation;
use App\Models\JournalAudit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ConversationController extends Controller
{
    use ResoutAgentCourant;

    /** Colonnes qualifiées : la table pivot conversation_membres a aussi une colonne « id ». */
    private const MEMBRES = 'membres:agents.id,agents.nom';

    /** Nombre maximal de participants d'une conversation. */
    private const MAX_MEMBRES = 50;

    /** Conversations de l'agent connecté, la plus récente d'abord. */
    public function index(Request $request): JsonResponse
    {
        $agent = $this->agentCourant($request);

        $conversations = $agent->conversations()
            ->with(self::MEMBRES)
            ->orderByDesc('conversations.updated_at')
            ->get();

        return response()->json($conversations);
    }

    /** Crée une conversation avec les agents choisis (l'auteur est ajouté automatiquement). */
    public function store(Request $request): JsonResponse
    {
        $agent = $this->agentCourant($request);

        $data = $request->validate([
            'titre'     => ['nullable', 'string', 'max:150'],
            'membres'   => ['required', 'array', 'min:1', 'max:50'],
            'membres.*' => ['uuid', 'exists:agents,id'],
        ]);

        $ids = collect($data['membres'])->push($agent->id)->unique()->values();

        $conversation = DB::transaction(function () use ($agent, $data, $ids) {
            $conversation = Conversation::create([
                'titre'      => $data['titre'] ?? null,
                'est_groupe' => $ids->count() > 2,
                'cree_par'   => $agent->id,
            ]);

            // La table pivot a une clé primaire UUID sans valeur par défaut : on la fournit
            $conversation->membres()->attach(
                $ids->mapWithKeys(fn ($id) => [$id => ['id' => (string) Str::uuid()]])->all()
            );

            JournalAudit::noter($agent, 'conversation.creee', $conversation);

            return $conversation;
        });

        return response()->json($conversation->load(self::MEMBRES), 201);
    }

    /**
     * POST /conversations/{conversation}/membres : ajoute des participants.
     * Ils ne liront que les messages envoyés à partir de maintenant : ceux d'avant n'ont pas d'enveloppe de clé pour eux.
     */
    public function ajouterMembres(Request $request, Conversation $conversation): JsonResponse
    {
        $agent = $this->agentCourant($request);

        $data = $request->validate([
            'membres'   => ['required', 'array', 'min:1', 'max:' . self::MAX_MEMBRES],
            'membres.*' => ['uuid', 'distinct', 'exists:agents,id'],
        ]);

        DB::transaction(function () use ($agent, $data, $conversation) {
            $conv = Conversation::lockForUpdate()->findOrFail($conversation->id);
            $this->exigerGestionnaire($conv, $agent);

            $actuels = $conv->membres()->pluck('agents.id');
            $nouveaux = collect($data['membres'])->reject(fn ($id) => $actuels->contains($id))->values();

            abort_if($nouveaux->isEmpty(), 422, 'Ces agents participent déjà à la conversation.');
            abort_if(
                $actuels->count() + $nouveaux->count() > self::MAX_MEMBRES,
                422,
                'Une conversation est limitée à ' . self::MAX_MEMBRES . ' participants.'
            );
            abort_if(
                Agent::whereIn('id', $nouveaux)->where('actif', false)->exists(),
                422,
                'Un agent sélectionné est inactif.'
            );

            // La table pivot a une clé primaire UUID sans valeur par défaut : on la fournit
            $conv->membres()->attach(
                $nouveaux->mapWithKeys(fn ($id) => [$id => ['id' => (string) Str::uuid()]])->all()
            );

            // forceFill + save : met aussi à jour updated_at, la conversation remonte dans la liste
            $conv->forceFill(['est_groupe' => ($actuels->count() + $nouveaux->count()) > 2])->save();

            JournalAudit::noter($agent, 'conversation.membres_ajoutes', $conv);
        });

        return response()->json($conversation->fresh()->load(self::MEMBRES));
    }

    /**
     * DELETE /conversations/{conversation}/membres/{membre} : retire un participant.
     * Il ne reçoit plus les nouveaux messages. Il garde l'accès à ceux qu'il a déjà reçus : le chiffrement de bout
     * en bout ne permet pas de les lui reprendre.
     */
    public function retirerMembre(Request $request, Conversation $conversation, string $membre): JsonResponse
    {
        $agent = $this->agentCourant($request);
        abort_unless(Str::isUuid($membre), 404);

        DB::transaction(function () use ($agent, $conversation, $membre) {
            $conv = Conversation::lockForUpdate()->findOrFail($conversation->id);
            $this->exigerGestionnaire($conv, $agent);

            abort_if($membre === $agent->id, 422, 'Pour partir vous-même, utilisez « Quitter la conversation ».');
            abort_unless(
                $conv->membres()->where('agents.id', $membre)->exists(),
                404,
                'Cet agent ne participe pas à la conversation.'
            );

            $restants = $conv->membres()->count() - 1;
            abort_if($restants < 2, 422, 'Une conversation doit garder au moins deux participants.');

            $conv->membres()->detach($membre);
            $conv->forceFill(['est_groupe' => $restants > 2])->save();

            JournalAudit::noter($agent, 'conversation.membre_retire', $conv);
        });

        return response()->json($conversation->fresh()->load(self::MEMBRES));
    }

    /** POST /conversations/{conversation}/quitter : l'agent connecté quitte la conversation. */
    public function quitter(Request $request, Conversation $conversation): JsonResponse
    {
        $agent = $this->agentCourant($request);

        DB::transaction(function () use ($agent, $conversation) {
            $conv = Conversation::lockForUpdate()->findOrFail($conversation->id);
            $this->exigerMembre($conv, $agent);

            $conv->membres()->detach($agent->id);
            $conv->forceFill(['est_groupe' => $conv->membres()->count() > 2])->save();

            JournalAudit::noter($agent, 'conversation.quittee', $conv);
        });

        return response()->json(['ok' => true]);
    }

    /** L'agent doit participer à la conversation. */
    private function exigerMembre(Conversation $conversation, Agent $agent): void
    {
        abort_unless(
            $conversation->membres()->where('agents.id', $agent->id)->exists(),
            403,
            "Vous n'êtes pas membre de cette conversation."
        );
    }

    /**
     * Gérer les participants : membre de la conversation ET (créateur ou administrateur du module).
     * Un administrateur qui ne participe pas à la conversation ne peut donc pas s'y ajouter.
     */
    private function exigerGestionnaire(Conversation $conversation, Agent $agent): void
    {
        $this->exigerMembre($conversation, $agent);

        abort_unless(
            $conversation->cree_par === $agent->id || $agent->estAdmin(),
            403,
            'Seuls le créateur de la conversation et les administrateurs peuvent gérer ses participants.'
        );
    }
}