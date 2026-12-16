<?php

namespace App\Http\Controllers\Echange;

use App\Http\Controllers\Concerns\ResoutAgentCourant;
use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\EchangeDonnees;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * Cloche de la barre de navigation : nouveaux signalements sur les recherches de l'agent.
 * Le contenu reste chiffré : seules des métadonnées (nature, auteur, pays, date) sont renvoyées.
 */
class EchangeNotificationController extends Controller
{
    use ResoutAgentCourant;

    /** Signalements non lus (30 plus récents) et leur nombre total. */
    public function index(Request $request): JsonResponse
    {
        $agent = $this->agentCourant($request);

        $nonLus = $this->visibles($agent, true)
            ->reject(fn($s) => in_array($agent->id, $s->lus ?? [], true))
            ->sortByDesc('created_at')
            ->values();

        return response()->json([
            'total' => $nonLus->count(),
            'items' => $nonLus->take(30)->map(fn($s) => [
                'id'         => $s->id,
                'echange_id' => $s->echange->id,
                'type'       => $s->echange->type,
                'nature'     => $s->nature,
                'auteur'     => $s->agent?->nom,
                'organisme'  => $s->agent?->organisme?->sigle,
                'pays'       => $s->agent?->organisme?->etat?->nom,   // ADAPTER si la relation ou la colonne diffère
                'reference'   => $s->echange->reference ?? null,
                'commentaire' => $s->commentaire ?? null,
                'cible'  => $s->echange->type === 'vehicule'
                    ? trim(($s->echange->immatriculation ?? '') . ' ' . ($s->echange->marque ?? ''))
                    : trim(($s->echange->nom ?? '') . ' ' . ($s->echange->prenom ?? '')),
                'motif'  => $s->echange->motif ?? null,
                'created_at' => $s->created_at,
            ])->values(),
        ]);
    }

    /** Marque comme lus les signalements indiqués (ou tous si aucun identifiant n'est fourni). */
    public function marquerLues(Request $request): JsonResponse
    {
        $agent = $this->agentCourant($request);

        $data = $request->validate([
            'ids'   => ['nullable', 'array', 'max:200'],
            'ids.*' => ['string', 'max:64'],
        ]);
        $ids = $data['ids'] ?? null;

        // Clôturés inclus : on peut marquer lu un signalement affiché dans le détail d'une recherche close
        $marques = $this->visibles($agent, false)
            ->filter(fn($s) => $ids === null || in_array((string) $s->id, $ids, true))
            ->reject(fn($s) => in_array($agent->id, $s->lus ?? [], true))
            ->each(function ($s) use ($agent) {
                $s->lus = array_values(array_unique(array_merge($s->lus ?? [], [$agent->id])));
                $s->save();
            });

        return response()->json(['marques' => $marques->count()]);
    }

    /**
     * Signalements que l'agent peut lire : échanges qu'il peut ouvrir (même règle que index()), dont il détient
     * l'enveloppe de clé (expéditeur, administrateurs de l'État émetteur), hors ses propres signalements.
     */
    private function visibles(Agent $agent, bool $actifsSeulement): Collection
    {
        $echanges = EchangeDonnees::query()
            ->whereIn('type', EchangeDonnees::TYPES_RECHERCHE)
            ->when($actifsSeulement, fn($q) => $q->whereNull('cloture_le'))
            ->whereHas('destinataires', fn($q) => $q->where('agent_id', $agent->id)->where('statut', '!=', 'attente'))
            ->whereHas('signalements')
            ->with(['signalements.agent.organisme'])
            ->orderByDesc('created_at')
            ->limit(300)
            ->get();

        return $echanges->flatMap(function (EchangeDonnees $e) use ($agent) {
            return $e->signalements
                ->filter(fn($s) => $s->agent_id !== $agent->id && isset($s->cles[$agent->id]))
                ->each(fn($s) => $s->setRelation('echange', $e));
        })->values();
    }
}
