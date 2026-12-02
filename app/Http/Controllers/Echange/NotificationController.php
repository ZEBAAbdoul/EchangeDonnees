<?php

namespace App\Http\Controllers\Echange;

use App\Http\Controllers\Concerns\ResoutAgentCourant;
use App\Http\Controllers\Controller;
use App\Models\Conversation;
use App\Support\Echange\CompteursNotifications;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Compteurs de nouveautés pour les pastilles du menu. Le contenu étant chiffré de bout en bout, ces chiffres ne
 * reposent que sur des métadonnées (dates, statuts) : ils fonctionnent même trousseau verrouillé.
 */
class NotificationController extends Controller
{
    use ResoutAgentCourant;

    /** GET /notifications */
    public function compteurs(Request $request): JsonResponse
    {
        return response()->json(
            CompteursNotifications::pour($this->agentCourant($request))
        );
    }

    /** POST /conversations/{conversation}/lu : l'agent a lu la conversation jusqu'à maintenant. */
    public function conversationLue(Request $request, Conversation $conversation): JsonResponse
    {
        $agent = $this->agentCourant($request);

        $maj = DB::table('conversation_membres')
            ->where('conversation_id', $conversation->id)
            ->where('agent_id', $agent->id)
            ->update(['dernier_lu_le' => now(), 'updated_at' => now()]);

        abort_if($maj === 0, 403, "Vous n'êtes pas membre de cette conversation.");

        return response()->json(['ok' => true]);
    }
}
