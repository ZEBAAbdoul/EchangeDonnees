<?php

namespace App\Support\Echange;

use App\Models\Agent;
use Illuminate\Support\Facades\DB;

/**
 * Compteurs de nouveautés d'un agent (messages non lus, documents à télécharger, documents à valider).
 * Métadonnées seulement : le contenu est chiffré de bout en bout, ces chiffres fonctionnent trousseau verrouillé.
 *
 * Utilisé par NotificationController (pastilles du menu) ET par le tableau de bord : une seule source de vérité.
 */
class CompteursNotifications
{
    public static function pour(Agent $agent): array
    {
        // Messages d'un autre agent depuis ma dernière lecture (jamais lue : depuis mon arrivée dans la conversation)
        $parConversation = DB::table('messages as m')
            ->join('conversation_membres as cm', function ($j) use ($agent) {
                $j->on('cm.conversation_id', '=', 'm.conversation_id')
                    ->where('cm.agent_id', '=', $agent->id);
            })
            ->where('m.expediteur_id', '!=', $agent->id)
            ->whereRaw('m.created_at > COALESCE(cm.dernier_lu_le, cm.created_at)')
            ->groupBy('m.conversation_id')
            ->selectRaw('m.conversation_id AS conversation_id, COUNT(*) AS n')
            ->pluck('n', 'conversation_id')
            ->map(fn($n) => (int) $n);

        // Documents reçus (déjà transmis) et pas encore téléchargés
        $documentsNouveaux = DB::table('document_destinataires as dd')
            ->join('documents as d', 'd.id', '=', 'dd.document_id')
            ->where('dd.agent_id', $agent->id)
            ->where('dd.role', 'destinataire')
            ->where('dd.statut', 'nouveau')
            ->whereNull('dd.telecharge_le')
            ->where('d.expediteur_id', '!=', $agent->id)
            ->count();

        // Documents qui attendent MA décision d'administrateur valideur
        $documentsAValider = DB::table('document_validations as v')
            ->join('documents as d', 'd.id', '=', 'v.document_id')
            ->where('v.valideur_id', $agent->id)
            ->where('v.decision', 'en_attente')
            ->where('d.validation', 'en_attente')
            ->count();

        return [
            'messages'            => (int) $parConversation->sum(),
            'par_conversation'    => $parConversation,
            'documents_nouveaux'  => $documentsNouveaux,
            'documents_a_valider' => $documentsAValider,
        ];
    }
}
